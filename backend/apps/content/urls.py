from django.urls import path

from . import views

urlpatterns = [
    path("faq/", views.FAQListView.as_view(), name="faq"),
    path("knowledge/", views.KnowledgeListView.as_view(), name="knowledge"),
    path("highlights/current/", views.CurrentHighlightsView.as_view(), name="highlights-current"),
]
