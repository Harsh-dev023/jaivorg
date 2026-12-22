from datetime import date
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import RegistrationToken, Role, User
from apps.accounts.tokens import tokens_for_user
from apps.forests.models import FoodForest, ForestBoundary, Plant


@pytest.fixture
def api():
    return APIClient()


def make_user(phone, role=Role.USER, name=None, password="Str0ng-pass!", **extra):
    return User.objects.create_user(phone=phone, password=password, name=name or f"User {phone[-3:]}", role=role, address="Palakkad", **extra)


@pytest.fixture
def farmer(db):
    return make_user("9876543210", name="Cho Cho", email="chocho@example.com")


@pytest.fixture
def other_farmer(db):
    return make_user("9876500000", name="Anu")


@pytest.fixture
def admin_user(db):
    return make_user("9000000001", role=Role.ADMIN, name="Admin")


@pytest.fixture
def super_admin(db):
    return make_user("9000000002", role=Role.SUPER_ADMIN, name="Super")


def auth(client, user):
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens_for_user(user)['access']}")
    return client


@pytest.fixture
def farmer_api(farmer):
    return auth(APIClient(), farmer)


@pytest.fixture
def admin_api(admin_user):
    return auth(APIClient(), admin_user)


@pytest.fixture
def token(admin_user):
    return RegistrationToken.objects.create(issued_by=admin_user)


COMPLETE = dict(
    plot_address="Cho Cho's Farm, Chocho land",
    location="Palakkad",
    latitude=Decimal("10.786999"),
    longitude=Decimal("76.654793"),
    plot_area_cents=Decimal("20"),
    starting_date=date(2020, 1, 1),
    land_type="multitier",
    slope_details="flat",
    present_stage="running",
    water_source="pond",
    irrigation_method="drip",
    daily_water_usage_litres=Decimal("1000"),
    soil_type="laterite",
    wind_condition="high",
    compost_vendor="jaivorg",
    total_expenditure=Decimal("100000"),
    food_forest_type="stand_alone",
)


def make_forest(owner, status="submitted", boundaries=("electric_fence",), plants=(("big", "Mango", "Malgova", 3),), **overrides):
    data = {**COMPLETE, **overrides}
    forest = FoodForest.objects.create(owner=owner, status=status, **data)
    for b in boundaries:
        ForestBoundary.objects.create(food_forest=forest, value=b)
    for tier, plant, breed, count in plants:
        Plant.objects.create(food_forest=forest, tier=tier, plant=plant, breed=breed, count=count)
    return forest
