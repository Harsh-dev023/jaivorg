from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from .choices import (
    Addon,
    BoundaryProtection,
    CompostVendor,
    FoodForestType,
    ForestStatus,
    IrrigationMethod,
    LandType,
    SlopeDetails,
    SoilType,
    Stage,
    Tier,
    WaterSource,
    WindCondition,
)
from .stages import PHOTOS_PER_STAGE, STAGE_CHOICES

# Fields that must be filled before a food forest can be submitted (wireframe pages 1-3).
REQUIRED_ON_SUBMIT = [
    "plot_address", "latitude", "longitude", "plot_area_cents", "starting_date", "land_type", "slope_details",
    "present_stage", "water_source", "irrigation_method", "daily_water_usage_litres", "soil_type", "wind_condition",
    "compost_vendor", "total_expenditure", "food_forest_type",
]


class FoodForest(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="food_forests")
    name = models.CharField(max_length=150, blank=True)
    status = models.CharField(max_length=10, choices=ForestStatus.choices, default=ForestStatus.DRAFT, db_index=True)
    draft_step = models.PositiveSmallIntegerField(default=1)
    registration_token = models.OneToOneField(
        "accounts.RegistrationToken", null=True, blank=True, on_delete=models.PROTECT, related_name="food_forest"
    )

    # Page 1
    plot_address = models.TextField(blank=True)
    location = models.CharField(max_length=120, blank=True, db_index=True, help_text="Town / district, e.g. Palakkad")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    plot_area_cents = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, db_index=True)
    starting_date = models.DateField(null=True, blank=True, db_index=True)
    land_type = models.CharField(max_length=20, choices=LandType.choices, blank=True, db_index=True)
    slope_details = models.CharField(max_length=20, choices=SlopeDetails.choices, blank=True, db_index=True)

    # Page 2
    present_stage = models.CharField(max_length=20, choices=Stage.choices, blank=True, db_index=True)
    water_source = models.CharField(max_length=20, choices=WaterSource.choices, blank=True, db_index=True)
    irrigation_method = models.CharField(max_length=10, choices=IrrigationMethod.choices, blank=True, db_index=True)
    daily_water_usage_litres = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, db_index=True)
    soil_type = models.CharField(max_length=20, choices=SoilType.choices, blank=True, db_index=True)
    wind_condition = models.CharField(max_length=10, choices=WindCondition.choices, blank=True, db_index=True)

    # Page 3 (boundary protection and add-ons are multi-select: see ForestBoundary / ForestAddon)
    compost_vendor = models.CharField(max_length=10, choices=CompostVendor.choices, blank=True, db_index=True)
    total_expenditure = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True, db_index=True)
    food_forest_type = models.CharField(max_length=20, choices=FoodForestType.choices, blank=True, db_index=True)

    # Page 4
    min_temperature_c = models.DecimalField(max_digits=5, decimal_places=1, null=True, blank=True)
    max_temperature_c = models.DecimalField(max_digits=5, decimal_places=1, null=True, blank=True)
    humidity_percent = models.DecimalField(max_digits=5, decimal_places=1, null=True, blank=True)
    max_wind_speed_kmph = models.DecimalField(max_digits=6, decimal_places=1, null=True, blank=True)
    annual_rainfall_cm = models.DecimalField(max_digits=7, decimal_places=1, null=True, blank=True)
    elevation_feet = models.DecimalField(max_digits=8, decimal_places=1, null=True, blank=True)
    uses_water_filter = models.BooleanField(default=False, db_index=True)
    water_logging_area = models.BooleanField(default=False, db_index=True)
    fire_prone_area = models.BooleanField(default=False, db_index=True)
    field_sketch = models.CharField(max_length=300, blank=True, help_text="Object key of the field sketch / map image")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "food_forests"
        ordering = ["id"]
        indexes = [models.Index(fields=["latitude", "longitude"], name="ff_latlng_idx")]

    def __str__(self):
        return f"{self.code} {self.name}"

    @property
    def code(self):
        return f"FF-{self.pk:05d}" if self.pk else ""

    def save(self, *args, **kwargs):
        if not self.name and self.owner_id:
            self.name = f"{self.owner.name}'s Food Forest"
        super().save(*args, **kwargs)

    def missing_required_fields(self):
        missing = [f for f in REQUIRED_ON_SUBMIT if getattr(self, f) in (None, "")]
        if not self.boundaries.exists():
            missing.append("boundary_protection")
        if not self.plants.exists():
            missing.append("plants")
        return missing

    def new_plant_count(self):
        return sum(p.count for p in self.plants.all() if not p.is_existing)

    def expenditure_per_pit(self):
        """Total expenditure ÷ number of new plants, nurse plants included."""
        pits = self.new_plant_count()
        if not self.total_expenditure or not pits:
            return None
        return (Decimal(self.total_expenditure) / pits).quantize(Decimal("0.01"))

    def age_days(self, today=None):
        if not self.starting_date:
            return None
        return ((today or timezone.localdate()) - self.starting_date).days

    def last_jeevamrutham(self):
        log = self.jeevamrutham_logs.order_by("-given_on").first()
        return log.given_on if log else None


