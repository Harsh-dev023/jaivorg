from django.conf import settings
from django.db import models


class FAQ(models.Model):
    question = models.CharField(max_length=300)
    answer = models.TextField(help_text="May contain YouTube links; the app makes them tappable.")
    order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "faq"
        ordering = ["order", "id"]

    def __str__(self):
        return self.question


class KnowledgeCategory(models.TextChoices):
    PRESENTATION = "presentation", "Food Forest Presentation"
    CLASSES = "classes_tutorials", "Classes and Tutorials"
    STUDY_REPORTS = "study_reports", "Study Reports"
    SEMINAR = "seminar", "Seminar Link"
    ARTICLES = "articles", "Articles"
    FOOD_PREPARATION = "food_preparation_videos", "Food Preparation Videos"
    SOIL_TESTING = "soil_testing_kit", "Tutorial for Soil Testing Kit"
    DRIP_IRRIGATION = "drip_irrigation", "Self-explanatory Video for Drip Irrigation"


class KnowledgeType(models.TextChoices):
    VIDEO = "video", "Video"
    PDF = "pdf", "PDF / document"
    LINK = "link", "Web link"
    ARTICLE = "article", "Article"


class KnowledgeItem(models.Model):
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=30, choices=KnowledgeCategory.choices, db_index=True)
    item_type = models.CharField(max_length=10, choices=KnowledgeType.choices, default=KnowledgeType.LINK)
    description = models.TextField(blank=True)
    url = models.URLField(blank=True, max_length=500)
    file_key = models.CharField(max_length=300, blank=True)
    thumbnail_key = models.CharField(max_length=300, blank=True)
    order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "knowledge_items"
        ordering = ["category", "order", "-created_at"]

    def __str__(self):
        return self.title


class WeeklyHighlight(models.Model):
    """Pictures from food forests picked by admins, shown on the farmer home screen."""

    week_start = models.DateField(db_index=True)
    food_forest = models.ForeignKey("forests.FoodForest", null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    photo = models.ForeignKey("forests.Photo", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    image_key = models.CharField(max_length=300, blank=True, help_text="Used when the picture is not from a food forest photo")
    caption = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "weekly_highlights"
        ordering = ["-week_start", "id"]
