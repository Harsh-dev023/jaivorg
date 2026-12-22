from django.contrib import admin

from .models import FAQ, KnowledgeItem, WeeklyHighlight

admin.site.register(FAQ)
admin.site.register(KnowledgeItem)
admin.site.register(WeeklyHighlight)
