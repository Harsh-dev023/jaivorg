import io
import logging

from celery import shared_task
from django.conf import settings
from PIL import Image, ImageOps

from apps.core import storage

log = logging.getLogger(__name__)
THUMB_SIZE = (480, 480)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def make_thumbnail(self, photo_id):
    from .models import Photo

    photo = Photo.objects.filter(pk=photo_id).first()
    if photo is None:
        return
    try:
        raw = storage.get_bytes(photo.image_key)
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
        img.thumbnail(THUMB_SIZE)
        out = io.BytesIO()
        img.save(out, "JPEG", quality=72, optimize=True, progressive=True)
        key = storage.thumb_key(photo.image_key)
        storage.put_bytes(key, out.getvalue(), "image/jpeg")
        Photo.objects.filter(pk=photo_id, image_key=photo.image_key).update(thumb_key=key)
    except Exception as exc:  # network or bad image
        log.warning("thumbnail failed for photo %s: %s", photo_id, exc)
        raise self.retry(exc=exc)


@shared_task
def delete_objects(keys):
    for key in keys:
        try:
            storage.delete_key(key)
        except Exception as exc:
            log.warning("could not delete %s: %s", key, exc)


def queue_thumbnail(photo):
    if getattr(settings, "GENERATE_THUMBNAILS", True):
        make_thumbnail.delay(photo.pk)
