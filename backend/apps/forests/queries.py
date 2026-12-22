from django.db.models import Count, ExpressionWrapper, FloatField, IntegerField, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import ACos, Cast, Coalesce, Cos, Least, Lower, Radians, Sin

from .models import Photo, Plant


def with_stats(qs):
    """Adds tree_count, species_count and cover_key without row-multiplying joins."""
    plants = Plant.objects.filter(food_forest=OuterRef("pk")).order_by().values("food_forest")
    trees = plants.annotate(total=Sum("count")).values("total")
    species = plants.annotate(n=Count(Lower("plant"), distinct=True)).values("n")
    cover = Photo.objects.filter(food_forest=OuterRef("pk")).order_by("-uploaded_at").values("image_key")[:1]
    cover_thumb = Photo.objects.filter(food_forest=OuterRef("pk")).exclude(thumb_key="").order_by("-uploaded_at").values("thumb_key")[:1]
    return qs.annotate(
        tree_count=Coalesce(Subquery(trees, output_field=IntegerField()), Value(0)),
        species_count=Coalesce(Subquery(species, output_field=IntegerField()), Value(0)),
        cover_key=Subquery(cover),
        cover_thumb_key=Subquery(cover_thumb),
    )


def with_distance_km(qs, lat, lng):
    """Great-circle distance (spherical law of cosines) computed in SQL; works on MySQL and SQLite."""
    lat_r = Radians(Value(float(lat), output_field=FloatField()))
    lng_r = Radians(Value(float(lng), output_field=FloatField()))
    row_lat = Radians(Cast("latitude", FloatField()))
    row_lng = Radians(Cast("longitude", FloatField()))
    inner = ExpressionWrapper(
        Cos(lat_r) * Cos(row_lat) * Cos(row_lng - lng_r) + Sin(lat_r) * Sin(row_lat), output_field=FloatField()
    )
    # Least() guards against float drift slightly above 1, which would make ACOS return NULL.
    distance = ExpressionWrapper(
        Value(6371.0) * ACos(Least(inner, Value(1.0, output_field=FloatField()))), output_field=FloatField()
    )
    return qs.filter(latitude__isnull=False, longitude__isnull=False).annotate(distance_km=distance)


def search_forests(qs, q):
    q = (q or "").strip()
    if not q:
        return qs
    cond = Q(name__icontains=q) | Q(owner__name__icontains=q) | Q(location__icontains=q) | Q(plot_address__icontains=q) | Q(owner__phone__icontains=q)
    digits = q.upper().removeprefix("FF-").removeprefix("FF").lstrip("0")
    if digits.isdigit():
        cond |= Q(pk=int(digits))
    return qs.filter(cond)
