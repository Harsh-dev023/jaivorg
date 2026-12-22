from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("registration-tokens", views.RegistrationTokenAdminViewSet, basename="admin-registration-tokens")
router.register("users", views.UserAdminViewSet, basename="admin-users")

urlpatterns = router.urls
