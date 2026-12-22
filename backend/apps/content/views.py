from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import generics, viewsets

from apps.core.audit import audit
from apps.core.models import AuditLog
from apps.core.permissions import IsAdminRole

from .models import FAQ, KnowledgeItem, WeeklyHighlight
from .serializers import FAQSerializer, HighlightSerializer, KnowledgeItemSerializer


class FAQListView(generics.ListAPIView):
    serializer_class = FAQSerializer
    pagination_class = None
    queryset = FAQ.objects.filter(is_published=True)


class KnowledgeListView(generics.ListAPIView):
    serializer_class = KnowledgeItemSerializer
    pagination_class = None

    def get_queryset(self):
        qs = KnowledgeItem.objects.filter(is_published=True)
        category = self.request.query_params.get("category")
        return qs.filter(category=category) if category else qs


class CurrentHighlightsView(generics.ListAPIView):
    """This week's highlight pictures (falls back to the most recent week that has any)."""

    serializer_class = HighlightSerializer
    pagination_class = None

    queryset = WeeklyHighlight.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return WeeklyHighlight.objects.none()
        today = timezone.localdate()
        latest = WeeklyHighlight.objects.filter(week_start__lte=today).order_by("-week_start").values_list("week_start", flat=True).first()
        if latest is None:
            return WeeklyHighlight.objects.none()
        return WeeklyHighlight.objects.filter(week_start=latest).select_related("photo", "food_forest__owner")


class _AuditedDeleteMixin:
    def perform_destroy(self, instance):
        audit(self.request, AuditLog.Action.DELETE, target=instance, label=str(instance)[:100])
        instance.delete()


class FAQAdminViewSet(_AuditedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = FAQSerializer
    pagination_class = None
    queryset = FAQ.objects.all()


class KnowledgeAdminViewSet(_AuditedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = KnowledgeItemSerializer
    queryset = KnowledgeItem.objects.all()


class HighlightAdminViewSet(_AuditedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = HighlightSerializer
    queryset = WeeklyHighlight.objects.select_related("photo", "food_forest__owner")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)
