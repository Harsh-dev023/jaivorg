from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("forests", views.AdminFoodForestViewSet, basename="admin-forests")
urlpatterns = router.urls
