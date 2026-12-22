from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, viewsets

from apps.core import storage
from apps.core.audit import audit
from apps.core.models import AuditLog
from apps.core.permissions import IsAdminRole

from .models import ExportJob
from .tasks import run_export


class ExportJobSerializer(serializers.ModelSerializer):
    filters = serializers.DictField(write_only=True, required=False, default=dict)
    ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False, default=list, max_length=5000)
    sort = serializers.CharField(write_only=True, required=False, allow_blank=True)
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = ExportJob
        fields = ["id", "format", "status", "row_count", "error", "created_at", "finished_at", "download_url", "filters", "ids", "sort"]
        read_only_fields = ["id", "status", "row_count", "error", "created_at", "finished_at"]

    def get_download_url(self, obj) -> str | None:
        if obj.status != ExportJob.Status.DONE or not obj.file_key:
            return None
        return storage.public_url(obj.file_key, download_name=obj.filename)


class ExportJobViewSet(mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Start an export of the food forests currently shown (filters + sort, or a selection),
    then poll GET /admin/exports/{id}/ until status is done and use download_url."""

    permission_classes = [IsAdminRole]
    serializer_class = ExportJobSerializer
    queryset = ExportJob.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ExportJob.objects.none()
        return ExportJob.objects.filter(created_by=self.request.user)

    @extend_schema(request=ExportJobSerializer, responses={201: ExportJobSerializer})
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        data = serializer.validated_data
        params = {"filters": data.pop("filters", {}), "ids": data.pop("ids", []), "sort": data.pop("sort", "")}
        job = serializer.save(created_by=self.request.user, params=params)
        audit(self.request, AuditLog.Action.EXPORT, target=job, format=job.format, **params)
        transaction.on_commit(lambda: run_export.delay(job.pk))
