from datetime import date

from django.conf import settings
from django.db import models


class AlertType(models.TextChoices):
    IRRIGATION = "irrigation", "Irrigation Reminder"
    PRUNING = "pruning", "Pruning Schedule"
    WATER_LOGGING = "water_logging", "Water Logging Alert"
    FIRE = "fire", "Fire Alert"
    PLANTING = "planting", "Planting Time Alert"
    FILTER_CLEANING = "filter_cleaning", "Filter Cleaning Alert"
    OTHER = "other", "Other Alerts"


class Category(models.TextChoices):
    CRITICAL = "critical", "Critical"
    INFORMATIVE = "informative", "Informative"


CRITICAL_TYPES = {AlertType.WATER_LOGGING, AlertType.FIRE}


def default_category(alert_type):
    return Category.CRITICAL if alert_type in CRITICAL_TYPES else Category.INFORMATIVE


class SeasonConfig(models.Model):
    """Kerala season dates, set by admins. Stored as month/day so they repeat every year."""

    monsoon_start_month = models.PositiveSmallIntegerField(default=6)
    monsoon_start_day = models.PositiveSmallIntegerField(default=1)
    monsoon_end_month = models.PositiveSmallIntegerField(default=9)
    monsoon_end_day = models.PositiveSmallIntegerField(default=30)
    summer_start_month = models.PositiveSmallIntegerField(default=3)
    summer_start_day = models.PositiveSmallIntegerField(default=1)
    summer_end_month = models.PositiveSmallIntegerField(default=5)
    summer_end_day = models.PositiveSmallIntegerField(default=31)
    pre_monsoon_days = models.PositiveSmallIntegerField(default=10, help_text="How many days before the monsoon pruning alerts go out")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "season_config"

    @classmethod
    def current(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def _d(self, year, month, day):
        # 29 Feb in a non-leap year falls back to 28 Feb
        try:
            return date(year, month, day)
        except ValueError:
            return date(year, month, day - 1)

    def monsoon_start(self, year):
        return self._d(year, self.monsoon_start_month, self.monsoon_start_day)

    def monsoon_end(self, year):
        return self._d(year, self.monsoon_end_month, self.monsoon_end_day)

    def summer_start(self, year):
        return self._d(year, self.summer_start_month, self.summer_start_day)

    def summer_end(self, year):
        return self._d(year, self.summer_end_month, self.summer_end_day)


class AlertRule(models.Model):
    """One row per automatic alert. Admins can switch a rule off and edit its wording."""

    alert_type = models.CharField(max_length=20, choices=AlertType.choices, unique=True)
    enabled = models.BooleanField(default=True)
    interval_days = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Repeat interval inside the season; empty = once per season")
    title = models.CharField(max_length=120)
    message = models.TextField()
    last_run_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "alert_rules"
        ordering = ["alert_type"]

    def __str__(self):
        return self.get_alert_type_display()


class Notification(models.Model):
    class Source(models.TextChoices):
        AUTO = "auto", "Automatic"
        MANUAL = "manual", "Sent by admin"

    alert_type = models.CharField(max_length=20, choices=AlertType.choices, db_index=True)
    category = models.CharField(max_length=12, choices=Category.choices, db_index=True)
    title = models.CharField(max_length=150)
    message = models.TextField()
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.MANUAL)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    target = models.JSONField(default=dict, blank=True)
    recipient_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]


class NotificationRecipient(models.Model):
    class PushStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"
        NO_DEVICE = "no_device", "No device registered"
        SKIPPED = "skipped", "Push disabled"

    notification = models.ForeignKey(Notification, on_delete=models.CASCADE, related_name="recipients")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    food_forest = models.ForeignKey("forests.FoodForest", null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    # Copied from the notification so 'when did this forest last get alert X' is one indexed query.
    alert_type = models.CharField(max_length=20, choices=AlertType.choices)
    source = models.CharField(max_length=10, default="manual")
    sent_on = models.DateField(db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    push_status = models.CharField(max_length=10, choices=PushStatus.choices, default=PushStatus.PENDING)
    pushed_at = models.DateTimeField(null=True, blank=True)
    error = models.CharField(max_length=300, blank=True)

    class Meta:
        db_table = "notification_recipients"
        ordering = ["-id"]
        indexes = [
            models.Index(fields=["food_forest", "alert_type", "source", "sent_on"], name="nr_forest_type_idx"),
            models.Index(fields=["user", "read_at"], name="nr_user_read_idx"),
        ]
