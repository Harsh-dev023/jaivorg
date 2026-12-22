from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("faq", views.FAQAdminViewSet, basename="admin-faq")
router.register("knowledge", views.KnowledgeAdminViewSet, basename="admin-knowledge")
router.register("highlights", views.HighlightAdminViewSet, basename="admin-highlights")
urlpatterns = router.urls
