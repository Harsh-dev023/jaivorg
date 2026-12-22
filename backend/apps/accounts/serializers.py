from django.contrib.auth import password_validation
from django.db.models import Q
from rest_framework import serializers
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.fields import MediaKeyField

from .models import DeviceToken, RegistrationToken, Role, User
from .validators import PHONE_RE


def clean_phone(value):
    digits = (value or "").strip().replace(" ", "")
    if digits.startswith("+91"):
        digits = digits[3:]
    if not PHONE_RE.match(digits):
        raise serializers.ValidationError("Phone number must be exactly 10 digits.")
    return digits


class UserSerializer(serializers.ModelSerializer):
    photo = MediaKeyField()
    work_photo = MediaKeyField()
    email = serializers.EmailField(required=False, allow_null=True, allow_blank=True)
    tags = serializers.ListField(child=serializers.CharField(max_length=40), required=False, max_length=15)

    class Meta:
        model = User
        fields = [
            "id", "name", "email", "phone", "address", "photo", "work_photo", "work_description",
            "tags", "role", "preferred_language", "date_joined",
        ]
        read_only_fields = ["id", "role", "date_joined"]
        extra_kwargs = {"phone": {"validators": []}}  # uniqueness checked in validate_phone with a clearer message

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Name is required.")
        return value

    def validate_phone(self, value):
        value = clean_phone(value)
        qs = User.objects.filter(phone=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This phone number is already registered.")
        return value

    def validate_email(self, value):
        if not value:
            return None
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This email is already registered.")
        return value

    def validate_address(self, value):
        if not value.strip():
            raise serializers.ValidationError("Address is required.")
        return value.strip()


class RegisterSerializer(UserSerializer):
    password = serializers.CharField(write_only=True, min_length=8, style={"input_type": "password"})

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ["password"]
        extra_kwargs = {"address": {"required": True, "allow_blank": False}, "phone": {"validators": []}}

    def validate(self, attrs):
        password_validation.validate_password(attrs["password"], User(name=attrs.get("name", ""), phone=attrs.get("phone", "")))
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, role=Role.USER, **validated_data)


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(help_text="Phone number or email")
    password = serializers.CharField(style={"input_type": "password"})

    def find_user(self):
        ident = self.validated_data["identifier"].strip()
        if "@" in ident:
            return User.objects.filter(email__iexact=ident).first()
        phone = ident.replace(" ", "")
        if phone.startswith("+91"):
            phone = phone[3:]
        return User.objects.filter(Q(phone=phone)).first()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class JaivorgRefreshSerializer(TokenRefreshSerializer):
    """Refuses to refresh when the account was disabled, demoted or its sessions revoked."""

    def validate(self, attrs):
        refresh = RefreshToken(attrs["refresh"])
        user = User.objects.filter(pk=refresh.get("user_id")).first()
        if user is None or not user.is_active or refresh.get("tv") != user.token_version or refresh.get("role") != user.role:
            raise InvalidToken("Session is no longer valid. Please log in again.")
        return super().validate(attrs)


class DeviceTokenSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeviceToken
        fields = ["token", "platform", "kind"]
        extra_kwargs = {"token": {"validators": []}, "kind": {"required": False}}


class RegistrationTokenSerializer(serializers.ModelSerializer):
    issued_by_name = serializers.CharField(source="issued_by.name", read_only=True, default=None)
    used_by_name = serializers.CharField(source="used_by.name", read_only=True, default=None)
    status = serializers.SerializerMethodField()

    class Meta:
        model = RegistrationToken
        fields = ["id", "code", "note", "issued_by_name", "issued_at", "used_by_name", "used_at", "expires_at", "status"]
        read_only_fields = fields

    def get_status(self, obj) -> str:
        if obj.is_used:
            return "used"
        return "expired" if obj.is_expired else "unused"


class IssueTokensSerializer(serializers.Serializer):
    count = serializers.IntegerField(min_value=1, max_value=200, default=1)
    note = serializers.CharField(max_length=200, required=False, allow_blank=True)
    expires_at = serializers.DateTimeField(required=False, allow_null=True)


class AdminUserSerializer(serializers.ModelSerializer):
    is_locked = serializers.SerializerMethodField()
    forest_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = User
        fields = ["id", "name", "phone", "email", "role", "is_active", "is_locked", "date_joined", "last_login", "forest_count"]
        read_only_fields = ["id", "name", "phone", "email", "date_joined", "last_login"]

    def get_is_locked(self, obj) -> bool:
        return obj.is_locked()
