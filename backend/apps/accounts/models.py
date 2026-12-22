import secrets

from django.conf import settings
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.utils import timezone

from .validators import validate_phone


class Role(models.TextChoices):
    USER = "user", "Farmer"
    ADMIN = "admin", "Admin"
    SUPER_ADMIN = "super_admin", "Super admin"


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, phone, password=None, **extra):
        if not phone:
            raise ValueError("Phone number is required")
        email = extra.pop("email", None)
        user = self.model(phone=phone, email=self.normalize_email(email) if email else None, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, phone, password=None, **extra):
        extra.setdefault("role", Role.SUPER_ADMIN)
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        return self.create_user(phone, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    name = models.CharField(max_length=120)
    email = models.EmailField(unique=True, null=True, blank=True)
    phone = models.CharField(max_length=10, unique=True, validators=[validate_phone])
    address = models.TextField(blank=True)
    photo = models.CharField(max_length=300, blank=True, help_text="Object key of the profile photo")
    work_photo = models.CharField(max_length=300, blank=True)
    work_description = models.TextField(blank=True)
    tags = models.JSONField(default=list, blank=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.USER, db_index=True)
    preferred_language = models.CharField(max_length=5, default="en", choices=[("en", "English"), ("ml", "Malayalam")])

    failed_login_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    # Bumped whenever an account is disabled or its role changes. Every access token carries the
    # version it was issued with, so old tokens stop working on the very next request.
    token_version = models.PositiveIntegerField(default=0)

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        db_table = "users"

    def __str__(self):
        return f"{self.name} ({self.phone})"

    @property
    def is_admin_role(self):
        return self.role in (Role.ADMIN, Role.SUPER_ADMIN)

    def is_locked(self):
        return bool(self.locked_until and self.locked_until > timezone.now())

    def register_failed_login(self):
        self.failed_login_attempts += 1
        if self.failed_login_attempts >= settings.LOGIN_MAX_FAILED_ATTEMPTS:
            self.locked_until = timezone.now() + timezone.timedelta(minutes=settings.LOGIN_LOCKOUT_MINUTES)
            self.failed_login_attempts = 0
        self.save(update_fields=["failed_login_attempts", "locked_until"])

    def register_successful_login(self):
        if self.failed_login_attempts or self.locked_until:
            self.failed_login_attempts = 0
            self.locked_until = None
            self.save(update_fields=["failed_login_attempts", "locked_until"])

    def revoke_sessions(self):
        """Invalidate every token issued so far (access and refresh)."""
        self.token_version += 1
        self.save(update_fields=["token_version"])


class DeviceToken(models.Model):
    """One row per phone, so a farmer with two phones gets alerts on both."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="device_tokens")
    token = models.CharField(max_length=512, unique=True)
    platform = models.CharField(max_length=10, choices=[("android", "Android"), ("ios", "iOS"), ("web", "Web")], default="android")
    # FCM registration tokens (what Expo's getDevicePushTokenAsync returns today) or Firebase
    # Installation IDs, which newer firebase-admin releases prefer.
    kind = models.CharField(max_length=20, choices=[("registration_token", "FCM registration token"), ("fid", "Firebase installation ID")], default="registration_token")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "device_tokens"


TOKEN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I, easier to read out on a phone call


def generate_token_code():
    raw = "".join(secrets.choice(TOKEN_ALPHABET) for _ in range(8))
    return f"JVG-{raw[:4]}-{raw[4:]}"


class RegistrationToken(models.Model):
    """Issued by Jaivorg staff; one token registers exactly one food forest."""

    code = models.CharField(max_length=20, unique=True, default=generate_token_code)
    note = models.CharField(max_length=200, blank=True)
    issued_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="issued_tokens")
    issued_at = models.DateTimeField(auto_now_add=True)
    used_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="used_tokens")
    used_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "registration_tokens"
        ordering = ["-issued_at"]

    def __str__(self):
        return self.code

    @staticmethod
    def normalize(code):
        return (code or "").strip().upper()

    @property
    def is_used(self):
        return self.used_at is not None

    @property
    def is_expired(self):
        return bool(self.expires_at and self.expires_at <= timezone.now())
