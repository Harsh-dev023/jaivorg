from django.contrib import admin

from .models import FoodForest, Photo, Plant, SoilTest


class PlantInline(admin.TabularInline):
    model = Plant
    extra = 0


@admin.register(FoodForest)
class FoodForestAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "owner", "status", "location", "present_stage")
    list_filter = ("status", "present_stage", "land_type")
    search_fields = ("name", "owner__name", "location")
    inlines = [PlantInline]


admin.site.register(Photo)
admin.site.register(SoilTest)
