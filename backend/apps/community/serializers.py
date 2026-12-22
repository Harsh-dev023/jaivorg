from rest_framework import serializers

from apps.core import storage
from apps.forests.models import Plant

from .models import CommunityPost, CommunityReply, SymptomTag

MAX_PHOTOS = 3


class ReplySerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.name", read_only=True)
    author_role = serializers.CharField(source="author.role", read_only=True)

    class Meta:
        model = CommunityReply
        fields = ["id", "author_name", "author_role", "body", "is_expert", "created_at"]
        read_only_fields = ["id", "author_name", "author_role", "is_expert", "created_at"]

    def validate_body(self, v):
        if not v.strip():
            raise serializers.ValidationError("Type a reply first.")
        return v.strip()


class AdminReplySerializer(ReplySerializer):
    as_expert = serializers.BooleanField(default=True, write_only=True)

    class Meta(ReplySerializer.Meta):
        fields = ReplySerializer.Meta.fields + ["as_expert"]


class PostSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.name", read_only=True)
    photos = serializers.SerializerMethodField()
    reply_count = serializers.IntegerField(read_only=True, default=0)
    plant_id = serializers.PrimaryKeyRelatedField(source="plant", queryset=Plant.objects.all(), write_only=True)
    photo_keys = serializers.ListField(child=serializers.CharField(max_length=300), write_only=True, required=False, max_length=MAX_PHOTOS)
    symptom_tags = serializers.ListField(child=serializers.ChoiceField(choices=SymptomTag.choices), required=False)
    is_mine = serializers.SerializerMethodField()

    class Meta:
        model = CommunityPost
        fields = [
            "id", "author_name", "plant_id", "plant_label", "food_forest", "description", "symptom_tags", "status",
            "photos", "photo_keys", "reply_count", "is_mine", "created_at", "resolved_at",
        ]
        read_only_fields = ["id", "author_name", "plant_label", "food_forest", "status", "created_at", "resolved_at"]

    def get_photos(self, obj) -> list[str]:
        return [storage.public_url(p.image_key) for p in obj.photos.all()]

    def get_is_mine(self, obj) -> bool:
        request = self.context.get("request")
        return bool(request and obj.author_id == request.user.pk)

    def validate_plant_id(self, plant):
        user = self.context["request"].user
        if plant.food_forest.owner_id != user.pk:
            raise serializers.ValidationError("Choose a plant from your own food forest.")
        return plant

    def validate_description(self, v):
        if len(v.strip()) < 5:
            raise serializers.ValidationError("Please describe the issue.")
        return v.strip()

    def validate_photo_keys(self, keys):
        user = self.context["request"].user
        for k in keys:
            if not k.startswith(f"uploads/{user.pk}/post_photo/"):
                raise serializers.ValidationError("Upload the photo first.")
        return keys

    def create(self, validated_data):
        keys = validated_data.pop("photo_keys", [])
        plant = validated_data["plant"]
        validated_data["plant_label"] = f"{plant.plant} — {plant.breed}" if plant.breed else plant.plant
        validated_data["food_forest"] = plant.food_forest
        post = CommunityPost.objects.create(**validated_data)
        for i, key in enumerate(keys):
            post.photos.create(image_key=key, order=i)
        return post


class PostDetailSerializer(PostSerializer):
    replies = ReplySerializer(many=True, read_only=True)

    class Meta(PostSerializer.Meta):
        fields = PostSerializer.Meta.fields + ["replies"]
