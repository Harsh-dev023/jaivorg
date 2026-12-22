from datetime import date

import pytest
from django.utils import timezone

from apps.forests.models import Photo
from apps.forests.stages import STAGES, is_unlocked, unlock_date

from .conftest import make_forest

pytestmark = pytest.mark.django_db
START = date(2024, 1, 31)


def test_stage_list_matches_wireframe():
    keys = [s.key for s in STAGES]
    assert keys[:7] == ["land_before", "after_leveling", "during_planting", "week_2", "month_1", "month_3", "month_6"]
    assert keys[7:] == [f"year_{n}" for n in range(1, 11)]


@pytest.mark.parametrize(
    "stage,expected",
    [
        ("land_before", None),
        ("after_leveling", None),
        ("during_planting", date(2024, 1, 31)),
        ("week_2", date(2024, 2, 14)),
        ("month_1", date(2024, 2, 29)),  # month-end clamps in a leap year
        ("month_3", date(2024, 4, 30)),
        ("month_6", date(2024, 7, 31)),
        ("year_1", date(2025, 1, 31)),
        ("year_10", date(2034, 1, 31)),
    ],
)
def test_unlock_dates(stage, expected):
    assert unlock_date(stage, START) == expected


def test_unlocks_on_the_day_not_before():
    assert not is_unlocked("week_2", START, date(2024, 2, 13))
    assert is_unlocked("week_2", START, date(2024, 2, 14))
    assert is_unlocked("land_before", None, date(2000, 1, 1))
    assert not is_unlocked("during_planting", None, date(2100, 1, 1))


def key_for(user):
    return f"uploads/{user.pk}/forest_photo/abc.jpg"


def test_server_refuses_locked_stage(farmer_api, farmer):
    forest = make_forest(farmer, starting_date=timezone.localdate())
    r = farmer_api.post(f"/api/forests/{forest.pk}/photos/", {"stage": "year_1", "slot": 1, "key": key_for(farmer)}, format="json")
    assert r.status_code == 403 and r.data["code"] == "stage_locked"
    assert not Photo.objects.exists()


def test_open_stage_accepts_and_replaces_photo(farmer_api, farmer):
    forest = make_forest(farmer, starting_date=timezone.localdate())
    r = farmer_api.post(f"/api/forests/{forest.pk}/photos/", {"stage": "during_planting", "slot": 2, "key": key_for(farmer)}, format="json")
    assert r.status_code == 201
    r = farmer_api.post(f"/api/forests/{forest.pk}/photos/", {"stage": "during_planting", "slot": 2, "key": f"uploads/{farmer.pk}/forest_photo/new.jpg"}, format="json")
    assert r.status_code == 201
    assert Photo.objects.get().image_key.endswith("new.jpg")


def test_slot_range_and_key_ownership(farmer_api, farmer, other_farmer):
    forest = make_forest(farmer)
    assert farmer_api.post(f"/api/forests/{forest.pk}/photos/", {"stage": "land_before", "slot": 5, "key": key_for(farmer)}, format="json").status_code == 400
    assert farmer_api.post(f"/api/forests/{forest.pk}/photos/", {"stage": "land_before", "slot": 1, "key": key_for(other_farmer)}, format="json").status_code == 400


def test_photo_stage_listing(farmer_api, farmer):
    today = timezone.localdate()
    forest = make_forest(farmer, starting_date=today)
    data = farmer_api.get(f"/api/forests/{forest.pk}/photo-stages/").data
    stages = {s["key"]: s for s in data["stages"]}
    assert stages["during_planting"]["unlocked"] and not stages["week_2"]["unlocked"]
    assert stages["week_2"]["unlock_date"] == today + timezone.timedelta(days=14)
    assert len(stages["year_1"]["slots"]) == 4
