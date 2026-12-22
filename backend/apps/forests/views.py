from django.db import transaction
from django.db.models import Avg, Count, Sum
from django.db.models.functions import Lower
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import generics, mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.accounts.models import RegistrationToken
from apps.core import storage
from apps.core.audit import audit
from apps.core.models import AuditLog
from apps.core.permissions import IsAdminRole

from .choices import ALL_CHOICES, NURSE_PLANTS, ForestStatus
from .filters import FoodForestFilter, filtered_forests
from .models import FoodForest, Photo, record_water_usage
from .queries import search_forests, with_distance_km, with_stats
from .serializers import (
    AdminFoodForestSerializer,
    FoodForestListSerializer,
    FoodForestSerializer,
    JeevamruthamSerializer,
    PhotoSerializer,
    PhotoUploadSerializer,
    PublicForestSerializer,
    SoilTestSerializer,
    SubmitSerializer,
)
from .stages import PHOTOS_PER_STAGE, STAGES, is_unlocked, unlock_date
from .tasks import delete_objects, queue_thumbnail

FOREST_PREFETCH = ("boundaries", "addons", "plants")


def overview_data(forest):
    today = timezone.localdate()
    plants = list(forest.plants.all())
    avg_water = forest.water_logs.aggregate(v=Avg("litres"))["v"]
    if avg_water is None:
        avg_water = forest.daily_water_usage_litres
    last_j = forest.last_jeevamrutham()
    breed_table = {}
    for p in plants:
        key = (p.tier, p.plant, p.breed)
        breed_table[key] = breed_table.get(key, 0) + p.count
    return {
        "id": forest.pk,
        "code": forest.code,
        "name": forest.name,
        "status": forest.status,
        "present_stage": forest.present_stage,
        "species_count": len({p.plant.lower() for p in plants}),
        "tree_count": sum(p.count for p in plants),
        "days_since_planted": forest.age_days(today),
        "starting_date": forest.starting_date,
        "last_jeevamrutham": last_j,
        "days_since_jeevamrutham": (today - last_j).days if last_j else None,
        "average_water_usage": round(float(avg_water), 1) if avg_water is not None else None,
        "field_sketch": storage.public_url(forest.field_sketch),
        "latitude": forest.latitude,
        "longitude": forest.longitude,
        "plant_table": [
            {"tier": t, "plant": pl, "breed": br, "count": c} for (t, pl, br), c in sorted(breed_table.items())
        ],
    }


def photo_stages_data(forest):
    today = timezone.localdate()
    by_stage = {}
    for photo in forest.photos.all():
        by_stage.setdefault(photo.stage, []).append(photo)
    result = []
    for stage in STAGES:
        opens = unlock_date(stage.key, forest.starting_date)
        photos = {p.slot: PhotoSerializer(p).data for p in by_stage.get(stage.key, [])}
        result.append(
            {
                "key": stage.key,
                "label": stage.label,
                "unlocked": is_unlocked(stage.key, forest.starting_date, today),
                "unlock_date": None if opens is None or opens.year > 9000 else opens,
                "slots": [photos.get(i) for i in range(1, PHOTOS_PER_STAGE + 1)],
            }
        )
    return result


class FoodForestViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """A farmer's own food forests. Drafts are auto-saved with PATCH after every page."""

    serializer_class = FoodForestSerializer
    http_method_names = ["get", "post", "patch", "delete"]
    queryset = FoodForest.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return FoodForest.objects.none()
        qs = FoodForest.objects.filter(owner=self.request.user).prefetch_related(*FOREST_PREFETCH)
        if self.action == "list":
            qs = with_stats(qs).select_related("owner")
            state = self.request.query_params.get("status")
            if state in ForestStatus.values:
                qs = qs.filter(status=state)
        return qs

    def get_serializer_class(self):
        return FoodForestListSerializer if self.action == "list" else FoodForestSerializer

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user, status=ForestStatus.DRAFT)

    def perform_destroy(self, instance):
        if instance.status != ForestStatus.DRAFT:
            raise ValidationError("A registered food forest cannot be deleted. Contact Jaivorg.")
        instance.delete()

    @extend_schema(request=SubmitSerializer, responses={200: FoodForestSerializer})
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        ser = SubmitSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        code = RegistrationToken.normalize(ser.validated_data["registration_token"])
        with transaction.atomic():
            forest = get_object_or_404(FoodForest.objects.select_for_update(), pk=pk, owner=request.user)
            if forest.status == ForestStatus.SUBMITTED:
                return Response({"detail": "This food forest is already registered."}, status=400)
            missing = forest.missing_required_fields()
            if missing:
                return Response({"detail": "Some required fields are empty.", "missing_fields": missing}, status=400)
            token = RegistrationToken.objects.select_for_update().filter(code=code).first()
            error = None
            if token is None:
                error = "This registration token is not valid."
            elif token.is_used:
                error = "This registration token has already been used."
            elif token.is_expired:
                error = "This registration token has expired."
            if error:
                return Response({"registration_token": [error], "detail": error}, status=400)
            now = timezone.now()
            token.used_by = request.user
            token.used_at = now
            token.save(update_fields=["used_by", "used_at"])
            forest.registration_token = token
            forest.status = ForestStatus.SUBMITTED
            forest.submitted_at = now
            forest.save(update_fields=["registration_token", "status", "submitted_at", "updated_at"])
            record_water_usage(forest)
        return Response(FoodForestSerializer(forest, context={"request": request}).data)

    @extend_schema(responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["get"])
    def overview(self, request, pk=None):
        return Response(overview_data(self.get_object()))

    @extend_schema(responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["get"], url_path="photo-stages")
    def photo_stages(self, request, pk=None):
        forest = self.get_object()
        return Response({"starting_date": forest.starting_date, "stages": photo_stages_data(forest)})

    @extend_schema(request=PhotoUploadSerializer, responses={201: PhotoSerializer})
    @action(detail=True, methods=["post"])
    def photos(self, request, pk=None):
        forest = self.get_object()
        ser = PhotoUploadSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        stage = ser.validated_data["stage"]
        if not is_unlocked(stage, forest.starting_date, timezone.localdate()):
            opens = unlock_date(stage, forest.starting_date)
            when = f" It opens on {opens:%d %b %Y}." if opens and opens.year < 9000 else " Set the starting date first."
            return Response({"detail": "This photo stage is still locked." + when, "code": "stage_locked"}, status=403)
        existing = Photo.objects.filter(food_forest=forest, stage=stage, slot=ser.validated_data["slot"]).first()
        old_keys = [k for k in (existing.image_key, existing.thumb_key) if k] if existing else []
        photo, _ = Photo.objects.update_or_create(
            food_forest=forest,
            stage=stage,
            slot=ser.validated_data["slot"],
            defaults={
                "image_key": ser.validated_data["key"],
                "thumb_key": "",
                "taken_at": ser.validated_data.get("taken_at") or timezone.now(),
                "uploaded_by": request.user,
            },
        )
        transaction.on_commit(lambda: queue_thumbnail(photo))
        if old_keys and ser.validated_data["key"] not in old_keys:
            transaction.on_commit(lambda: delete_objects.delay(old_keys))
        return Response(PhotoSerializer(photo).data, status=201)

    @extend_schema(methods=["get"], responses=SoilTestSerializer(many=True))
    @extend_schema(methods=["post"], request=SoilTestSerializer, responses={201: SoilTestSerializer})
    @action(detail=True, methods=["get", "post"], url_path="soil-tests")
    def soil_tests(self, request, pk=None):
        forest = self.get_object()
        if request.method == "GET":
            return Response(SoilTestSerializer(forest.soil_tests.all(), many=True).data)
        ser = SoilTestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(food_forest=forest, created_by=request.user)
        return Response(ser.data, status=201)

    @extend_schema(request=JeevamruthamSerializer, responses={201: JeevamruthamSerializer})
    @action(detail=True, methods=["post"])
    def jeevamrutham(self, request, pk=None):
        forest = self.get_object()
        ser = JeevamruthamSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(food_forest=forest, recorded_by=request.user)
        return Response(ser.data, status=201)


