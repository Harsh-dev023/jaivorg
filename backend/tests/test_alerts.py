from datetime import date

import pytest
from dateutil.relativedelta import relativedelta

from apps.core.models import AuditLog
from apps.notifications.models import AlertType, Notification, NotificationRecipient, SeasonConfig
from apps.notifications.rules import active_window, due_forests
from apps.notifications.tasks import run_alert_rules

from .conftest import make_forest

pytestmark = pytest.mark.django_db

# Default season: monsoon 1 Jun – 30 Sep, summer 1 Mar – 31 May, pruning 10 days before monsoon.


@pytest.fixture
def season():
    return SeasonConfig.current()


def test_windows(season):
    assert active_window(AlertType.IRRIGATION, season, date(2025, 7, 1)) is None  # monsoon
    w = active_window(AlertType.IRRIGATION, season, date(2025, 10, 1))
    assert (w.start, w.end) == (date(2025, 10, 1), date(2026, 5, 31))
    w = active_window(AlertType.IRRIGATION, season, date(2026, 2, 1))  # same dry season, across new year
    assert w.start == date(2025, 10, 1)
    assert active_window(AlertType.PRUNING, season, date(2025, 5, 22)) is not None
    assert active_window(AlertType.PRUNING, season, date(2025, 5, 21)) is None
    assert active_window(AlertType.PRUNING, season, date(2025, 6, 1)) is None
    assert active_window(AlertType.PLANTING, season, date(2025, 6, 1)) is not None
    assert active_window(AlertType.PLANTING, season, date(2025, 6, 8)) is None
    assert active_window(AlertType.WATER_LOGGING, season, date(2025, 8, 15)) is not None
    assert active_window(AlertType.WATER_LOGGING, season, date(2025, 10, 15)) is None
    assert active_window(AlertType.FIRE, season, date(2025, 4, 1)) is not None
    assert active_window(AlertType.FIRE, season, date(2025, 7, 1)) is None


@pytest.mark.parametrize("source,interval", [("pond", 7), ("river", 7), ("well", 14), ("borewell", 30)])
def test_irrigation_interval_by_water_source(farmer, season, source, interval):
    forest = make_forest(farmer, water_source=source)
    start = date(2025, 10, 1)
    assert [f.pk for f in due_forests(AlertType.IRRIGATION, start, season)] == [forest.pk]
    run_alert_rules(start.isoformat())
    assert due_forests(AlertType.IRRIGATION, start + relativedelta(days=interval - 1), season) == []
    assert [f.pk for f in due_forests(AlertType.IRRIGATION, start + relativedelta(days=interval), season)] == [forest.pk]


def test_irrigation_starts_only_after_monsoon(farmer, season):
    make_forest(farmer, water_source="pond")
    assert due_forests(AlertType.IRRIGATION, date(2025, 9, 30), season) == []
    assert len(due_forests(AlertType.IRRIGATION, date(2025, 10, 1), season)) == 1


def test_pruning_only_for_forests_older_than_5_years(farmer, other_farmer, season):
    day = date(2025, 5, 25)
    old = make_forest(farmer, starting_date=date(2019, 1, 1))
    make_forest(other_farmer, starting_date=date(2021, 1, 1))
    assert [f.pk for f in due_forests(AlertType.PRUNING, day, season)] == [old.pk]
    run_alert_rules(day.isoformat())
    # once per pre-monsoon window
    assert due_forests(AlertType.PRUNING, date(2025, 5, 30), season) == []


def test_planting_alert_once_at_monsoon_start(farmer, other_farmer, season):
    make_forest(farmer)
    make_forest(other_farmer)
    run_alert_rules("2025-06-01")
    assert NotificationRecipient.objects.filter(alert_type="planting").count() == 2
    run_alert_rules("2025-06-03")
    assert NotificationRecipient.objects.filter(alert_type="planting").count() == 2


def test_water_logging_is_critical_and_only_for_marked_forests(farmer, other_farmer, season):
    marked = make_forest(farmer, water_logging_area=True)
    make_forest(other_farmer)
    run_alert_rules("2025-07-10")
    n = Notification.objects.get(alert_type="water_logging")
    assert n.category == "critical" and n.source == "auto"
    assert list(n.recipients.values_list("food_forest_id", flat=True)) == [marked.pk]


def test_fire_alert_in_summer_only(farmer, season):
    make_forest(farmer, fire_prone_area=True)
    run_alert_rules("2025-07-10")
    assert not Notification.objects.filter(alert_type="fire").exists()
    run_alert_rules("2025-04-10")
    assert Notification.objects.get(alert_type="fire").category == "critical"


