from rest_framework import serializers

from apps.forests.filters import FoodForestFilter

from .models import AlertRule, AlertType, Notification, NotificationRecipient, SeasonConfig


class InboxSerializer(serializers.ModelSerializer):
    title = serializers.CharField(source="notification.title")
    message = serializers.CharField(source="notification.message")
    category = serializers.CharField(source="notification.category")
    created_at = serializers.DateTimeField(source="notification.created_at")
    food_forest_name = serializers.CharField(source="food_forest.name", default=None)

    class Meta:
        model = NotificationRecipient
        fields = ["id", "alert_type", "category", "title", "message", "food_forest", "food_forest_name", "created_at", "read_at"]


class NotificationLogSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", default=None)
    delivered = serializers.IntegerField(read_only=True, default=0)
    read = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Notification
        fields = ["id", "alert_type", "category", "title", "message", "source", "created_by_name", "target", "recipient_count", "delivered", "read", "created_at"]


class TargetSerializer(serializers.Serializer):
    MODES = [("filters", "Food forests matching filters"), ("selected", "Selected food forests"), ("age", "Food forests X years old")]

    mode = serializers.ChoiceField(choices=MODES)
    filters = serializers.DictField(required=False, default=dict)
    ids = serializers.ListField(child=serializers.IntegerField(), required=False, default=list, max_length=5000)
    years = serializers.IntegerField(required=False, min_value=1, max_value=5, help_text="5 means 5 years and older")

    def validate(self, attrs):
        if attrs["mode"] == "selected" and not attrs.get("ids"):
            raise serializers.ValidationError({"ids": "Select at least one food forest."})
        if attrs["mode"] == "age" and not attrs.get("years"):
            raise serializers.ValidationError({"years": "Choose the age in years."})
        if attrs["mode"] == "filters":
            allowed = set(FoodForestFilter.base_filters) | {"sort"}
            unknown = set(attrs.get("filters", {})) - allowed
            if unknown:
                raise serializers.ValidationError({"filters": f"Unknown filters: {', '.join(sorted(unknown))}"})
        return attrs


class SendAlertSerializer(serializers.Serializer):
    alert_type = serializers.ChoiceField(choices=AlertType.choices)
    critical = serializers.BooleanField(default=False)
    title = serializers.CharField(max_length=150, required=False, allow_blank=True)
    message = serializers.CharField(max_length=1000)
    target = TargetSerializer()

    def validate_message(self, value):
        if not value.strip():
            raise serializers.ValidationError("Message is required.")
        return value.strip()


class SeasonConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = SeasonConfig
        fields = [
            "monsoon_start_month", "monsoon_start_day", "monsoon_end_month", "monsoon_end_day",
            "summer_start_month", "summer_start_day", "summer_end_month", "summer_end_day", "pre_monsoon_days", "updated_at",
        ]
        read_only_fields = ["updated_at"]

    def validate(self, attrs):
        from datetime import date

        merged = {f: attrs.get(f, getattr(self.instance, f, None)) for f in self.Meta.fields if f.endswith(("month", "day"))}
        for prefix in ("monsoon_start", "monsoon_end", "summer_start", "summer_end"):
            try:
                date(2024, merged[f"{prefix}_month"], merged[f"{prefix}_day"])
            except (TypeError, ValueError):
                raise serializers.ValidationError({f"{prefix}_day": "Not a valid date."})
        if (merged["monsoon_end_month"], merged["monsoon_end_day"]) <= (merged["monsoon_start_month"], merged["monsoon_start_day"]):
            raise serializers.ValidationError({"monsoon_end_day": "Monsoon must end after it starts."})
        if (merged["summer_end_month"], merged["summer_end_day"]) <= (merged["summer_start_month"], merged["summer_start_day"]):
            raise serializers.ValidationError({"summer_end_day": "Summer must end after it starts."})
        if attrs.get("pre_monsoon_days") is not None and not 1 <= attrs["pre_monsoon_days"] <= 60:
            raise serializers.ValidationError({"pre_monsoon_days": "Choose between 1 and 60 days."})
        return attrs


class AlertRuleSerializer(serializers.ModelSerializer):
    label = serializers.CharField(source="get_alert_type_display", read_only=True)

    class Meta:
        model = AlertRule
        fields = ["id", "alert_type", "label", "enabled", "interval_days", "title", "message", "last_run_at"]
        read_only_fields = ["id", "alert_type", "label", "last_run_at"]
