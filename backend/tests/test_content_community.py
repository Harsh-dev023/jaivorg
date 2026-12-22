import pytest

from apps.community.models import CommunityPost

from .conftest import make_forest

pytestmark = pytest.mark.django_db


def test_faq_changes_show_immediately(admin_api, farmer_api):
    r = admin_api.post("/api/admin/faq/", {"question": "When to give Jeevamrutham?", "answer": "Every 15 days. https://youtu.be/abc"}, format="json")
    assert r.status_code == 201
    assert farmer_api.get("/api/faq/").data[0]["question"] == "When to give Jeevamrutham?"
    admin_api.patch(f"/api/admin/faq/{r.data['id']}/", {"question": "How often?"}, format="json")
    assert farmer_api.get("/api/faq/").data[0]["question"] == "How often?"
    admin_api.delete(f"/api/admin/faq/{r.data['id']}/")
    assert farmer_api.get("/api/faq/").data == []


def test_farmer_cannot_edit_faq(farmer_api):
    assert farmer_api.post("/api/admin/faq/", {"question": "q", "answer": "a"}).status_code == 403


def test_community_flow(farmer_api, farmer, admin_api, other_farmer):
    forest = make_forest(farmer)
    plant = forest.plants.first()
    choices = farmer_api.get("/api/community/my-plants/").data
    assert choices[0]["label"] == "Mango — Malgova"
    r = farmer_api.post(
        "/api/community/posts/",
        {"plant_id": plant.pk, "description": "yellow spots on leaves since last week", "symptom_tags": ["yellow_leaves", "spots"],
         "photo_keys": [f"uploads/{farmer.pk}/post_photo/a.jpg"]},
        format="json",
    )
    assert r.status_code == 201, r.data
    pid = r.data["id"]
    assert r.data["status"] == "open" and r.data["plant_label"] == "Mango — Malgova"
    # expert reply moves it to answered
    rep = admin_api.post(f"/api/admin/community/posts/{pid}/replies/", {"body": "Looks like early fungal leaf spot.", "as_expert": True}, format="json")
    assert rep.status_code == 201 and rep.data["is_expert"]
    assert CommunityPost.objects.get(pk=pid).status == "answered"
    farmer_api.post(f"/api/community/posts/{pid}/replies/", {"body": "Thank you, will try this."}, format="json")
    thread = farmer_api.get(f"/api/community/posts/{pid}/").data
    assert [r["is_expert"] for r in thread["replies"]] == [True, False]
    assert farmer_api.post(f"/api/community/posts/{pid}/resolve/").data["status"] == "resolved"
    assert admin_api.get("/api/admin/community/posts/?status=resolved").data["count"] == 1


def test_cannot_post_about_someone_elses_plant(farmer_api, other_farmer):
    theirs = make_forest(other_farmer).plants.first()
    r = farmer_api.post("/api/community/posts/", {"plant_id": theirs.pk, "description": "something wrong here"}, format="json")
    assert r.status_code == 400


def test_only_author_resolves(farmer_api, farmer, other_farmer):
    from .conftest import auth
    from rest_framework.test import APIClient

    forest = make_forest(farmer)
    pid = farmer_api.post("/api/community/posts/", {"plant_id": forest.plants.first().pk, "description": "wilting leaves"}, format="json").data["id"]
    assert auth(APIClient(), other_farmer).post(f"/api/community/posts/{pid}/resolve/").status_code == 403


def test_presign_rejects_bad_types(farmer_api):
    r = farmer_api.post("/api/uploads/presign/", {"purpose": "forest_photo", "content_type": "application/x-msdownload", "size": 100}, format="json")
    assert r.status_code == 400
    r = farmer_api.post("/api/uploads/presign/", {"purpose": "forest_photo", "content_type": "image/jpeg", "size": 1000}, format="json")
    assert r.status_code == 200 and r.data["key"].startswith(f"uploads/") and "X-Amz-Signature" in r.data["upload_url"]
    assert farmer_api.post("/api/uploads/presign/", {"purpose": "knowledge", "content_type": "application/pdf", "size": 10}, format="json").status_code == 400