class ForestBoundary(models.Model):
    food_forest = models.ForeignKey(FoodForest, on_delete=models.CASCADE, related_name="boundaries")
    value = models.CharField(max_length=30, choices=BoundaryProtection.choices, db_index=True)

    class Meta:
        db_table = "forest_boundaries"
        unique_together = [("food_forest", "value")]


class ForestAddon(models.Model):
    food_forest = models.ForeignKey(FoodForest, on_delete=models.CASCADE, related_name="addons")
    value = models.CharField(max_length=30, choices=Addon.choices, db_index=True)

    class Meta:
        db_table = "addons"
        unique_together = [("food_forest", "value")]


class Plant(models.Model):
    food_forest = models.ForeignKey(FoodForest, on_delete=models.CASCADE, related_name="plants")
    tier = models.CharField(max_length=10, choices=Tier.choices, db_index=True)
    plant = models.CharField(max_length=80, db_index=True)
    breed = models.CharField(max_length=80, blank=True)
    count = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(100000)])
    is_existing = models.BooleanField(default=False, help_text="True for plants that were there before planting")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "plants"
        ordering = ["is_existing", "position", "id"]  # keeps the order the farmer entered them

    def __str__(self):
        return f"{self.plant} — {self.breed}" if self.breed else self.plant


class Photo(models.Model):
    food_forest = models.ForeignKey(FoodForest, on_delete=models.CASCADE, related_name="photos")
    stage = models.CharField(max_length=20, choices=STAGE_CHOICES, db_index=True)
    slot = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(PHOTOS_PER_STAGE)])
    image_key = models.CharField(max_length=300)
    thumb_key = models.CharField(max_length=300, blank=True)
    taken_at = models.DateTimeField(null=True, blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    uploaded_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "photos"
        unique_together = [("food_forest", "stage", "slot")]
        ordering = ["food_forest", "stage", "slot"]


class SoilTest(models.Model):
    food_forest = models.ForeignKey(FoodForest, on_delete=models.CASCADE, related_name="soil_tests")
    tested_on = models.DateField(db_index=True)
    ph = models.DecimalField(max_digits=4, decimal_places=2, validators=[MinValueValidator(0), MaxValueValidator(14)])
    moisture = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, help_text="%")
    npk = models.CharField(max_length=30, blank=True, help_text="N-P-K reading, e.g. 10-26-26")
    phosphate = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    organic_carbon = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, help_text="%")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "soil_tests"
        ordering = ["-tested_on", "-id"]


class JeevamruthamLog(models.Model):
    food_forest = models.ForeignKey(FoodForest, on_delete=models.CASCADE, related_name="jeevamrutham_logs")
    given_on = models.DateField()
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "jeevamrutham_log"
        ordering = ["-given_on"]


class WaterUsageLog(models.Model):
    """One reading per food forest per day; feeds Average Water Usage and the trend chart."""

    food_forest = models.ForeignKey(FoodForest, on_delete=models.CASCADE, related_name="water_logs")
    litres = models.DecimalField(max_digits=10, decimal_places=2)
    recorded_on = models.DateField(db_index=True)

    class Meta:
        db_table = "water_usage_log"
        unique_together = [("food_forest", "recorded_on")]
        ordering = ["-recorded_on"]


def record_water_usage(forest, litres=None, on=None):
    litres = forest.daily_water_usage_litres if litres is None else litres
    if litres is None or forest.status != ForestStatus.SUBMITTED:
        return
    WaterUsageLog.objects.update_or_create(
        food_forest=forest, recorded_on=on or timezone.localdate(), defaults={"litres": litres}
    )
