from django.conf import settings
from django.db import models


class PostStatus(models.TextChoices):
    OPEN = "open", "Open"
    ANSWERED = "answered", "Answered"
    RESOLVED = "resolved", "Resolved"


class SymptomTag(models.TextChoices):
    YELLOW_LEAVES = "yellow_leaves", "Yellow leaves"
    WILTING = "wilting", "Wilting"
    SPOTS = "spots", "Spots"
    PEST_DAMAGE = "pest_damage", "Pest damage"
    FUNGUS = "fungus", "Fungus"


class CommunityPost(models.Model):
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="community_posts")
    food_forest = models.ForeignKey("forests.FoodForest", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    plant = models.ForeignKey("forests.Plant", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    plant_label = models.CharField(max_length=170, help_text="e.g. Mango — Malgova (kept if the plant row changes)")
    description = models.TextField()
    symptom_tags = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=10, choices=PostStatus.choices, default=PostStatus.OPEN, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "community_posts"
        ordering = ["-created_at"]


class PostPhoto(models.Model):
    post = models.ForeignKey(CommunityPost, on_delete=models.CASCADE, related_name="photos")
    image_key = models.CharField(max_length=300)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "post_photos"
        ordering = ["order"]


class CommunityReply(models.Model):
    post = models.ForeignKey(CommunityPost, on_delete=models.CASCADE, related_name="replies")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    body = models.TextField()
    is_expert = models.BooleanField(default=False, help_text="Shown with the 'Expert verified' badge")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "community_replies"
        ordering = ["created_at"]
