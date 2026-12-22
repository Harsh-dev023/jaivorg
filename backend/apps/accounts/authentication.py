from django.utils.translation import gettext_lazy as _
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed


class JaivorgJWTAuthentication(JWTAuthentication):
    """JWT auth that re-checks the account on each request: a disabled account, a role change or
    a revoked session cuts the token off immediately instead of waiting for it to expire."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if validated_token.get("tv") != user.token_version:
            raise AuthenticationFailed(_("Session has been revoked. Please log in again."), code="token_revoked")
        if validated_token.get("role") != user.role:
            raise AuthenticationFailed(_("Your role has changed. Please log in again."), code="role_changed")
        return user
