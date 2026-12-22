import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "jaivorg.settings")

app = Celery("jaivorg")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

app.conf.beat_schedule = {
    # Evaluates every automatic alert rule once a day at 07:00 IST.
    "run-alert-rules-daily": {
        "task": "apps.notifications.tasks.run_alert_rules",
        "schedule": crontab(hour=7, minute=0),
    },
    "cleanup-expired-exports": {
        "task": "apps.exports.tasks.cleanup_old_exports",
        "schedule": crontab(hour=3, minute=30),
    },
}
