"""S3-compatible object storage. The app uploads straight to the bucket with pre-signed URLs;
Django only signs URLs and records object keys."""
import io
import uuid
from functools import lru_cache

import boto3
from botocore.config import Config
from django.conf import settings

ALLOWED_IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
ALLOWED_DOC_TYPES = {"application/pdf": "pdf"}


@lru_cache(maxsize=2)
def _client(public=False):
    endpoint = settings.S3_PUBLIC_ENDPOINT_URL if public else settings.S3_ENDPOINT_URL
    return boto3.client(
        "s3",
        endpoint_url=endpoint or None,
        region_name=settings.S3_REGION,
        aws_access_key_id=settings.S3_ACCESS_KEY_ID,
        aws_secret_access_key=settings.S3_SECRET_ACCESS_KEY,
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


def internal_client():
    return _client(public=False)


def new_key(prefix, content_type):
    ext = {**ALLOWED_IMAGE_TYPES, **ALLOWED_DOC_TYPES}.get(content_type, "bin")
    return f"{prefix.strip('/')}/{uuid.uuid4().hex}.{ext}"


def presign_put(key, content_type):
    # Signed with the public endpoint so the phone can reach it (MinIO in docker vs localhost).
    return _client(public=True).generate_presigned_url(
        "put_object",
        Params={"Bucket": settings.S3_BUCKET, "Key": key, "ContentType": content_type},
        ExpiresIn=settings.PRESIGN_EXPIRY_SECONDS,
    )


def public_url(key, download_name=None):
    """CDN URL when a CDN is configured, otherwise a short-lived pre-signed GET."""
    if not key:
        return None
    if key.startswith("http://") or key.startswith("https://"):
        return key
    if settings.MEDIA_CDN_URL and not download_name:
        return f"{settings.MEDIA_CDN_URL.rstrip('/')}/{key}"
    params = {"Bucket": settings.S3_BUCKET, "Key": key}
    if download_name:
        params["ResponseContentDisposition"] = f'attachment; filename="{download_name}"'
    return _client(public=True).generate_presigned_url("get_object", Params=params, ExpiresIn=3600)


def thumb_key(key):
    if not key:
        return None
    base, _, _ext = key.rpartition(".")
    return f"thumbs/{base}.jpg"


def put_bytes(key, data, content_type):
    internal_client().put_object(Bucket=settings.S3_BUCKET, Key=key, Body=data, ContentType=content_type)


def get_bytes(key):
    buf = io.BytesIO()
    internal_client().download_fileobj(settings.S3_BUCKET, key, buf)
    return buf.getvalue()


def delete_key(key):
    if key:
        internal_client().delete_object(Bucket=settings.S3_BUCKET, Key=key)


def ensure_bucket():
    client = internal_client()
    try:
        client.head_bucket(Bucket=settings.S3_BUCKET)
    except Exception:
        client.create_bucket(Bucket=settings.S3_BUCKET)
    # Browsers (the web admin) upload with XHR PUT, which needs CORS on the bucket.
    origins = list(settings.CORS_ALLOWED_ORIGINS) or ["*"]
    try:
        client.put_bucket_cors(
            Bucket=settings.S3_BUCKET,
            CORSConfiguration={"CORSRules": [{"AllowedOrigins": origins, "AllowedMethods": ["GET", "PUT", "HEAD"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600}]},
        )
    except Exception as exc:  # some S3-compatible servers manage CORS outside the API
        import logging

        logging.getLogger(__name__).warning("could not set bucket CORS: %s", exc)
