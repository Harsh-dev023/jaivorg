from rest_framework import serializers

from . import storage


class MediaKeyField(serializers.CharField):
    """Accepts an object key the user uploaded (must sit under their own uploads prefix),
    returns a URL the client can display."""

    def __init__(self, **kwargs):
        kwargs.setdefault("allow_blank", True)
        kwargs.setdefault("allow_null", True)
        kwargs.setdefault("required", False)
        kwargs.setdefault("max_length", 300)
        super().__init__(**kwargs)

    def to_representation(self, value):
        return storage.public_url(value) if value else None

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not value:
            return ""
        request = self.context.get("request")
        if value.startswith("http://") or value.startswith("https://"):
            # The client echoed back a URL we gave it: keep the stored key unchanged.
            instance = getattr(self.parent, "instance", None)
            if instance is not None and not isinstance(instance, list):
                return getattr(instance, self.source, "") or ""
            raise serializers.ValidationError("Upload the file first and send its key.")
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated and user.role == "user":
            if not value.startswith(f"uploads/{user.pk}/"):
                raise serializers.ValidationError("This file does not belong to you.")
        return value
