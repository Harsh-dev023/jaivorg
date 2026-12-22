import logging

from celery import shared_task
from django.utils import timezone

from apps.accounts.models import DeviceToken

from . import push
from .models import AlertRule, Notification, NotificationRecipient, SeasonConfig
from .rules import AUTO_TYPES, due_forests

log = logging.getLogger(__name__)
INVALID_TOKEN_CODES = {"NOT_FOUND", "UNREGISTERED", "UnregisteredError", "registration-token-not-registered", "INVALID_ARGUMENT"}


@shared_task
def run_alert_rules(today=None):
    """Daily (Celery Beat). Sends every automatic alert that is due today."""
    from .defaults import ensure_default_rules
    from .services import create_notification

    ensure_default_rules()
    today = timezone.localdate() if today is None else (today if not isinstance(today, str) else timezone.datetime.fromisoformat(today).date())
    season = SeasonConfig.current()
    summary = {}
    for rule in AlertRule.objects.filter(enabled=True, alert_type__in=AUTO_TYPES):
        forests = due_forests(rule.alert_type, today, season, rule)
        if forests:
            create_notification(
                alert_type=rule.alert_type, title=rule.title, message=rule.message, forests=forests,
                source="auto", target={"rule": rule.alert_type, "date": today.isoformat()}, sent_on=today,
            )
        rule.last_run_at = timezone.now()
        rule.save(update_fields=["last_run_at"])
        summary[rule.alert_type] = len(forests)
    log.info("alert rules for %s: %s", today, summary)
    return summary


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_push(self, notification_id):
    notification = Notification.objects.filter(pk=notification_id).first()
    if notification is None:
        return
    recipients = list(
        NotificationRecipient.objects.filter(notification=notification, push_status=NotificationRecipient.PushStatus.PENDING)
        .select_related("food_forest")
    )
    if not recipients:
        return
    now = timezone.now()
    if not push.push_enabled():
        NotificationRecipient.objects.filter(pk__in=[r.pk for r in recipients]).update(push_status="skipped", pushed_at=now)
        log.info("FCM disabled; notification %s stored in inbox only", notification_id)
        return

    tokens = {}
    for t in DeviceToken.objects.filter(user_id__in={r.user_id for r in recipients}):
        tokens.setdefault(t.user_id, []).append((t.token, t.kind))

    messages, owners = [], []
    for r in recipients:
        user_tokens = tokens.get(r.user_id, [])
        if not user_tokens:
            r.push_status, r.pushed_at = "no_device", now
            continue
        title = notification.title
        if r.food_forest is not None:
            title = f"{notification.title} – {r.food_forest.name}"
        for token, kind in user_tokens:
            messages.append(
                push.build_message(
                    token, title, notification.message, notification.category,
                    {"notification_id": notification.pk, "recipient_id": r.pk, "alert_type": notification.alert_type,
                     "category": notification.category, "food_forest_id": r.food_forest_id or ""},
                    kind=kind,
                )
            )
            owners.append((r, token))
    try:
        results = push.send_messages(messages) if messages else []
    except Exception as exc:
        log.exception("FCM send failed")
        raise self.retry(exc=exc)

    dead_tokens = []
    for (r, token), (ok, code) in zip(owners, results):
        if ok:
            r.push_status, r.error = "sent", ""
        elif r.push_status != "sent":
            r.push_status, r.error = "failed", str(code)[:300]
        r.pushed_at = now
        if not ok and code in INVALID_TOKEN_CODES:
            dead_tokens.append(token)
    NotificationRecipient.objects.bulk_update(recipients, ["push_status", "pushed_at", "error"])
    if dead_tokens:
        DeviceToken.objects.filter(token__in=dead_tokens).delete()