class ChoicesView(generics.GenericAPIView):
    """Option lists for every dropdown, straight from the server-side enums."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        data = {name: [{"value": v, "label": l} for v, l in cls.choices] for name, cls in ALL_CHOICES.items()}
        data["nurse_plants"] = list(NURSE_PLANTS)
        data["photo_stages"] = [{"value": s.key, "label": s.label} for s in STAGES]
        return Response(data)


class NearbyForestsView(generics.ListAPIView):
    """All registered food forests, nearest first when a location is given; `q` filters by place,
    owner or name. Limited public fields only."""

    serializer_class = PublicForestSerializer

    @extend_schema(
        parameters=[
            OpenApiParameter("lat", float), OpenApiParameter("lng", float),
            OpenApiParameter("q", str), OpenApiParameter("radius_km", float),
        ]
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        params = self.request.query_params
        qs = with_stats(FoodForest.objects.filter(status=ForestStatus.SUBMITTED).select_related("owner"))
        qs = search_forests(qs, params.get("q"))
        try:
            lat, lng = float(params["lat"]), float(params["lng"])
        except (KeyError, ValueError):
            return qs.order_by("location", "id")
        qs = with_distance_km(qs, lat, lng)
        radius = params.get("radius_km")
        if radius:
            try:
                qs = qs.filter(distance_km__lte=float(radius))
            except ValueError:
                pass
        return qs.order_by("distance_km", "id")


class PublicForestView(generics.RetrieveAPIView):
    serializer_class = PublicForestSerializer

    def get_queryset(self):
        return with_stats(FoodForest.objects.filter(status=ForestStatus.SUBMITTED).select_related("owner"))

    def retrieve(self, request, *args, **kwargs):
        forest = self.get_object()
        data = PublicForestSerializer(forest).data
        data["plant_table"] = overview_data(forest)["plant_table"]
        return Response(data)


# ---------------------------------------------------------------- admin


class AdminFoodForestViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Show Food Forests / Filter Food Forests / Food Forest Details for Jaivorg staff."""

    permission_classes = [IsAdminRole]
    filter_backends = []  # filtering is done by filtered_forests() so exports and alerts match exactly
    http_method_names = ["get", "patch", "delete"]
    queryset = FoodForest.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return FoodForest.objects.none()
        if self.action == "list":
            return with_stats(filtered_forests(self.request.query_params)).select_related("owner")
        return FoodForest.objects.select_related("owner", "registration_token").prefetch_related(*FOREST_PREFETCH, "soil_tests")

    def get_serializer_class(self):
        return FoodForestListSerializer if self.action == "list" else AdminFoodForestSerializer

    @extend_schema(parameters=[OpenApiParameter("sort", str, description="id | name | location | plot_area | stage | land_type, prefix - for descending")], filters=True)
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def perform_update(self, serializer):
        changed = sorted(serializer.validated_data.keys())
        forest = serializer.save()
        audit(self.request, AuditLog.Action.FOREST_UPDATE, target=forest, fields=changed)

    def perform_destroy(self, instance):
        audit(self.request, AuditLog.Action.DELETE, target=instance, name=instance.name, owner=instance.owner.phone)
        keys = list(instance.photos.values_list("image_key", flat=True)) + list(instance.photos.exclude(thumb_key="").values_list("thumb_key", flat=True))
        token = instance.registration_token
        instance.delete()
        if token is not None:
            token.delete()
        if keys:
            transaction.on_commit(lambda: delete_objects.delay(keys))

    @extend_schema(responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["get"])
    def overview(self, request, pk=None):
        return Response(overview_data(self.get_object()))

    @extend_schema(responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["get"], url_path="photo-stages")
    def photo_stages(self, request, pk=None):
        forest = self.get_object()
        return Response({"starting_date": forest.starting_date, "stages": photo_stages_data(forest)})

    @extend_schema(responses=inline_serializer("SelectionIds", {"ids": serializers.ListField(child=serializers.IntegerField()), "count": serializers.IntegerField()}), filters=True)
    @action(detail=False, methods=["get"])
    def ids(self, request):
        """Every id matching the current filters, for 'select all' across pages."""
        ids = list(filtered_forests(request.query_params).values_list("id", flat=True)[:5000])
        return Response({"ids": ids, "count": len(ids)})
