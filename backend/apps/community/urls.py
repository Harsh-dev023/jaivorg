from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("community/posts", views.PostViewSet, basename="community-posts")
urlpatterns = [path("community/my-plants/", views.MyPlantsView.as_view(), name="community-my-plants")] + router.urls
