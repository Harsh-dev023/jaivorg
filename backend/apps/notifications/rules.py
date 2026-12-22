"""Automatic alert rules (wireframe notes + master prompt section 5).

Pure date logic lives here so it can be tested without Celery:

  irrigation       from the end of monsoon until the next monsoon; weekly for pond/river,
                   every two weeks for well, monthly for borewell
  pruning          food forests older than 5 years, in the days just before monsoon, once a year
  planting         every food forest, in the first week of monsoon, once a year
  water_logging    CRITICAL; forests marked water logging area, during monsoon, repeating
  fire             CRITICAL; forests marked fire prone, during summer, repeating
  filter_cleaning  forests with drip irrigation, all year, repeating
"""
from dataclasses import dataclass
from datetime import date, timedelta

from dateutil.relativedelta import relativedelta
from django.db.models import Max

from apps.forests.choices import ForestStatus, IrrigationMethod, WaterSource
from apps.forests.models import FoodForest

from .models import AlertType, NotificationRecipient

IRRIGATION_INTERVALS = {
    WaterSource.POND: 7,
    WaterSource.RIVER: 7,
    WaterSource.WELL: 14,
    WaterSource.BOREWELL: 30,
}
DEFAULT_INTERVALS = {AlertType.WATER_LOGGING: 7, AlertType.FIRE: 7, AlertType.FILTER_CLEANING: 30}
PLANTING_WINDOW_DAYS = 7
PRUNING_MIN_AGE_YEARS = 5

AUTO_TYPES = [
    AlertType.IRRIGATION, AlertType.PRUNING, AlertType.PLANTING,
    AlertType.WATER_LOGGING, AlertType.FIRE, AlertType.FILTER_CLEANING,
]


@dataclass(frozen=True)
class Window:
    start: date
    end: date  # inclusive

    def __contains__(self, day):
        return self.start <= day <= self.end


def active_window(alert_type, season, today):
    """The season window `today` falls in for this alert, or None when the alert is out of season."""
    y = today.year
    if alert_type == AlertType.IRRIGATION:
        if today > season.monsoon_end(y):
            return Window(season.monsoon_end(y) + timedelta(days=1), season.monsoon_start(y + 1) - timedelta(days=1))
        if today < season.monsoon_start(y):
            return Window(season.monsoon_end(y - 1) + timedelta(days=1), season.monsoon_start(y) - timedelta(days=1))
        return None
    if alert_type == AlertType.PRUNING:
        w = Window(season.monsoon_start(y) - timedelta(days=season.pre_monsoon_days), season.monsoon_start(y) - timedelta(days=1))
    elif alert_type == AlertType.PLANTING:
        w = Window(season.monsoon_start(y), season.monsoon_start(y) + timedelta(days=PLANTING_WINDOW_DAYS - 1))
    elif alert_type == AlertType.WATER_LOGGING:
        w = Window(season.monsoon_start(y), season.monsoon_end(y))
    elif alert_type == AlertType.FIRE:
        w = Window(season.summer_start(y), season.summer_end(y))
    elif alert_type == AlertType.FILTER_CLEANING:
        return Window(date.min, date.max)
    else:
        return None
    return w if today in w else None


def eligible_forests(alert_type, today):
    qs = FoodForest.objects.filter(status=ForestStatus.SUBMITTED).select_related("owner")
    if alert_type == AlertType.IRRIGATION:
        return qs.filter(water_source__in=list(IRRIGATION_INTERVALS))
    if alert_type == AlertType.PRUNING:
        return qs.filter(starting_date__lt=today - relativedelta(years=PRUNING_MIN_AGE_YEARS))
    if alert_type == AlertType.PLANTING:
        return qs
    if alert_type == AlertType.WATER_LOGGING:
        return qs.filter(water_logging_area=True)
    if alert_type == AlertType.FIRE:
        return qs.filter(fire_prone_area=True)
    if alert_type == AlertType.FILTER_CLEANING:
        return qs.filter(irrigation_method=IrrigationMethod.DRIP)
    return qs.none()


def interval_for(alert_type, forest, rule=None):
    """Days between repeats inside one window; None means once per window."""
    if alert_type == AlertType.IRRIGATION:
        return IRRIGATION_INTERVALS.get(forest.water_source)
    if alert_type in DEFAULT_INTERVALS:
        return (rule.interval_days if rule and rule.interval_days else None) or DEFAULT_INTERVALS[alert_type]
    return None


def last_auto_sent(alert_type, forest_ids):
    rows = (
        NotificationRecipient.objects.filter(alert_type=alert_type, source="auto", food_forest_id__in=forest_ids)
        .values("food_forest_id")
        .annotate(last=Max("sent_on"))
    )
    return {r["food_forest_id"]: r["last"] for r in rows}


def due_forests(alert_type, today, season, rule=None):
    window = active_window(alert_type, season, today)
    if window is None:
        return []
    forests = list(eligible_forests(alert_type, today))
    last = last_auto_sent(alert_type, [f.pk for f in forests])
    due = []
    for forest in forests:
        sent = last.get(forest.pk)
        if sent is not None and sent >= window.start:
            every = interval_for(alert_type, forest, rule)
            if every is None or (today - sent).days < every:
                continue
        due.append(forest)
    return due
