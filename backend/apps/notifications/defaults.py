from .models import AlertType

DEFAULT_RULES = {
    AlertType.IRRIGATION: ("Irrigation reminder", "The monsoon is over. Please water your food forest regularly.", None),
    AlertType.PRUNING: ("Pruning time", "The monsoon is coming soon. Please prune your trees before the rains start.", None),
    AlertType.PLANTING: ("Planting time", "The monsoon has started. This is a good time to plant new saplings.", None),
    AlertType.WATER_LOGGING: ("Water logging alert", "Heavy rain season. Clear drainage channels so water does not stand around the roots.", 7),
    AlertType.FIRE: ("Fire alert", "Summer fire risk is high. Clear dry leaves near the boundary and keep water ready.", 7),
    AlertType.FILTER_CLEANING: ("Filter cleaning", "Please clean your water filter and drip heads this week.", 30),
}


def ensure_default_rules():
    from .models import AlertRule

    for alert_type, (title, message, interval) in DEFAULT_RULES.items():
        AlertRule.objects.get_or_create(
            alert_type=alert_type, defaults={"title": title, "message": message, "interval_days": interval}
        )
