from decimal import Decimal

import pytest

from apps.accounts.models import RegistrationToken
from apps.forests.models import FoodForest, WaterUsageLog

from .conftest import COMPLETE, make_forest

pytestmark = pytest.mark.django_db


def as_json(data):
    return {k: str(v) if not isinstance(v, (list, bool)) else v for k, v in data.items()}


def test_draft_autosave_page_by_page(farmer_api, farmer):
    r = farmer_api.post("/api/forests/", {"draft_step": 1}, format="json")
    assert r.status_code == 201
    fid = r.data["id"]
    assert r.data["code"] == f"FF-{fid:05d}" and r.data["status"] == "draft"
    assert r.data["name"] == "Cho Cho's Food Forest"
    # page 1, partially filled, then leave
    r = farmer_api.patch(f"/api/forests/{fid}/", {"plot_area_cents": "20", "land_type": "multitier", "draft_step": 1}, format="json")
    assert r.status_code == 200
    # come back to the same page
    r = farmer_api.get(f"/api/forests/{fid}/")
    assert r.data["plot_area_cents"] == "20.00" and r.data["draft_step"] == 1
    r = farmer_api.patch(f"/api/forests/{fid}/", {"present_stage": "planted", "draft_step": 2}, format="json")
    assert r.data["draft_step"] == 2


def test_field_validation_on_each_save(farmer_api):
    fid = farmer_api.post("/api/forests/", {}, format="json").data["id"]
    r = farmer_api.patch(f"/api/forests/{fid}/", {"land_type": "mountain", "plot_area_cents": "-3", "humidity_percent": "140"}, format="json")
    assert r.status_code == 400
    assert {"land_type", "plot_area_cents", "humidity_percent"} <= set(r.data)
    r = farmer_api.patch(f"/api/forests/{fid}/", {"min_temperature_c": "30", "max_temperature_c": "20"}, format="json")
    assert r.status_code == 400 and "max_temperature_c" in r.data
    r = farmer_api.patch(f"/api/forests/{fid}/", {"boundary_protection": ["no_fencing", "stone_wall"]}, format="json")
    assert r.status_code == 400


def test_nurse_plants_restricted_to_banana_and_papaya(farmer_api):
    fid = farmer_api.post("/api/forests/", {}, format="json").data["id"]
    bad = farmer_api.patch(f"/api/forests/{fid}/", {"plants": [{"tier": "nurse", "plant": "Guava", "breed": "x", "count": 2}]}, format="json")
    assert bad.status_code == 400
    ok = farmer_api.patch(
        f"/api/forests/{fid}/",
        {"plants": [{"tier": "nurse", "plant": "banana", "breed": "Poovan", "count": 4}, {"tier": "nurse", "plant": "Papaya", "breed": "Red", "count": 2}, {"tier": "big", "plant": "Mango", "breed": "Malgova", "count": 3}]},
        format="json",
    )
    assert ok.status_code == 200
    assert [p["plant"] for p in ok.data["plants"]] == ["Banana", "Papaya", "Mango"]


def test_expenditure_per_pit_counts_nurse_plants(farmer):
    forest = make_forest(farmer, total_expenditure=Decimal("9000"), plants=(("big", "Mango", "Malgova", 3), ("nurse", "Banana", "Poovan", 6), ("big", "Jack", "", 5)))
    forest.plants.filter(plant="Jack").update(is_existing=True)  # existing plants are not new pits
    assert forest.expenditure_per_pit() == Decimal("1000.00")


def fill_complete_draft(farmer_api):
    fid = farmer_api.post("/api/forests/", {}, format="json").data["id"]
    payload = {**as_json(COMPLETE), "boundary_protection": ["electric_fence", "bio_fence_gliricidia"], "addons": ["fish_farming"],
               "plants": [{"tier": "big", "plant": "Mango", "breed": "Malgova", "count": 3}]}
    r = farmer_api.patch(f"/api/forests/{fid}/", payload, format="json")
    assert r.status_code == 200, r.data
    return fid


def test_submit_requires_all_required_fields(farmer_api, token):
    fid = farmer_api.post("/api/forests/", {"plot_area_cents": "12"}, format="json").data["id"]
    r = farmer_api.post(f"/api/forests/{fid}/submit/", {"registration_token": token.code}, format="json")
    assert r.status_code == 400
    assert "plot_address" in r.data["missing_fields"] and "plants" in r.data["missing_fields"]
    token.refresh_from_db()
    assert token.used_at is None


