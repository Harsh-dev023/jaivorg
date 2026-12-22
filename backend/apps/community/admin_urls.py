from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("community/posts", views.AdminPostViewSet, basename="admin-community-posts")
urlpatterns = router.urls
