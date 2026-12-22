from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics, mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from apps.core.audit import audit
from apps.core.models import AuditLog
from apps.core.permissions import IsAdminRole, IsSuperAdmin

from .models import DeviceToken, RegistrationToken, Role, User
from .serializers import (
    AdminUserSerializer,
    DeviceTokenSerializer,
    IssueTokensSerializer,
    JaivorgRefreshSerializer,
    LoginSerializer,
    LogoutSerializer,
    RegisterSerializer,
    RegistrationTokenSerializer,
    UserSerializer,
)
from .tokens import tokens_for_user

AuthResponse = inline_serializer(
    "AuthResponse", {"access": serializers.CharField(), "refresh": serializers.CharField(), "user": UserSerializer()}
)


class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    @extend_schema(request=RegisterSerializer, responses={201: AuthResponse})
    def post(self, request):
        ser = RegisterSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        user = ser.save()
        return Response({**tokens_for_user(user), "user": UserSerializer(user).data}, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"
    admin_only = False

    @extend_schema(request=LoginSerializer, responses={200: AuthResponse})
    def post(self, request):
        ser = LoginSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = ser.find_user()
        generic_error = Response({"detail": "Wrong phone number / email or password."}, status=status.HTTP_401_UNAUTHORIZED)
        if user is None:
            return generic_error
        if user.is_locked():
            minutes = max(1, int((user.locked_until - timezone.now()).total_seconds() // 60) + 1)
            return Response(
                {"detail": f"Too many failed attempts. Try again in {minutes} minutes.", "code": "account_locked", "locked_until": user.locked_until},
                status=status.HTTP_423_LOCKED,
            )
        if not user.check_password(ser.validated_data["password"]):
            user.register_failed_login()
            return generic_error
        if not user.is_active:
            return Response({"detail": "This account has been disabled. Contact Jaivorg.", "code": "account_disabled"}, status=status.HTTP_403_FORBIDDEN)
        if self.admin_only and not user.is_admin_role:
            return Response({"detail": "This login is for Jaivorg staff only."}, status=status.HTTP_403_FORBIDDEN)
        user.register_successful_login()
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        return Response({**tokens_for_user(user), "user": UserSerializer(user).data})


class AdminLoginView(LoginView):
    admin_only = True


class RefreshView(TokenRefreshView):
    serializer_class = JaivorgRefreshSerializer


class LogoutView(APIView):
    @extend_schema(request=LogoutSerializer, responses={205: None})
    def post(self, request):
        ser = LogoutSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            RefreshToken(ser.validated_data["refresh"]).blacklist()
        except TokenError:
            pass
        token = request.data.get("device_token")
        if token:
            DeviceToken.objects.filter(user=request.user, token=token).delete()
        return Response(status=status.HTTP_205_RESET_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class DeviceTokenView(APIView):
    @extend_schema(request=DeviceTokenSerializer, responses={204: None})
    def post(self, request):
        ser = DeviceTokenSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        DeviceToken.objects.update_or_create(
            token=ser.validated_data["token"],
            defaults={"user": request.user, "platform": ser.validated_data.get("platform", "android"), "kind": ser.validated_data.get("kind", "registration_token")},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class CheckRegistrationTokenView(APIView):
    """Lets the app tell the farmer early whether a token is usable. The binding check happens
    again, under a row lock, when the food forest is submitted."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "token_check"

    @extend_schema(request=inline_serializer("TokenCheck", {"code": serializers.CharField()}), responses=inline_serializer("TokenCheckResult", {"valid": serializers.BooleanField(), "detail": serializers.CharField()}))
    def post(self, request):
        code = RegistrationToken.normalize(request.data.get("code"))
        token = RegistrationToken.objects.filter(code=code).first()
        if token is None:
            return Response({"valid": False, "detail": "This registration token is not valid."})
        if token.is_used:
            return Response({"valid": False, "detail": "This registration token has already been used."})
        if token.is_expired:
            return Response({"valid": False, "detail": "This registration token has expired."})
        return Response({"valid": True, "detail": "Token is valid."})


# ---------------------------------------------------------------- admin side


class RegistrationTokenAdminViewSet(mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = RegistrationTokenSerializer
    permission_classes = [IsAdminRole]
    queryset = RegistrationToken.objects.select_related("issued_by", "used_by")

    def get_queryset(self):
        qs = super().get_queryset()
        state = self.request.query_params.get("status")
        if state == "used":
            qs = qs.filter(used_at__isnull=False)
        elif state == "unused":
            qs = qs.filter(used_at__isnull=True)
        return qs

    @extend_schema(request=IssueTokensSerializer, responses={201: RegistrationTokenSerializer(many=True)})
    def create(self, request):
        ser = IssueTokensSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            tokens = [
                RegistrationToken.objects.create(
                    issued_by=request.user,
                    note=ser.validated_data.get("note", ""),
                    expires_at=ser.validated_data.get("expires_at"),
                )
                for _ in range(ser.validated_data["count"])
            ]
            audit(request, AuditLog.Action.TOKEN_ISSUED, target_type="accounts.RegistrationToken", target_id=",".join(str(t.pk) for t in tokens), codes=[t.code for t in tokens], note=ser.validated_data.get("note", ""))
        return Response(RegistrationTokenSerializer(tokens, many=True).data, status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        if instance.is_used:
            raise serializers.ValidationError("A used token cannot be deleted.")
        audit(self.request, AuditLog.Action.DELETE, target=instance, code=instance.code)
        instance.delete()


class UserAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Super admins manage roles and lock accounts. Admins can only look."""

    serializer_class = AdminUserSerializer
    queryset = User.objects.annotate(forest_count=Count("food_forests")).order_by("name")

    def get_permissions(self):
        if self.action in ("set_role", "set_active"):
            return [IsSuperAdmin()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = super().get_queryset()
        q = self.request.query_params.get("search")
        if q:
            from django.db.models import Q

            qs = qs.filter(Q(name__icontains=q) | Q(phone__icontains=q) | Q(email__icontains=q))
        role = self.request.query_params.get("role")
        if role:
            qs = qs.filter(role=role)
        return qs

    @extend_schema(request=inline_serializer("SetRole", {"role": serializers.ChoiceField(choices=Role.choices)}), responses=AdminUserSerializer)
    @action(detail=True, methods=["post"], url_path="role")
    def set_role(self, request, pk=None):
        user = self.get_object()
        role = request.data.get("role")
        if role not in Role.values:
            return Response({"detail": "Unknown role."}, status=400)
        if user == request.user:
            return Response({"detail": "You cannot change your own role."}, status=400)
        old = user.role
        user.role = role
        user.is_staff = role != Role.USER
        user.save(update_fields=["role", "is_staff"])
        user.revoke_sessions()
        audit(request, AuditLog.Action.ROLE_CHANGE, target=user, old=old, new=role)
        return Response(AdminUserSerializer(user).data)

    @extend_schema(request=inline_serializer("SetActive", {"is_active": serializers.BooleanField()}), responses=AdminUserSerializer)
    @action(detail=True, methods=["post"], url_path="active")
    def set_active(self, request, pk=None):
        user = self.get_object()
        if user == request.user:
            return Response({"detail": "You cannot lock your own account."}, status=400)
        user.is_active = bool(request.data.get("is_active"))
        user.save(update_fields=["is_active"])
        if not user.is_active:
            user.revoke_sessions()
        audit(request, AuditLog.Action.ACCOUNT_LOCK, target=user, is_active=user.is_active)
        return Response(AdminUserSerializer(user).data)
