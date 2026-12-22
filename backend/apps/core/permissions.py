from rest_framework.permissions import BasePermission

ADMIN_ROLES = {"admin", "super_admin"}


def is_admin(user):
    return bool(user and user.is_authenticated and user.role in ADMIN_ROLES)


class IsAdminRole(BasePermission):
    message = "Admin access required."

    def has_permission(self, request, view):
        return is_admin(request.user)


class IsSuperAdmin(BasePermission):
    message = "Super admin access required."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == "super_admin")


class IsFarmer(BasePermission):
    """Any signed-in account. Admins may also use farmer screens for support."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)
