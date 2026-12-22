from django.db.models import Avg, Count, Sum
from django.db.models.functions import ExtractMonth, Lower
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsAdminRole
from apps.forests.choices import ForestStatus, Stage, Tier
from apps.forests.models import FoodForest, Plant, WaterUsageLog

TOP_SPECIES = 8


def _num(v, places=1):
    return round(float(v), places) if v is not None else None


class AnalyticsView(APIView):
    """Overview / Data Analytics. `year` limits to food forests started that year (and shows that
    year's water trend); `stage` limits to one present stage."""

    permission_classes = [IsAdminRole]

    @extend_schema(parameters=[OpenApiParameter("year", int), OpenApiParameter("stage", str)], responses=OpenApiTypes.OBJECT)
    def get(self, request):
        today = timezone.localdate()
        forests = FoodForest.objects.filter(status=ForestStatus.SUBMITTED)
        year = request.query_params.get("year")
        stage = request.query_params.get("stage")
        if year and year.isdigit():
            forests = forests.filter(starting_date__year=int(year))
        if stage in Stage.values:
            forests = forests.filter(present_stage=stage)

        agg = forests.aggregate(
            count=Count("id"),
            total_area=Sum("plot_area_cents"),
            avg_area=Avg("plot_area_cents"),
            avg_water=Avg("daily_water_usage_litres"),
        )
        starts = [d for d in forests.values_list("starting_date", flat=True) if d]
        avg_days = round(sum((today - d).days for d in starts) / len(starts)) if starts else None

        plants = Plant.objects.filter(food_forest__in=forests)
        new_plants = plants.filter(is_existing=False)
        by_tier = {row["tier"]: row["n"] for row in new_plants.values("tier").annotate(n=Sum("count"))}
        species = list(
            plants.annotate(name=Lower("plant")).values("name").annotate(n=Sum("count")).order_by("-n")
        )
        diversity = [{"plant": s["name"].title(), "count": s["n"]} for s in species[:TOP_SPECIES]]
        other = sum(s["n"] for s in species[TOP_SPECIES:])
        if other:
            diversity.append({"plant": "Other", "count": other})

        trend_year = int(year) if year and year.isdigit() else today.year
        monthly = {
            row["m"]: row["v"]
            for row in WaterUsageLog.objects.filter(food_forest__in=forests, recorded_on__year=trend_year)
            .annotate(m=ExtractMonth("recorded_on")).values("m").annotate(v=Avg("litres"))
        }
        stages = {row["present_stage"]: row["n"] for row in forests.values("present_stage").annotate(n=Count("id"))}

        return Response(
            {
                "filters": {"year": year or None, "stage": stage or None},
                "tiles": {
                    "food_forest_count": agg["count"],
                    "species_diversity": len(species),
                    "trees_planted": sum(by_tier.values()),
                    "average_water_usage": _num(agg["avg_water"]),
                    "total_area_cents": _num(agg["total_area"], 2),
                    "average_plot_size_cents": _num(agg["avg_area"], 2),
                    "average_days_since_planted": avg_days,
                    "new_plantation": {t: by_tier.get(t, 0) for t in Tier.values},
                },
                "water_usage_trend": {"year": trend_year, "months": [{"month": m, "litres": _num(monthly.get(m))} for m in range(1, 13)]},
                "plant_diversity": diversity,
                "stages": [{"stage": s, "label": label, "count": stages.get(s, 0)} for s, label in Stage.choices],
                "years": sorted({d.year for d in FoodForest.objects.filter(status=ForestStatus.SUBMITTED, starting_date__isnull=False).values_list("starting_date", flat=True)}, reverse=True),
            }
        )
