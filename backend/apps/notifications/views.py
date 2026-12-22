from django.db.models import Count, Q
from django.http import QueryDict
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics, mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.audit import audit
from apps.core.models import AuditLog
from apps.core.permissions import IsAdminRole
from apps.forests.filters import filtered_forests
from apps.forests.models import FoodForest

from .defaults import ensure_default_rules
from .models import AlertRule, Category, Notification, NotificationRecipient, SeasonConfig
from .serializers import (
    AlertRuleSerializer,
    InboxSerializer,
    NotificationLogSerializer,
    SendAlertSerializer,
    SeasonConfigSerializer,
    TargetSerializer,
)
from .services import create_notification


class InboxViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """The farmer's notification inbox, so alerts can be read again."""

    serializer_class = InboxSerializer
    queryset = NotificationRecipient.objects.none()

    def get_queryset(self):
        return NotificationRecipient.objects.filter(user=self.request.user).select_related("notification", "food_forest").order_by("-id")

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        self.get_queryset().filter(pk=pk, read_at__isnull=True).update(read_at=timezone.now())
        return Response(status=204)

    @extend_schema(request=None, responses={204: None})
    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        self.get_queryset().filter(read_at__isnull=True).update(read_at=timezone.now())
        return Response(status=204)

    @extend_schema(responses=inline_serializer("UnreadCount", {"unread": serializers.IntegerField()}))
    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        return Response({"unread": self.get_queryset().filter(read_at__isnull=True).count()})


def resolve_target(target):
    mode = target["mode"]
    if mode == "selected":
        return FoodForest.objects.filter(pk__in=target["ids"], status="submitted").select_related("owner")
    if mode == "age":
        years = target["years"]
        params = {"age_min": years} if years >= 5 else {"age_min": years, "age_max": years}
        return filtered_forests(params).select_related("owner")
    qd = QueryDict(mutable=True)
    for key, value in (target.get("filters") or {}).items():
        if isinstance(value, (list, tuple)):
            qd.setlist(key, [str(v) for v in value])
        elif value not in (None, ""):
            qd[key] = str(value).lower() if isinstance(value, bool) else str(value)
    return filtered_forests(qd).select_related("owner")


class SendAlertView(APIView):
    """Generate Notifications (Set Notifications screen)."""

    permission_classes = [IsAdminRole]

    @extend_schema(request=SendAlertSerializer, responses={201: NotificationLogSerializer})
    def post(self, request):
        ser = SendAlertSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        forests = list(resolve_target(data["target"]))
        if not forests:
            return Response({"detail": "No food forests match this target."}, status=400)
        title = data.get("title") or dict(AlertRule._meta.get_field("alert_type").choices)[data["alert_type"]]
        notification = create_notification(
            alert_type=data["alert_type"], title=title, message=data["message"], forests=forests, source="manual",
            category=Category.CRITICAL if data["critical"] else Category.INFORMATIVE,
            created_by=request.user, target=data["target"],
        )
        audit(request, AuditLog.Action.BULK_NOTIFICATION, target=notification, recipients=len(forests), alert_type=data["alert_type"], mode=data["target"]["mode"])
        return Response(NotificationLogSerializer(notification).data, status=201)


class PreviewTargetView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(request=TargetSerializer, responses=inline_serializer("TargetPreview", {"count": serializers.IntegerField()}))
    def post(self, request):
        ser = TargetSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response({"count": resolve_target(ser.validated_data).count()})


class NotificationLogViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Every send, automatic or manual, with delivery and read counts."""

    permission_classes = [IsAdminRole]
    serializer_class = NotificationLogSerializer
    queryset = Notification.objects.none()

    def get_queryset(self):
        qs = Notification.objects.select_related("created_by").annotate(
            delivered=Count("recipients", filter=Q(recipients__push_status="sent")),
            read=Count("recipients", filter=Q(recipients__read_at__isnull=False)),
        )
        for field in ("alert_type", "category", "source"):
            value = self.request.query_params.get(field)
            if value:
                qs = qs.filter(**{field: value})
        return qs


class SeasonConfigView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = SeasonConfigSerializer
    http_method_names = ["get", "patch", "put"]

    def get_object(self):
        return SeasonConfig.current()

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        audit(self.request, AuditLog.Action.SEASON_UPDATE, target=obj, **{k: v for k, v in serializer.validated_data.items()})


class AlertRuleViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = AlertRuleSerializer
    http_method_names = ["get", "patch"]
    queryset = AlertRule.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return AlertRule.objects.none()
        ensure_default_rules()
        return AlertRule.objects.all()
