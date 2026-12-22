from dateutil.relativedelta import relativedelta
from django.utils import timezone
from django_filters import rest_framework as filters

from .choices import (
    BoundaryProtection,
    CompostVendor,
    FoodForestType,
    ForestStatus,
    IrrigationMethod,
    LandType,
    SlopeDetails,
    SoilType,
    Stage,
    WaterSource,
    WindCondition,
)
from .models import FoodForest
from .queries import search_forests

SORT_FIELDS = {
    "id": "id",
    "name": "owner__name",
    "location": "location",
    "plot_area": "plot_area_cents",
    "stage": "present_stage",
    "land_type": "land_type",
}


class FoodForestFilter(filters.FilterSet):
    """Admin 'Filter Food Forests' screen. Multi-value params repeat: ?soil_type=red&soil_type=hill."""

    search = filters.CharFilter(method="filter_search")
    ids = filters.BaseInFilter(field_name="id")
    status = filters.ChoiceFilter(choices=ForestStatus.choices)

    plot_area_min = filters.NumberFilter(field_name="plot_area_cents", lookup_expr="gte")
    plot_area_max = filters.NumberFilter(field_name="plot_area_cents", lookup_expr="lte")
    present_stage = filters.MultipleChoiceFilter(choices=Stage.choices)
    water_source = filters.MultipleChoiceFilter(choices=WaterSource.choices)
    irrigation_method = filters.MultipleChoiceFilter(choices=IrrigationMethod.choices)
    water_usage_min = filters.NumberFilter(field_name="daily_water_usage_litres", lookup_expr="gte")
    water_usage_max = filters.NumberFilter(field_name="daily_water_usage_litres", lookup_expr="lte")
    soil_type = filters.MultipleChoiceFilter(choices=SoilType.choices)
    wind_condition = filters.MultipleChoiceFilter(choices=WindCondition.choices)
    land_type = filters.MultipleChoiceFilter(choices=LandType.choices)
    slope_details = filters.MultipleChoiceFilter(choices=SlopeDetails.choices)
    boundary_protection = filters.MultipleChoiceFilter(choices=BoundaryProtection.choices, method="filter_boundary")
    compost_vendor = filters.MultipleChoiceFilter(choices=CompostVendor.choices)
    expense_min = filters.NumberFilter(field_name="total_expenditure", lookup_expr="gte")
    expense_max = filters.NumberFilter(field_name="total_expenditure", lookup_expr="lte")
    food_forest_type = filters.MultipleChoiceFilter(choices=FoodForestType.choices)
    water_logging_area = filters.BooleanFilter()
    fire_prone_area = filters.BooleanFilter()
    uses_water_filter = filters.BooleanFilter()
    age_min = filters.NumberFilter(method="filter_age_min", help_text="Food forest age in whole years, at least")
    age_max = filters.NumberFilter(method="filter_age_max", help_text="Food forest age in whole years, at most")
    year = filters.NumberFilter(field_name="starting_date", lookup_expr="year")

    class Meta:
        model = FoodForest
        fields = []

    def filter_search(self, qs, name, value):
        return search_forests(qs, value)

    def filter_boundary(self, qs, name, values):
        if not values:
            return qs
        return qs.filter(boundaries__value__in=values).distinct()

    def filter_age_min(self, qs, name, value):
        # at least N full years old -> started on or before today minus N years
        cutoff = timezone.localdate() - relativedelta(years=int(value))
        return qs.filter(starting_date__lte=cutoff)

    def filter_age_max(self, qs, name, value):
        # at most N full years old -> started after today minus (N+1) years
        cutoff = timezone.localdate() - relativedelta(years=int(value) + 1)
        return qs.filter(starting_date__gt=cutoff)


def apply_sort(qs, sort):
    sort = sort or "id"
    desc = sort.startswith("-")
    field = SORT_FIELDS.get(sort.lstrip("-"), "id")
    return qs.order_by(f"-{field}" if desc else field, "id")


def filtered_forests(params, base_qs=None):
    """Used by the admin list, exports and notification targeting, so they always agree."""
    qs = base_qs if base_qs is not None else FoodForest.objects.all()
    data = params.copy() if hasattr(params, "copy") else dict(params)
    if not data.get("status"):
        if hasattr(data, "setlist"):
            data.setlist("status", [ForestStatus.SUBMITTED])
        else:
            data["status"] = ForestStatus.SUBMITTED
    fs = FoodForestFilter(data=data, queryset=qs)
    if not fs.is_valid():
        from rest_framework.exceptions import ValidationError

        raise ValidationError(fs.errors)
    sort = data.get("sort") if hasattr(data, "get") else None
    return apply_sort(fs.qs, sort)
