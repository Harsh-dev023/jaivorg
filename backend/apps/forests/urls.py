from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("forests", views.FoodForestViewSet, basename="forests")

urlpatterns = [
    path("forests/choices/", views.ChoicesView.as_view(), name="forest-choices"),
    path("forests/nearby/", views.NearbyForestsView.as_view(), name="forests-nearby"),
    path("forests/public/<int:pk>/", views.PublicForestView.as_view(), name="forest-public"),
] + router.urls
