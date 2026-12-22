import logging

from celery import shared_task
from django.http import QueryDict
from django.utils import timezone

from apps.core import storage

from .builders import build_pdf, build_xlsx
from .models import ExportJob

log = logging.getLogger(__name__)


def forests_for(params):
    from apps.forests.filters import filtered_forests
    from apps.forests.models import FoodForest

    qd = QueryDict(mutable=True)
    for key, value in (params.get("filters") or {}).items():
        if isinstance(value, (list, tuple)):
            qd.setlist(key, [str(v) for v in value])
        elif value not in (None, ""):
            qd[key] = str(value).lower() if isinstance(value, bool) else str(value)
    if params.get("sort"):
        qd["sort"] = params["sort"]
    base = FoodForest.objects.all()
    if params.get("ids"):
        base = base.filter(pk__in=params["ids"])
    return filtered_forests(qd, base).select_related("owner").prefetch_related("plants", "boundaries", "addons")


@shared_task
def run_export(job_id):
    job = ExportJob.objects.get(pk=job_id)
    job.status = ExportJob.Status.RUNNING
    job.save(update_fields=["status"])
    try:
        forests = forests_for(job.params).iterator(chunk_size=200)
        if job.format == ExportJob.Format.PDF:
            data, count = build_pdf(forests)
            content_type = "application/pdf"
        else:
            data, count = build_xlsx(forests)
            content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        key = f"exports/{job.pk}/{job.filename}"
        storage.put_bytes(key, data, content_type)
        job.file_key, job.row_count, job.status = key, count, ExportJob.Status.DONE
    except Exception as exc:
        log.exception("export %s failed", job_id)
        job.status, job.error = ExportJob.Status.FAILED, str(exc)[:1000]
    job.finished_at = timezone.now()
    job.save()
    return job.status


@shared_task
def cleanup_old_exports(days=7):
    cutoff = timezone.now() - timezone.timedelta(days=days)
    for job in ExportJob.objects.filter(created_at__lt=cutoff):
        try:
            storage.delete_key(job.file_key)
        except Exception as exc:
            log.warning("could not delete export file %s: %s", job.file_key, exc)
        job.delete()
