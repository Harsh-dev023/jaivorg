from django.db import transaction
from django.utils import timezone

from .models import Notification, NotificationRecipient, default_category


def create_notification(*, alert_type, title, message, forests, source, category=None, created_by=None, target=None, sent_on=None):
    """Creates the notification, one recipient row per food forest owner, and queues the push."""
    forests = list(forests)
    today = sent_on or timezone.localdate()
    with transaction.atomic():
        notification = Notification.objects.create(
            alert_type=alert_type,
            category=category or default_category(alert_type),
            title=title,
            message=message,
            source=source,
            created_by=created_by,
            target=target or {},
            recipient_count=len(forests),
        )
        NotificationRecipient.objects.bulk_create(
            [
                NotificationRecipient(
                    notification=notification, user_id=f.owner_id, food_forest=f,
                    alert_type=alert_type, source=source, sent_on=today,
                )
                for f in forests
            ]
        )
        from .tasks import send_push

        transaction.on_commit(lambda: send_push.delay(notification.pk))
    return notification
