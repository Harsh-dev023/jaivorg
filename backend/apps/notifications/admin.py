from django.contrib import admin

from .models import AlertRule, Notification, SeasonConfig

admin.site.register(AlertRule)
admin.site.register(SeasonConfig)
admin.site.register(Notification)
