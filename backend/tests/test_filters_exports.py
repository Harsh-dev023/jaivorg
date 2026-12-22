import io
from datetime import date
from decimal import Decimal

import pytest
from dateutil.relativedelta import relativedelta
from django.utils import timezone

from apps.core.models import AuditLog
from apps.exports.builders import build_pdf, build_xlsx
from apps.exports.models import ExportJob
from apps.forests.models import FoodForest

from .conftest import make_forest, make_user

pytestmark = pytest.mark.django_db


@pytest.fixture
def forests(farmer):
    today = timezone.localdate()
    b = make_user("9111111112", name="Bala")
    c = make_user("9111111113", name="Chitra")
    return {
        "a": make_forest(farmer, plot_area_cents=Decimal("20"), soil_type="laterite", water_source="pond", location="Palakkad",
                         boundaries=("electric_fence",), fire_prone_area=True, starting_date=today - relativedelta(years=1, days=5)),
        "b": make_forest(b, plot_area_cents=Decimal("55"), soil_type="red", water_source="well", location="Thrissur",
                         boundaries=("bio_fence_gliricidia", "stone_wall"), total_expenditure=Decimal("250000"),
                         starting_date=today - relativedelta(years=3, days=5), present_stage="planted"),
        "c": make_forest(c, plot_area_cents=Decimal("8"), soil_type="red", water_source="borewell", location="Ottapalam",
                         boundaries=("no_fencing",), water_logging_area=True, irrigation_method="tap",
                         starting_date=today - relativedelta(years=6), land_type="sloped"),
        "draft": make_forest(c, status="draft", location="Palakkad"),
    }


def ids(resp):
    return [f["id"] for f in resp.data["results"]]


def test_all_submitted_shown_by_default_sorted_by_id(admin_api, forests):
    assert ids(admin_api.get("/api/admin/forests/")) == [forests[k].pk for k in "abc"]


@pytest.mark.parametrize(
    "query,expected",
    [
        ("plot_area_min=10&plot_area_max=30", "a"),
        ("soil_type=red", "bc"),
        ("soil_type=red&soil_type=laterite", "abc"),
        ("water_source=well&water_source=borewell", "bc"),
        ("boundary_protection=stone_wall&boundary_protection=no_fencing", "bc"),
        ("expense_min=200000", "b"),
        ("fire_prone_area=true", "a"),
        ("water_logging_area=true", "c"),
        ("irrigation_method=tap", "c"),
        ("land_type=sloped", "c"),
        ("present_stage=planted", "b"),
        ("age_min=5", "c"),
        ("age_min=3&age_max=3", "b"),
        ("age_max=1", "a"),
        ("search=thrissur", "b"),
        ("search=Bala", "b"),
    ],
)
def test_filters(admin_api, forests, query, expected):
    assert ids(admin_api.get(f"/api/admin/forests/?{query}")) == [forests[k].pk for k in expected]


def test_search_by_food_forest_id(admin_api, forests):
    code = forests["b"].code
    assert ids(admin_api.get(f"/api/admin/forests/?search={code}")) == [forests["b"].pk]


@pytest.mark.parametrize("sort,expected", [("plot_area", "cab"), ("-plot_area", "bac"), ("name", "bca"), ("location", "cab")])
def test_sort(admin_api, forests, sort, expected):
    # owner names: Cho Cho (a), Bala (b), Chitra (c) -> Bala, Chitra, Cho Cho
    assert ids(admin_api.get(f"/api/admin/forests/?sort={sort}")) == [forests[k].pk for k in expected]


def test_invalid_filter_value_is_400(admin_api, forests):
    assert admin_api.get("/api/admin/forests/?soil_type=sand").status_code == 400


def test_select_all_ids(admin_api, forests):
    r = admin_api.get("/api/admin/forests/ids/?soil_type=red")
    assert sorted(r.data["ids"]) == sorted([forests["b"].pk, forests["c"].pk])


def test_xlsx_contains_every_forest_and_plants(forests):
    from openpyxl import load_workbook

    qs = FoodForest.objects.filter(status="submitted").order_by("id")
    data, count = build_xlsx(qs)
    assert count == 3
    wb = load_workbook(io.BytesIO(data))
    rows = list(wb["Food Forests"].iter_rows(values_only=True))
    assert rows[0][0] == "Food Forest ID" and "Expenditure per Pit (₹)" in rows[0]
    assert [r[0] for r in rows[1:]] == [f.code for f in qs]
    assert wb["Plants"].max_row == 4


def test_pdf_builds(forests):
    data, count = build_pdf(FoodForest.objects.filter(status="submitted"))
    assert data.startswith(b"%PDF") and count == 3


@pytest.mark.django_db(transaction=True)
def test_export_job_runs_and_is_audited(admin_api, forests, monkeypatch):
    stored = {}
    monkeypatch.setattr("apps.core.storage.put_bytes", lambda key, data, ct: stored.update({key: data}))
    r = admin_api.post("/api/admin/exports/", {"format": "xlsx", "filters": {"soil_type": ["red"]}, "sort": "-plot_area"}, format="json")
    assert r.status_code == 201, r.data
    job = ExportJob.objects.get(pk=r.data["id"])  # eager Celery in tests
    assert job.status == "done" and job.row_count == 2
    assert list(stored) == [job.file_key]
    poll = admin_api.get(f"/api/admin/exports/{job.pk}/").data
    assert poll["status"] == "done" and poll["download_url"]
    assert AuditLog.objects.filter(action="export").exists()


@pytest.mark.django_db(transaction=True)
def test_export_of_selection(admin_api, forests, monkeypatch):
    monkeypatch.setattr("apps.core.storage.put_bytes", lambda *a: None)
    r = admin_api.post("/api/admin/exports/", {"format": "pdf", "ids": [forests["a"].pk]}, format="json")
    assert ExportJob.objects.get(pk=r.data["id"]).row_count == 1


def test_admin_detail_and_update_is_audited(admin_api, forests):
    f = forests["a"]
    detail = admin_api.get(f"/api/admin/forests/{f.pk}/").data
    assert detail["owner_phone"] == "9876543210" and detail["expenditure_per_pit"] is not None
    r = admin_api.patch(f"/api/admin/forests/{f.pk}/", {"present_stage": "planted"}, format="json")
    assert r.status_code == 200
    assert AuditLog.objects.filter(action="forest_update", target_id=str(f.pk)).exists()


def test_analytics(admin_api, forests):
    data = admin_api.get("/api/admin/analytics/").data
    assert data["tiles"]["food_forest_count"] == 3
    assert data["tiles"]["total_area_cents"] == 83.0
    assert len(data["water_usage_trend"]["months"]) == 12
    staged = admin_api.get("/api/admin/analytics/?stage=planted").data
    assert staged["tiles"]["food_forest_count"] == 1


def test_nearby_orders_by_distance(farmer_api, forests):
    forests["b"].latitude, forests["b"].longitude = Decimal("10.527642"), Decimal("76.214435")  # Thrissur
    forests["b"].save()
    r = farmer_api.get("/api/forests/nearby/?lat=10.52&lng=76.21")
    assert r.data["results"][0]["id"] == forests["b"].pk
    assert r.data["results"][0]["distance_km"] < 2
    near = farmer_api.get("/api/forests/nearby/?lat=10.52&lng=76.21&radius_km=10")
    assert ids(near) == [forests["b"].pk]
    assert ids(farmer_api.get("/api/forests/nearby/?q=Ottapalam")) == [forests["c"].pk]
