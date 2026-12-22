from datetime import timedelta

from rest_framework import serializers

from apps.core import storage
from apps.core.fields import MediaKeyField
from apps.forests.models import Photo

from .models import FAQ, KnowledgeItem, WeeklyHighlight


class FAQSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = ["id", "question", "answer", "order", "is_published", "updated_at"]
        read_only_fields = ["id", "updated_at"]

    def validate_question(self, v):
        if not v.strip():
            raise serializers.ValidationError("Question is required.")
        return v.strip()

    def validate_answer(self, v):
        if not v.strip():
            raise serializers.ValidationError("Answer is required.")
        return v.strip()


class KnowledgeItemSerializer(serializers.ModelSerializer):
    file = MediaKeyField(source="file_key")
    thumbnail = MediaKeyField(source="thumbnail_key")
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = KnowledgeItem
        fields = ["id", "title", "category", "category_label", "item_type", "description", "url", "file", "thumbnail", "order", "is_published", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        url = attrs.get("url", getattr(self.instance, "url", ""))
        file_key = attrs.get("file_key", getattr(self.instance, "file_key", ""))
        if not url and not file_key:
            raise serializers.ValidationError({"url": "Give a link or upload a file."})
        return attrs


class HighlightSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    food_forest_name = serializers.CharField(source="food_forest.name", default=None, read_only=True)
    owner_name = serializers.CharField(source="food_forest.owner.name", default=None, read_only=True)
    location = serializers.CharField(source="food_forest.location", default=None, read_only=True)
    photo_id = serializers.PrimaryKeyRelatedField(source="photo", queryset=Photo.objects.all(), required=False, allow_null=True)
    image_key = MediaKeyField(write_only=True)

    class Meta:
        model = WeeklyHighlight
        fields = ["id", "week_start", "photo_id", "image_key", "image", "caption", "food_forest", "food_forest_name", "owner_name", "location", "created_at"]
        read_only_fields = ["id", "food_forest", "created_at"]

    def get_image(self, obj) -> str | None:
        if obj.photo_id:
            return storage.public_url(obj.photo.image_key)
        return storage.public_url(obj.image_key)

    def validate(self, attrs):
        photo = attrs.get("photo")
        if photo is None and not attrs.get("image_key") and not (self.instance and (self.instance.photo_id or self.instance.image_key)):
            raise serializers.ValidationError({"photo_id": "Choose a food forest photo or upload a picture."})
        if photo is not None:
            attrs["food_forest"] = photo.food_forest
        week = attrs.get("week_start")
        if week is not None:
            attrs["week_start"] = week - timedelta(days=week.weekday())  # always a Monday
        return attrs
