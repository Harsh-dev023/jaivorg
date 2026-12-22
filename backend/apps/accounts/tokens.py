from rest_framework_simplejwt.tokens import RefreshToken


def tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["tv"] = user.token_version
    refresh["name"] = user.name
    access = refresh.access_token  # copies custom claims
    return {"access": str(access), "refresh": str(refresh)}
