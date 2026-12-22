from django.urls import path

from . import views

urlpatterns = [
    path("register/", views.RegisterView.as_view(), name="register"),
    path("login/", views.LoginView.as_view(), name="login"),
    path("admin-login/", views.AdminLoginView.as_view(), name="admin-login"),
    path("refresh/", views.RefreshView.as_view(), name="token-refresh"),
    path("logout/", views.LogoutView.as_view(), name="logout"),
    path("me/", views.MeView.as_view(), name="me"),
    path("devices/", views.DeviceTokenView.as_view(), name="device-token"),
    path("registration-tokens/check/", views.CheckRegistrationTokenView.as_view(), name="token-check"),
]
