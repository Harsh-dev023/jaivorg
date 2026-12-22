"""Firebase Cloud Messaging. CRITICAL alerts use a high-importance Android channel so they show
as heads-up notifications; INFORMATIVE alerts use the normal channel. The channel ids must match
the ones the app creates (app/src/lib/push.ts)."""
import logging
from functools import lru_cache

from django.conf import settings

log = logging.getLogger(__name__)

CHANNELS = {"critical": "critical_alerts", "informative": "general_alerts"}


@lru_cache(maxsize=1)
def _firebase_app():
    import firebase_admin
    from firebase_admin import credentials

    return firebase_admin.initialize_app(credentials.Certificate(settings.FCM_CREDENTIALS_FILE))


def push_enabled():
    return bool(settings.FCM_ENABLED and settings.FCM_CREDENTIALS_FILE)


def build_message(token, title, body, category, data, kind="registration_token"):
    from firebase_admin import messaging

    critical = category == "critical"
    address = {"fid": token} if kind == "fid" else {"token": token}
    return messaging.Message(
        **address,
        notification=messaging.Notification(title=title, body=body),
        data={k: str(v) for k, v in data.items()},
        android=messaging.AndroidConfig(
            priority="high" if critical else "normal",
            notification=messaging.AndroidNotification(
                channel_id=CHANNELS[category],
                priority="max" if critical else "default",
                default_sound=True,
            ),
        ),
        apns=messaging.APNSConfig(
            headers={"apns-priority": "10" if critical else "5"},
            payload=messaging.APNSPayload(aps=messaging.Aps(sound="default")),
        ),
    )


def send_messages(messages):
    """Returns a list of (ok, error_code) in the same order as `messages`."""
    from firebase_admin import messaging

    results = []
    for i in range(0, len(messages), 500):
        batch = messaging.send_each(messages[i : i + 500], app=_firebase_app())
        for r in batch.responses:
            code = None
            if not r.success:
                code = getattr(r.exception, "code", None) or type(r.exception).__name__
            results.append((r.success, code))
    return results
