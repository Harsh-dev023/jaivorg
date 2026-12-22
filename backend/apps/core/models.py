from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    """Who did what to which record. Written for every sensitive admin action."""

    class Action(models.TextChoices):
        TOKEN_ISSUED = "token_issued", "Registration token issued"
        EXPORT = "export", "Export"
        DELETE = "delete", "Delete"
        ROLE_CHANGE = "role_change", "Role change"
        ACCOUNT_LOCK = "account_lock", "Account lock / unlock"
        BULK_NOTIFICATION = "bulk_notification", "Bulk notification"
        FOREST_UPDATE = "forest_update", "Food forest updated by admin"
        SEASON_UPDATE = "season_update", "Season dates changed"

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    action = models.CharField(max_length=40, choices=Action.choices, db_index=True)
    target_type = models.CharField(max_length=60, blank=True)
    target_id = models.CharField(max_length=60, blank=True)
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "audit_log"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.action} by {self.actor_id}"
