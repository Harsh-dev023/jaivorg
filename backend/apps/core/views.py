from django.conf import settings
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import storage

UPLOAD_PURPOSES = {"profile", "work", "forest_photo", "field_sketch", "post_photo", "knowledge", "knowledge_thumb"}


class PresignSerializer(serializers.Serializer):
    purpose = serializers.ChoiceField(choices=sorted(UPLOAD_PURPOSES))
    content_type = serializers.CharField()
    size = serializers.IntegerField(min_value=1)

    def validate(self, attrs):
        allowed = dict(storage.ALLOWED_IMAGE_TYPES)
        if attrs["purpose"] == "knowledge":
            allowed.update(storage.ALLOWED_DOC_TYPES)
        if attrs["content_type"] not in allowed:
            raise serializers.ValidationError({"content_type": "This file type is not allowed."})
        if attrs["size"] > settings.MAX_UPLOAD_BYTES:
            raise serializers.ValidationError({"size": "File is too large."})
        if attrs["purpose"].startswith("knowledge") and self.context["request"].user.role == "user":
            raise serializers.ValidationError({"purpose": "Not allowed."})
        return attrs


class PresignUploadView(APIView):
    """Step 1 of every upload: get a pre-signed PUT URL. Step 2: PUT the bytes to it.
    Step 3: send the returned `key` to the endpoint that owns the file (photo, profile...)."""

    @extend_schema(
        request=PresignSerializer,
        responses=inline_serializer("PresignResponse", {"key": serializers.CharField(), "upload_url": serializers.URLField(), "headers": serializers.DictField()}),
    )
    def post(self, request):
        ser = PresignSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        key = storage.new_key(f"uploads/{request.user.pk}/{ser.validated_data['purpose']}", ser.validated_data["content_type"])
        return Response(
            {
                "key": key,
                "upload_url": storage.presign_put(key, ser.validated_data["content_type"]),
                "headers": {"Content-Type": ser.validated_data["content_type"]},
            }
        )


class PublicConfigView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses=inline_serializer("PublicConfig", {"website_url": serializers.URLField(), "whatsapp_url": serializers.URLField(), "youtube_url": serializers.URLField()}))
    def get(self, request):
        return Response(
            {
                "website_url": settings.JAIVORG_WEBSITE_URL,
                "whatsapp_url": settings.JAIVORG_WHATSAPP_URL,
                "youtube_url": settings.JAIVORG_YOUTUBE_URL,
            }
        )
