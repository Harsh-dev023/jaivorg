import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.accounts.tokens import tokens_for_user

from .conftest import auth, make_forest

pytestmark = pytest.mark.django_db

SIGNUP = {"name": "Cho Cho", "email": "cho@example.com", "phone": "9876543219", "address": "Palakkad", "password": "Green-forest-42", "tags": ["mango"]}


def test_register_validates_each_field(api):
    r = api.post("/api/auth/register/", {**SIGNUP, "phone": "98765", "email": "not-an-email", "name": "  ", "address": ""}, format="json")
    assert r.status_code == 400
    assert "10 digits" in str(r.data["phone"])
    assert "email" in r.data and "name" in r.data and "address" in r.data


def test_register_and_login_with_phone_or_email(api):
    r = api.post("/api/auth/register/", SIGNUP, format="json")
    assert r.status_code == 201, r.data
    assert r.data["user"]["role"] == "user" and r.data["access"]
    assert api.post("/api/auth/login/", {"identifier": "9876543219", "password": SIGNUP["password"]}).status_code == 200
    assert api.post("/api/auth/login/", {"identifier": "CHO@example.com", "password": SIGNUP["password"]}).status_code == 200


def test_register_rejects_duplicate_phone(api, farmer):
    r = api.post("/api/auth/register/", {**SIGNUP, "phone": farmer.phone}, format="json")
    assert r.status_code == 400 and "already registered" in str(r.data["phone"])


def test_role_is_in_token_claims(farmer):
    from rest_framework_simplejwt.tokens import AccessToken

    access = AccessToken(tokens_for_user(farmer)["access"])
    assert access["role"] == "user"
    assert access["tv"] == farmer.token_version


@override_settings(LOGIN_MAX_FAILED_ATTEMPTS=3, LOGIN_LOCKOUT_MINUTES=15)
def test_account_locks_after_repeated_failures(api, farmer):
    for _ in range(3):
        assert api.post("/api/auth/login/", {"identifier": farmer.phone, "password": "wrong"}).status_code == 401
    farmer.refresh_from_db()
    assert farmer.locked_until is not None
    r = api.post("/api/auth/login/", {"identifier": farmer.phone, "password": "Str0ng-pass!"})
    assert r.status_code == 423 and r.data["code"] == "account_locked"


def test_successful_login_resets_counter(api, farmer):
    api.post("/api/auth/login/", {"identifier": farmer.phone, "password": "wrong"})
    farmer.refresh_from_db()
    assert farmer.failed_login_attempts == 1
    assert api.post("/api/auth/login/", {"identifier": farmer.phone, "password": "Str0ng-pass!"}).status_code == 200
    farmer.refresh_from_db()
    assert farmer.failed_login_attempts == 0


def test_admin_login_refuses_farmers(api, farmer, admin_user):
    assert api.post("/api/auth/admin-login/", {"identifier": farmer.phone, "password": "Str0ng-pass!"}).status_code == 403
    r = api.post("/api/auth/admin-login/", {"identifier": admin_user.phone, "password": "Str0ng-pass!"})
    assert r.status_code == 200 and r.data["user"]["role"] == "admin"


def test_farmer_cannot_use_admin_endpoints(farmer_api):
    for url in ["/api/admin/forests/", "/api/admin/analytics/", "/api/admin/registration-tokens/", "/api/admin/notifications/", "/api/admin/faq/", "/api/admin/community/posts/", "/api/admin/exports/"]:
        assert farmer_api.get(url).status_code == 403, url


def test_demoted_admin_is_cut_off_immediately(admin_user, super_admin):
    admin_client = auth(APIClient(), admin_user)
    assert admin_client.get("/api/admin/forests/").status_code == 200
    super_client = auth(APIClient(), super_admin)
    assert super_client.post(f"/api/admin/users/{admin_user.pk}/role/", {"role": "user"}).status_code == 200
    # same (still unexpired) access token
    assert admin_client.get("/api/admin/forests/").status_code == 401
    assert admin_client.get("/api/auth/me/").status_code == 401


def test_disabled_account_cut_off_and_refresh_refused(farmer, super_admin):
    tokens = tokens_for_user(farmer)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    assert client.get("/api/auth/me/").status_code == 200
    auth(APIClient(), super_admin).post(f"/api/admin/users/{farmer.pk}/active/", {"is_active": False}, format="json")
    assert client.get("/api/auth/me/").status_code == 401
    assert APIClient().post("/api/auth/refresh/", {"refresh": tokens["refresh"]}).status_code == 401


def test_only_super_admin_changes_roles(admin_api, farmer):
    assert admin_api.post(f"/api/admin/users/{farmer.pk}/role/", {"role": "admin"}).status_code == 403


def test_logout_blacklists_refresh_token(farmer):
    tokens = tokens_for_user(farmer)
    client = auth(APIClient(), farmer)
    assert client.post("/api/auth/logout/", {"refresh": tokens["refresh"]}).status_code == 205
    assert APIClient().post("/api/auth/refresh/", {"refresh": tokens["refresh"]}).status_code == 401


def test_farmer_sees_only_own_forests(farmer_api, farmer, other_farmer):
    mine = make_forest(farmer)
    theirs = make_forest(other_farmer)
    ids = [f["id"] for f in farmer_api.get("/api/forests/").data["results"]]
    assert ids == [mine.pk]
    assert farmer_api.get(f"/api/forests/{theirs.pk}/").status_code == 404
    assert farmer_api.patch(f"/api/forests/{theirs.pk}/", {"location": "x"}, format="json").status_code == 404
    # Nearby shows the public view only
    nearby = farmer_api.get("/api/forests/nearby/").data["results"]
    assert {f["id"] for f in nearby} == {mine.pk, theirs.pk}
    assert "owner_phone" not in nearby[0] and "plot_address" not in nearby[0] and "total_expenditure" not in nearby[0]


def test_issuing_tokens_is_audited(admin_api):
    from apps.core.models import AuditLog

    r = admin_api.post("/api/admin/registration-tokens/", {"count": 3, "note": "Palakkad camp"}, format="json")
    assert r.status_code == 201 and len(r.data) == 3
    log = AuditLog.objects.get(action="token_issued")
    assert len(log.details["codes"]) == 3
