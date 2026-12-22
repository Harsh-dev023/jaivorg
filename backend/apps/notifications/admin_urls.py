from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("notifications", views.NotificationLogViewSet, basename="admin-notifications")
router.register("alert-rules", views.AlertRuleViewSet, basename="admin-alert-rules")

urlpatterns = [
    path("notifications/send/", views.SendAlertView.as_view(), name="admin-send-alert"),
    path("notifications/preview/", views.PreviewTargetView.as_view(), name="admin-preview-target"),
    path("season-config/", views.SeasonConfigView.as_view(), name="admin-season-config"),
] + router.urls
