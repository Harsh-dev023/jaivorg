from django.urls import path

from .views import PresignUploadView, PublicConfigView

urlpatterns = [
    path("uploads/presign/", PresignUploadView.as_view(), name="presign-upload"),
    path("config/", PublicConfigView.as_view(), name="public-config"),
]
