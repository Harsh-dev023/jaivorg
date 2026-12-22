from rest_framework.views import exception_handler as drf_exception_handler


def exception_handler(exc, context):
    """Standard DRF errors, plus a top-level `detail` on every validation error so the app
    always has one message to show."""
    response = drf_exception_handler(exc, context)
    if response is not None and isinstance(response.data, dict) and "detail" not in response.data:
        first = next(iter(response.data.values()), None)
        if isinstance(first, list) and first:
            first = first[0]
        if isinstance(first, (str,)):
            response.data["detail"] = first
    return response