def test_filter_cleaning_for_drip_only(farmer, other_farmer, season):
    drip = make_forest(farmer, irrigation_method="drip")
    make_forest(other_farmer, irrigation_method="tap")
    assert [f.pk for f in due_forests(AlertType.FILTER_CLEANING, date(2025, 7, 1), season)] == [drip.pk]


def test_running_twice_on_the_same_day_sends_nothing_new(farmer, season):
    make_forest(farmer, water_source="well", irrigation_method="drip", fire_prone_area=True)
    first = run_alert_rules("2025-04-10")
    second = run_alert_rules("2025-04-10")
    assert sum(first.values()) > 0 and sum(second.values()) == 0


def test_admin_configures_season(admin_api, season):
    r = admin_api.patch("/api/admin/season-config/", {"monsoon_start_month": 5, "monsoon_start_day": 25}, format="json")
    assert r.status_code == 200
    assert SeasonConfig.current().monsoon_start(2025) == date(2025, 5, 25)
    bad = admin_api.patch("/api/admin/season-config/", {"monsoon_end_month": 4}, format="json")
    assert bad.status_code == 400


def test_manual_alert_to_forests_x_years_old(admin_api, farmer, other_farmer):
    from django.utils import timezone

    today = timezone.localdate()
    two = make_forest(farmer, starting_date=today - relativedelta(years=2, days=10))
    make_forest(other_farmer, starting_date=today - relativedelta(years=6))
    preview = admin_api.post("/api/admin/notifications/preview/", {"mode": "age", "years": 2}, format="json")
    assert preview.data["count"] == 1
    r = admin_api.post(
        "/api/admin/notifications/send/",
        {"alert_type": "other", "critical": True, "message": "Mulch before summer", "target": {"mode": "age", "years": 2}},
        format="json",
    )
    assert r.status_code == 201, r.data
    n = Notification.objects.get(source="manual")
    assert n.category == "critical"
    assert list(n.recipients.values_list("food_forest_id", flat=True)) == [two.pk]
    assert AuditLog.objects.filter(action="bulk_notification").exists()
    # 5+ includes the six-year-old forest
    assert admin_api.post("/api/admin/notifications/preview/", {"mode": "age", "years": 5}, format="json").data["count"] == 1


def test_manual_alert_to_filtered_and_selected(admin_api, farmer, other_farmer):
    a = make_forest(farmer, soil_type="red")
    b = make_forest(other_farmer, soil_type="laterite")
    r = admin_api.post("/api/admin/notifications/preview/", {"mode": "filters", "filters": {"soil_type": ["red"]}}, format="json")
    assert r.data["count"] == 1
    r = admin_api.post("/api/admin/notifications/preview/", {"mode": "selected", "ids": [a.pk, b.pk]}, format="json")
    assert r.data["count"] == 2


def test_inbox_lists_and_marks_read(farmer_api, farmer):
    make_forest(farmer, fire_prone_area=True)
    run_alert_rules("2025-04-10")
    items = farmer_api.get("/api/notifications/").data["results"]
    assert items and items[0]["category"] in ("critical", "informative")
    assert farmer_api.get("/api/notifications/unread-count/").data["unread"] == len(items)
    farmer_api.post("/api/notifications/read-all/")
    assert farmer_api.get("/api/notifications/unread-count/").data["unread"] == 0


@pytest.mark.django_db(transaction=True)
def test_push_is_skipped_and_logged_without_fcm(farmer, season):
    make_forest(farmer, fire_prone_area=True)
    run_alert_rules("2025-04-10")
    assert set(NotificationRecipient.objects.values_list("push_status", flat=True)) == {"skipped"}


@pytest.mark.django_db(transaction=True)
def test_push_uses_critical_channel(farmer, season, monkeypatch, settings):
    from apps.accounts.models import DeviceToken
    from apps.notifications import push

    settings.FCM_ENABLED = True
    settings.FCM_CREDENTIALS_FILE = "/tmp/none.json"
    DeviceToken.objects.create(user=farmer, token="tok-1")
    sent = []
    monkeypatch.setattr(push, "send_messages", lambda msgs: sent.extend(msgs) or [(True, None)] * len(msgs))
    make_forest(farmer, fire_prone_area=True)
    run_alert_rules("2025-04-10")
    fire = [m for m in sent if m.data["alert_type"] == "fire"]
    assert fire and fire[0].android.notification.channel_id == "critical_alerts" and fire[0].android.priority == "high"
    assert NotificationRecipient.objects.filter(alert_type="fire", push_status="sent").exists()
