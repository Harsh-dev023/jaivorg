from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("notifications", views.InboxViewSet, basename="inbox")
urlpatterns = router.urls
