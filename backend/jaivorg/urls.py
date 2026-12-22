from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView


def health(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("health/", health),
    path("django-admin/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/", include("apps.forests.urls")),
    path("api/", include("apps.notifications.urls")),
    path("api/", include("apps.content.urls")),
    path("api/", include("apps.community.urls")),
    path("api/", include("apps.core.urls")),
    path("api/admin/", include("apps.accounts.admin_urls")),
    path("api/admin/", include("apps.forests.admin_urls")),
    path("api/admin/", include("apps.notifications.admin_urls")),
    path("api/admin/", include("apps.content.admin_urls")),
    path("api/admin/", include("apps.community.admin_urls")),
    path("api/admin/", include("apps.exports.urls")),
    path("api/admin/", include("apps.analytics.urls")),
]