def test_submit_with_valid_token_marks_it_used(farmer_api, farmer, token):
    fid = fill_complete_draft(farmer_api)
    r = farmer_api.post(f"/api/forests/{fid}/submit/", {"registration_token": token.code.lower()}, format="json")
    assert r.status_code == 200, r.data
    assert r.data["status"] == "submitted"
    token.refresh_from_db()
    assert token.used_by == farmer and token.used_at is not None
    assert FoodForest.objects.get(pk=fid).registration_token == token
    assert WaterUsageLog.objects.filter(food_forest_id=fid).count() == 1


def test_invalid_token_rejected(farmer_api):
    fid = fill_complete_draft(farmer_api)
    r = farmer_api.post(f"/api/forests/{fid}/submit/", {"registration_token": "JVG-NOPE-NOPE"}, format="json")
    assert r.status_code == 400 and "not valid" in r.data["detail"]


def test_used_token_cannot_register_a_second_forest(farmer_api, token):
    first = fill_complete_draft(farmer_api)
    assert farmer_api.post(f"/api/forests/{first}/submit/", {"registration_token": token.code}, format="json").status_code == 200
    second = fill_complete_draft(farmer_api)
    r = farmer_api.post(f"/api/forests/{second}/submit/", {"registration_token": token.code}, format="json")
    assert r.status_code == 400 and "already been used" in r.data["detail"]


def test_expired_token_rejected(farmer_api, admin_user):
    from django.utils import timezone

    expired = RegistrationToken.objects.create(issued_by=admin_user, expires_at=timezone.now() - timezone.timedelta(days=1))
    fid = fill_complete_draft(farmer_api)
    r = farmer_api.post(f"/api/forests/{fid}/submit/", {"registration_token": expired.code}, format="json")
    assert r.status_code == 400 and "expired" in r.data["detail"]


def test_token_check_endpoint(farmer_api, token):
    assert farmer_api.post("/api/auth/registration-tokens/check/", {"code": token.code}).data["valid"] is True
    assert farmer_api.post("/api/auth/registration-tokens/check/", {"code": "JVG-XXXX-XXXX"}).data["valid"] is False


def test_update_after_submit_cannot_blank_required_fields(farmer_api, farmer):
    forest = make_forest(farmer)
    r = farmer_api.patch(f"/api/forests/{forest.pk}/", {"present_stage": "", "plants": []}, format="json")
    assert r.status_code == 400 and {"present_stage", "plants"} <= set(r.data)
    r = farmer_api.patch(f"/api/forests/{forest.pk}/", {"daily_water_usage_litres": "1500"}, format="json")
    assert r.status_code == 200
    assert WaterUsageLog.objects.filter(food_forest=forest, litres=Decimal("1500")).exists()


def test_overview_and_soil_tests(farmer_api, farmer):
    forest = make_forest(farmer, plants=(("big", "Mango", "Malgova", 3), ("big", "mango", "Neelam", 2), ("medium", "Jack", "Then Varika", 3)))
    farmer_api.post(f"/api/forests/{forest.pk}/jeevamrutham/", {"given_on": "2024-01-01"}, format="json")
    ov = farmer_api.get(f"/api/forests/{forest.pk}/overview/").data
    assert ov["species_count"] == 2 and ov["tree_count"] == 8 and ov["days_since_jeevamrutham"] > 0
    farmer_api.post(f"/api/forests/{forest.pk}/soil-tests/", {"tested_on": "2024-01-01", "ph": "6.5", "npk": "10-26-26"}, format="json")
    farmer_api.post(f"/api/forests/{forest.pk}/soil-tests/", {"tested_on": "2024-06-01", "ph": "6.8"}, format="json")
    bad = farmer_api.post(f"/api/forests/{forest.pk}/soil-tests/", {"tested_on": "2024-06-01", "ph": "15"}, format="json")
    assert bad.status_code == 400
    dates = [t["tested_on"] for t in farmer_api.get(f"/api/forests/{forest.pk}/soil-tests/").data]
    assert dates == ["2024-06-01", "2024-01-01"]  # newest first


def test_submitted_forest_cannot_be_deleted_by_farmer(farmer_api, farmer):
    forest = make_forest(farmer)
    assert farmer_api.delete(f"/api/forests/{forest.pk}/").status_code == 400
