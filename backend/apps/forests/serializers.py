from datetime import date
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.core import storage
from apps.core.fields import MediaKeyField

from .choices import NURSE_PLANTS, Addon, BoundaryProtection, ForestStatus, Tier
from .models import REQUIRED_ON_SUBMIT, FoodForest, ForestAddon, ForestBoundary, JeevamruthamLog, Photo, Plant, SoilTest, record_water_usage
from .stages import PHOTOS_PER_STAGE, STAGE_BY_KEY


class RelatedValuesField(serializers.ListField):
    """Multi-select stored as child rows (ForestBoundary / ForestAddon); read and written as a list."""

    def __init__(self, relation, **kwargs):
        self.relation = relation
        super().__init__(**kwargs)

    def get_attribute(self, instance):
        if not getattr(instance, "pk", None):
            return []
        return [row.value for row in getattr(instance, self.relation).all()]


class PlantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plant
        fields = ["id", "tier", "plant", "breed", "count", "is_existing"]
        read_only_fields = ["id"]

    def validate_plant(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Plant name is required.")
        return value[:1].upper() + value[1:]

    def validate_count(self, value):
        if value < 1:
            raise serializers.ValidationError("Count must be at least 1.")
        return value

    def validate(self, attrs):
        if attrs.get("tier") == Tier.NURSE:
            match = next((p for p in NURSE_PLANTS if p.lower() == attrs.get("plant", "").lower()), None)
            if match is None:
                raise serializers.ValidationError({"plant": "Nurse plants can only be Banana or Papaya."})
            attrs["plant"] = match
            if not attrs.get("breed", "").strip():
                raise serializers.ValidationError({"breed": "Enter the variety, e.g. Poovan or Red."})
        return attrs


def _decimal(max_digits, places, min_value=None, max_value=None):
    return serializers.DecimalField(
        max_digits=max_digits, decimal_places=places, required=False, allow_null=True, min_value=min_value, max_value=max_value
    )


class FoodForestSerializer(serializers.ModelSerializer):
    """Used for the 7-page registration (auto-saved drafts), Update Food Forest and admin edits.
    Field rules apply on every save; completeness is checked on submit."""

    code = serializers.CharField(read_only=True)
    owner_name = serializers.CharField(source="owner.name", read_only=True)
    boundary_protection = RelatedValuesField("boundaries", child=serializers.ChoiceField(choices=BoundaryProtection.choices), required=False)
    addons = RelatedValuesField("addons", child=serializers.ChoiceField(choices=Addon.choices), required=False)
    plants = PlantSerializer(many=True, required=False)
    field_sketch = MediaKeyField()
    expenditure_per_pit = serializers.SerializerMethodField()
    latitude = _decimal(9, 6, -90, 90)
    longitude = _decimal(9, 6, -180, 180)
    plot_area_cents = _decimal(10, 2, Decimal("0.01"), 1_000_000)
    daily_water_usage_litres = _decimal(10, 2, 0, 10_000_000)
    total_expenditure = _decimal(12, 2, 0, 10_000_000_000)
    min_temperature_c = _decimal(5, 1, -10, 60)
    max_temperature_c = _decimal(5, 1, -10, 60)
    humidity_percent = _decimal(5, 1, 0, 100)
    max_wind_speed_kmph = _decimal(6, 1, 0, 500)
    annual_rainfall_cm = _decimal(7, 1, 0, 20000)
    elevation_feet = _decimal(8, 1, -1000, 30000)
    draft_step = serializers.IntegerField(min_value=1, max_value=9, required=False)

    class Meta:
        model = FoodForest
        fields = [
            "id", "code", "name", "owner_name", "status", "draft_step",
            "plot_address", "location", "latitude", "longitude", "plot_area_cents", "starting_date", "land_type", "slope_details",
            "present_stage", "water_source", "irrigation_method", "daily_water_usage_litres", "soil_type", "wind_condition",
            "boundary_protection", "compost_vendor", "total_expenditure", "food_forest_type", "addons", "expenditure_per_pit",
            "min_temperature_c", "max_temperature_c", "humidity_percent", "max_wind_speed_kmph", "annual_rainfall_cm",
            "elevation_feet", "uses_water_filter", "water_logging_area", "fire_prone_area", "field_sketch",
            "plants", "created_at", "updated_at", "submitted_at",
        ]
        read_only_fields = ["id", "code", "status", "created_at", "updated_at", "submitted_at"]

    def get_expenditure_per_pit(self, obj) -> str | None:
        value = obj.expenditure_per_pit() if obj.pk else None
        return str(value) if value is not None else None

    def validate_starting_date(self, value):
        if value and value > timezone.localdate() + timezone.timedelta(days=365):
            raise serializers.ValidationError("Starting date is too far in the future.")
        return value

    def validate_boundary_protection(self, values):
        values = list(dict.fromkeys(values))
        if BoundaryProtection.NO_FENCING in values and len(values) > 1:
            raise serializers.ValidationError("'No Fencing' cannot be combined with other options.")
        return values

    def validate_addons(self, values):
        return list(dict.fromkeys(values))

    def validate(self, attrs):
        lo = attrs.get("min_temperature_c", getattr(self.instance, "min_temperature_c", None))
        hi = attrs.get("max_temperature_c", getattr(self.instance, "max_temperature_c", None))
        if lo is not None and hi is not None and lo > hi:
            raise serializers.ValidationError({"max_temperature_c": "Maximum temperature must be higher than the minimum."})
        if self.instance is not None and self.instance.status == ForestStatus.SUBMITTED:
            # A registered food forest may be updated, but never emptied.
            blanked = [f for f in REQUIRED_ON_SUBMIT if f in attrs and attrs[f] in (None, "")]
            if "boundary_protection" in attrs and not attrs["boundary_protection"]:
                blanked.append("boundary_protection")
            if "plants" in attrs and not attrs["plants"]:
                blanked.append("plants")
            if blanked:
                raise serializers.ValidationError({f: "This field is required." for f in blanked})
        return attrs

    @transaction.atomic
    def _save_children(self, forest, boundaries, addons, plants):
        if boundaries is not None:
            forest.boundaries.all().delete()
            ForestBoundary.objects.bulk_create([ForestBoundary(food_forest=forest, value=v) for v in boundaries])
        if addons is not None:
            forest.addons.all().delete()
            ForestAddon.objects.bulk_create([ForestAddon(food_forest=forest, value=v) for v in addons])
        if plants is not None:
            forest.plants.all().delete()
            Plant.objects.bulk_create([Plant(food_forest=forest, position=i, **p) for i, p in enumerate(plants)])

    def create(self, validated_data):
        boundaries = validated_data.pop("boundary_protection", None)
        addons = validated_data.pop("addons", None)
        plants = validated_data.pop("plants", None)
        forest = FoodForest.objects.create(**validated_data)
        self._save_children(forest, boundaries, addons, plants)
        return forest

    def update(self, instance, validated_data):
        boundaries = validated_data.pop("boundary_protection", None)
        addons = validated_data.pop("addons", None)
        plants = validated_data.pop("plants", None)
        old_water = instance.daily_water_usage_litres
        if instance.status == ForestStatus.SUBMITTED:
            validated_data.pop("draft_step", None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        self._save_children(instance, boundaries, addons, plants)
        if "daily_water_usage_litres" in validated_data and validated_data["daily_water_usage_litres"] != old_water:
            record_water_usage(instance)
        return instance


class FoodForestListSerializer(serializers.ModelSerializer):
    code = serializers.CharField(read_only=True)
    owner_name = serializers.CharField(source="owner.name")
    owner_phone = serializers.CharField(source="owner.phone")
    cover_photo = serializers.SerializerMethodField()
    tree_count = serializers.IntegerField(read_only=True)
    species_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = FoodForest
        fields = [
            "id", "code", "name", "owner_name", "owner_phone", "status", "draft_step", "plot_area_cents", "location",
            "plot_address", "present_stage", "land_type", "latitude", "longitude", "starting_date", "cover_photo",
            "tree_count", "species_count",
        ]

    def get_cover_photo(self, obj) -> str | None:
        key = getattr(obj, "cover_thumb_key", None) or getattr(obj, "cover_key", None)
        return storage.public_url(key)


class PublicForestSerializer(serializers.ModelSerializer):
    """What other farmers may see in Nearby Food Forest: no phone, address or money."""

    code = serializers.CharField(read_only=True)
    owner_name = serializers.CharField(source="owner.name")
    cover_photo = serializers.SerializerMethodField()
    tree_count = serializers.IntegerField(read_only=True)
    species_count = serializers.IntegerField(read_only=True)
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = FoodForest
        fields = [
            "id", "code", "name", "owner_name", "plot_area_cents", "location", "present_stage", "land_type",
            "latitude", "longitude", "starting_date", "cover_photo", "tree_count", "species_count", "distance_km",
        ]

    def get_cover_photo(self, obj) -> str | None:
        return storage.public_url(getattr(obj, "cover_thumb_key", None) or getattr(obj, "cover_key", None))

    def get_distance_km(self, obj) -> float | None:
        d = getattr(obj, "distance_km", None)
        return round(d, 1) if d is not None else None


class SubmitSerializer(serializers.Serializer):
    registration_token = serializers.CharField(max_length=30)


class PhotoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    thumb_url = serializers.SerializerMethodField()

    class Meta:
        model = Photo
        fields = ["id", "stage", "slot", "url", "thumb_url", "taken_at", "uploaded_at"]

    def get_url(self, obj) -> str | None:
        return storage.public_url(obj.image_key)

    def get_thumb_url(self, obj) -> str | None:
        return storage.public_url(obj.thumb_key or obj.image_key)


class PhotoUploadSerializer(serializers.Serializer):
    stage = serializers.ChoiceField(choices=list(STAGE_BY_KEY))
    slot = serializers.IntegerField(min_value=1, max_value=PHOTOS_PER_STAGE)
    key = serializers.CharField(max_length=300)
    taken_at = serializers.DateTimeField(required=False, allow_null=True)

    def validate_key(self, value):
        user = self.context["request"].user
        if not value.startswith(f"uploads/{user.pk}/forest_photo/"):
            raise serializers.ValidationError("Upload the photo first and send its key.")
        return value


class SoilTestSerializer(serializers.ModelSerializer):
    ph = serializers.DecimalField(max_digits=4, decimal_places=2, min_value=0, max_value=14)
    moisture = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False, allow_null=True)
    organic_carbon = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False, allow_null=True)
    phosphate = serializers.DecimalField(max_digits=8, decimal_places=2, min_value=0, required=False, allow_null=True)

    class Meta:
        model = SoilTest
        fields = ["id", "tested_on", "ph", "moisture", "npk", "phosphate", "organic_carbon", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_tested_on(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Test date cannot be in the future.")
        return value


class JeevamruthamSerializer(serializers.ModelSerializer):
    class Meta:
        model = JeevamruthamLog
        fields = ["id", "given_on", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_given_on(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Date cannot be in the future.")
        return value


class AdminFoodForestSerializer(FoodForestSerializer):
    owner_id = serializers.IntegerField(source="owner.id", read_only=True)
    owner_phone = serializers.CharField(source="owner.phone", read_only=True)
    owner_email = serializers.CharField(source="owner.email", read_only=True)
    registration_token_code = serializers.CharField(source="registration_token.code", read_only=True, default=None)
    soil_tests = SoilTestSerializer(many=True, read_only=True)
    last_jeevamrutham = serializers.SerializerMethodField()
    age_days = serializers.SerializerMethodField()

    class Meta(FoodForestSerializer.Meta):
        fields = FoodForestSerializer.Meta.fields + [
            "owner_id", "owner_phone", "owner_email", "registration_token_code", "soil_tests", "last_jeevamrutham", "age_days",
        ]

    def get_last_jeevamrutham(self, obj) -> date | None:
        return obj.last_jeevamrutham()

    def get_age_days(self, obj) -> int | None:
        return obj.age_days()
