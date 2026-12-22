"""Every dropdown in the registration wireframes, as fixed choices. Filters, exports and the app's
option lists all read these, so the values never drift apart."""
from django.db import models


class LandType(models.TextChoices):
    FLAT = "flat", "Flat"
    MULTITIER = "multitier", "Multitier"
    SLOPED = "sloped", "Sloped"


class SlopeDetails(models.TextChoices):
    FLAT = "flat", "Flat"
    SLIGHTLY_SLOPED = "slightly_sloped", "Slightly Sloped"
    MEDIUM_SLOPED = "medium_sloped", "Medium Sloped"
    HIGH_SLOPED = "high_sloped", "High Sloped"


class Stage(models.TextChoices):
    INITIAL = "initial_stage", "Initial Stage"
    COMPOSTED = "composted", "Composted"
    LAND_PREPARATION = "land_preparation", "Land Preparation"
    PLANTED = "planted", "Planted"
    RUNNING = "running", "Running"


class WaterSource(models.TextChoices):
    WELL = "well", "Well"
    POND = "pond", "Pond"
    BOREWELL = "borewell", "Borewell"
    RIVER = "river", "River"


class IrrigationMethod(models.TextChoices):
    DRIP = "drip", "Drip"
    TAP = "tap", "Tap"


class SoilType(models.TextChoices):
    COASTAL_ALLUVIUM = "coastal_alluvium", "Coastal Alluvium"
    MIXED_ALLUVIUM = "mixed_alluvium", "Mixed Alluvium"
    ACID_SALINE = "acid_saline", "Acid Saline Soils"
    LATERITE = "laterite", "Laterite Soils"
    BLACK_COTTON = "black_cotton", "Black Cotton Soils"
    RED = "red", "Red Soils"
    HILL = "hill", "Hill Soils"
    FOREST = "forest", "Forest Soils"
    KARI = "kari", "Kari Soils"


class WindCondition(models.TextChoices):
    LOW = "low", "Low"
    MEDIUM = "medium", "Medium"
    HIGH = "high", "High"


class BoundaryProtection(models.TextChoices):
    ELECTRIC_FENCE = "electric_fence", "Electric Fence"
    METAL_FENCE = "metal_fence", "Metal Fence"
    WOODEN_FENCE = "wooden_fence", "Wooden Fence"
    STONE_WALL = "stone_wall", "Stone Wall"
    BIO_GLIRICIDIA = "bio_fence_gliricidia", "Bio Fence – Gliricidia"
    BIO_PREMNA = "bio_fence_premna", "Bio Fence – Premna serratifolia"
    BIO_HIBISCUS = "bio_fence_hibiscus", "Bio Fence – Hibiscus"
    CEMENT_WALL = "cement_wall", "Cement Wall"
    NO_FENCING = "no_fencing", "No Fencing"


class CompostVendor(models.TextChoices):
    SELF = "self", "Self"
    JAIVORG = "jaivorg", "Jaivorg"


class FoodForestType(models.TextChoices):
    STAND_ALONE = "stand_alone", "Stand Alone"
    SURROUNDING_HOUSE = "surrounding_house", "Surrounding House"


class Addon(models.TextChoices):
    APICULTURE = "apiculture", "Apiculture (Honey Bee)"
    FISH_FARMING = "fish_farming", "Fish Farming"
    ELECTRIC_FENCE = "electric_fence", "Electric Fence"
    BIO_FENCE = "bio_fence", "Bio Fence"
    LIVE_SHADING = "live_shading_repetition", "Live Shading Repetition"


class Tier(models.TextChoices):
    BIG = "big", "Big Trees"
    MEDIUM = "medium", "Medium Trees"
    SMALL = "small", "Small Trees"
    NURSE = "nurse", "Nurse Plants"


# Nurse plants are restricted to these two species (wireframe: "RESTRICT NURSERY PLANTS TO ONLY
# BANANA AND PAPAYA WITH VARIETIES").
NURSE_PLANTS = ("Banana", "Papaya")


class ForestStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"


ALL_CHOICES = {
    "land_type": LandType,
    "slope_details": SlopeDetails,
    "present_stage": Stage,
    "water_source": WaterSource,
    "irrigation_method": IrrigationMethod,
    "soil_type": SoilType,
    "wind_condition": WindCondition,
    "boundary_protection": BoundaryProtection,
    "compost_vendor": CompostVendor,
    "food_forest_type": FoodForestType,
    "addons": Addon,
    "tier": Tier,
}
