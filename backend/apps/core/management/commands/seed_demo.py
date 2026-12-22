"""Demo data for local development and staging. Never run against production."""
import io
import random
from datetime import timedelta
from decimal import Decimal

from dateutil.relativedelta import relativedelta
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw

from apps.accounts.models import RegistrationToken, Role, User
from apps.community.models import CommunityPost, CommunityReply, PostStatus
from apps.content.models import FAQ, KnowledgeItem, WeeklyHighlight
from apps.forests.models import FoodForest, ForestAddon, ForestBoundary, JeevamruthamLog, Photo, Plant, SoilTest, WaterUsageLog
from apps.forests.stages import STAGES, is_unlocked
from apps.notifications.defaults import ensure_default_rules

PASSWORD = "Jaivorg@2026"

FARMERS = [
    ("Cho Cho", "9876543210", "chocho@example.com"),
    ("Lakshmi Menon", "9847011111", "lakshmi@example.com"),
    ("Rajan K", "9847022222", None),
    ("Fathima Beevi", "9847033333", None),
    ("Suresh Nair", "9847044444", "suresh@example.com"),
]

# (place, lat, lng) around Palakkad district
PLACES = [
    ("Palakkad", 10.7867, 76.6548), ("Kollengode", 10.6140, 76.6920), ("Chittur", 10.6990, 76.7470),
    ("Alathur", 10.6480, 76.5380), ("Ottapalam", 10.7700, 76.3770), ("Mannarkkad", 10.9930, 76.4600),
    ("Nemmara", 10.5930, 76.6000), ("Malampuzha", 10.8300, 76.6840), ("Kongad", 10.8640, 76.5420),
    ("Shoranur", 10.7600, 76.2710),
]

BIG = [("Mango", "Malgova"), ("Jack", "Then Varika"), ("Mango", "Neelam"), ("Jack", "Muttan Varikka"), ("Tamarind", "Local")]
MEDIUM = [("Sapota", "Normal"), ("Rambutan", "Seedless"), ("Guava", "Lucknow 49"), ("Mangosteen", "Local")]
SMALL = [("Curry leaf", "Local"), ("Lemon", "Kagzi"), ("Drumstick", "PKM-1"), ("Pepper", "Panniyur")]
NURSE = [("Banana", "Poovan"), ("Banana", "Nendran"), ("Papaya", "Red Lady"), ("Papaya", "Red")]

FAQS = [
    ("What is a food forest?", "A food forest is a multi-tier planting of trees, shrubs and climbers that works like a natural forest and gives food all year."),
    ("How often should I give Jeevamrutham?", "Every 15 days in the first year, then once a month. Watch our video: https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ("Why are nurse plants only banana and papaya?", "They grow fast, give early shade and income, and are removed as the main trees grow."),
    ("How do I get a registration token?", "Contact your Jaivorg field officer. Each token registers one food forest."),
    ("When will photo stages open?", "Each stage opens on its date, counted from your food forest's starting date."),
]

KNOWLEDGE = [
    ("Introduction to food forests", "presentation", "pdf", "https://www.jaivorg.com/"),
    ("Jaivorg YouTube channel", "classes_tutorials", "video", "https://www.youtube.com/@jaivorg"),
    ("Five-year study: Palakkad food forests", "study_reports", "pdf", "https://www.jaivorg.com/"),
    ("Annual seminar (recording)", "seminar", "video", "https://www.youtube.com/@jaivorg"),
    ("Choosing trees for each tier", "articles", "article", "https://www.jaivorg.com/"),
    ("Jackfruit recipes", "food_preparation_videos", "video", "https://www.youtube.com/@jaivorg"),
    ("Using the soil testing kit", "soil_testing_kit", "video", "https://www.youtube.com/@jaivorg"),
    ("Setting up drip irrigation", "drip_irrigation", "video", "https://www.youtube.com/@jaivorg"),
]


def placeholder_jpeg(label, seed):
    rnd = random.Random(seed)
    img = Image.new("RGB", (960, 720), (60 + rnd.randint(0, 40), 110 + rnd.randint(0, 50), 45 + rnd.randint(0, 30)))
    draw = ImageDraw.Draw(img)
    for _ in range(40):
        x, y, r = rnd.randint(0, 960), rnd.randint(0, 720), rnd.randint(20, 90)
        g = 90 + rnd.randint(0, 100)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(30, g, 30))
    draw.rectangle((0, 640, 960, 720), fill=(255, 255, 255))
    draw.text((24, 668), label, fill=(40, 70, 30))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=70)
    return out.getvalue()


class Command(BaseCommand):
    help = "Loads demo users, ~10 food forests around Palakkad, photos, soil tests, FAQ, knowledge items and tokens."

    def add_arguments(self, parser):
        parser.add_argument("--no-photos", action="store_true", help="Skip uploading placeholder photos to storage")
        parser.add_argument("--reset", action="store_true", help="Delete existing demo forests first")

    def handle(self, *args, **opts):
        rnd = random.Random(42)
        upload = not opts["no_photos"]
        if upload:
            from apps.core import storage

            try:
                storage.ensure_bucket()
            except Exception as exc:
                self.stderr.write(f"storage not reachable, skipping photos: {exc}")
                upload = False

        with transaction.atomic():
            ensure_default_rules()
            admin = self._user("Jaivorg Admin", "9000000001", "admin@jaivorg.com", Role.ADMIN)
            self._user("Jaivorg Super Admin", "9000000002", "superadmin@jaivorg.com", Role.SUPER_ADMIN, superuser=True)
            expert = self._user("Dr. Anand", "9000000003", "anand@jaivorg.com", Role.ADMIN)
            farmers = [self._user(n, p, e, Role.USER) for n, p, e in FARMERS]
            if opts["reset"]:
                FoodForest.objects.filter(owner__in=farmers).delete()

            today = timezone.localdate()
            forests = []
            for i, (place, lat, lng) in enumerate(PLACES):
                owner = farmers[i % len(farmers)]
                if FoodForest.objects.filter(owner=owner, location=place).exists():
                    forests.append(FoodForest.objects.get(owner=owner, location=place))
                    continue
                start = today - relativedelta(months=rnd.choice([2, 5, 8, 14, 26, 40, 66, 80]))
                token = RegistrationToken.objects.create(issued_by=admin, note="demo", used_by=owner, used_at=timezone.now())
                forest = FoodForest.objects.create(
                    owner=owner,
                    name=f"{owner.name}'s Food Forest" if i < len(farmers) else f"{owner.name}'s {place} Food Forest",
                    status="submitted", submitted_at=timezone.now(), registration_token=token, draft_step=7,
                    plot_address=f"{owner.name}'s Farm, near {place} bus stand, {place}, Kerala",
                    location=place,
                    latitude=Decimal(str(round(lat + rnd.uniform(-0.02, 0.02), 6))),
                    longitude=Decimal(str(round(lng + rnd.uniform(-0.02, 0.02), 6))),
                    plot_area_cents=Decimal(rnd.choice([8, 12, 20, 25, 40, 60])),
                    starting_date=start,
                    land_type=rnd.choice(["flat", "multitier", "sloped"]),
                    slope_details=rnd.choice(["flat", "slightly_sloped", "medium_sloped", "high_sloped"]),
                    present_stage="running" if start < today - relativedelta(months=12) else rnd.choice(["composted", "land_preparation", "planted"]),
                    water_source=rnd.choice(["well", "pond", "borewell", "river"]),
                    irrigation_method=rnd.choice(["drip", "tap"]),
                    daily_water_usage_litres=Decimal(rnd.choice([400, 600, 800, 1000, 1500])),
                    soil_type=rnd.choice(["laterite", "red", "hill", "mixed_alluvium", "black_cotton"]),
                    wind_condition=rnd.choice(["low", "medium", "high"]),
                    compost_vendor=rnd.choice(["self", "jaivorg"]),
                    total_expenditure=Decimal(rnd.choice([40000, 75000, 100000, 150000, 220000])),
                    food_forest_type=rnd.choice(["stand_alone", "surrounding_house"]),
                    min_temperature_c=Decimal("21.0"), max_temperature_c=Decimal(rnd.choice(["36.0", "38.5", "40.0"])),
                    humidity_percent=Decimal(rnd.choice(["65", "72", "80"])), max_wind_speed_kmph=Decimal("35"),
                    annual_rainfall_cm=Decimal(rnd.choice(["180", "220", "260"])), elevation_feet=Decimal(rnd.choice(["250", "300", "480"])),
                    uses_water_filter=rnd.random() < 0.5, water_logging_area=rnd.random() < 0.3, fire_prone_area=rnd.random() < 0.4,
                )
                for b in rnd.sample(["electric_fence", "metal_fence", "stone_wall", "bio_fence_gliricidia", "bio_fence_hibiscus"], 2):
                    ForestBoundary.objects.create(food_forest=forest, value=b)
                for a in rnd.sample(["apiculture", "fish_farming", "bio_fence", "live_shading_repetition"], rnd.randint(0, 2)):
                    ForestAddon.objects.create(food_forest=forest, value=a)
                pos = 0
                for tier, pool, n in (("big", BIG, 2), ("medium", MEDIUM, 2), ("small", SMALL, 2), ("nurse", NURSE, 2)):
                    for plant, breed in rnd.sample(pool, n):
                        Plant.objects.create(food_forest=forest, tier=tier, plant=plant, breed=breed, count=rnd.randint(2, 12), position=pos)
                        pos += 1
                Plant.objects.create(food_forest=forest, tier="big", plant="Coconut", breed="West Coast Tall", count=rnd.randint(1, 6), is_existing=True, position=pos)
                for m in range(0, 12):
                    day = today - relativedelta(months=m)
                    if day >= start:
                        WaterUsageLog.objects.update_or_create(
                            food_forest=forest, recorded_on=day,
                            defaults={"litres": forest.daily_water_usage_litres + Decimal(rnd.randint(-150, 150))},
                        )
                for k in range(3):
                    SoilTest.objects.create(
                        food_forest=forest, tested_on=today - timedelta(days=30 + 90 * k), ph=Decimal(str(round(rnd.uniform(5.4, 7.2), 1))),
                        moisture=Decimal(rnd.randint(18, 40)), npk=rnd.choice(["10-26-26", "19-19-19", "12-32-16"]),
                        phosphate=Decimal(rnd.randint(8, 30)), organic_carbon=Decimal(str(round(rnd.uniform(0.4, 1.6), 2))), created_by=owner,
                    )
                JeevamruthamLog.objects.create(food_forest=forest, given_on=today - timedelta(days=rnd.randint(2, 30)), recorded_by=owner)
                forests.append(forest)

            if upload:
                self._photos(forests, today)

            for code_note in range(6):
                RegistrationToken.objects.get_or_create(note=f"demo unused {code_note + 1}", defaults={"issued_by": admin})

            for i, (q, a) in enumerate(FAQS):
                FAQ.objects.get_or_create(question=q, defaults={"answer": a, "order": i})
            for i, (title, cat, kind, url) in enumerate(KNOWLEDGE):
                KnowledgeItem.objects.get_or_create(title=title, defaults={"category": cat, "item_type": kind, "url": url, "order": i})

            week = today - timedelta(days=today.weekday())
            if not WeeklyHighlight.objects.filter(week_start=week).exists():
                for photo in Photo.objects.filter(stage__in=["month_6", "year_1", "during_planting"]).order_by("?")[:3]:
                    WeeklyHighlight.objects.create(week_start=week, food_forest=photo.food_forest, photo=photo, caption=f"{photo.food_forest.name} is thriving", created_by=admin)

            if not CommunityPost.objects.exists() and forests:
                f0 = forests[0]
                mango = f0.plants.filter(tier="big").first()
                post = CommunityPost.objects.create(
                    author=f0.owner, food_forest=f0, plant=mango, plant_label=f"{mango.plant} — {mango.breed}",
                    description="Yellow spots appearing on leaves since last week, spreading to nearby branches.",
                    symptom_tags=["yellow_leaves", "spots"], status=PostStatus.ANSWERED,
                )
                CommunityReply.objects.create(post=post, author=expert, is_expert=True, body="Looks like early fungal leaf spot. Try a neem-oil spray and reduce overhead watering.")
                CommunityReply.objects.create(post=post, author=f0.owner, body="Thank you, will try this and update.")
                f1 = forests[1]
                banana = f1.plants.filter(tier="nurse").first()
                CommunityPost.objects.create(author=f1.owner, food_forest=f1, plant=banana, plant_label=f"{banana.plant} — {banana.breed}", description="Pest damage on the stem, small holes.", symptom_tags=["pest_damage"])

        self.stdout.write(self.style.SUCCESS(f"Demo data ready. All demo accounts use the password {PASSWORD!r}."))
        self.stdout.write("  admin        9000000001\n  super admin  9000000002\n  farmer       9876543210 (Cho Cho)")
        unused = RegistrationToken.objects.filter(used_at__isnull=True).values_list("code", flat=True)[:6]
        self.stdout.write("  unused registration tokens: " + ", ".join(unused))

    def _user(self, name, phone, email, role, superuser=False):
        user = User.objects.filter(phone=phone).first()
        if user:
            return user
        user = User.objects.create_user(phone=phone, password=PASSWORD, name=name, email=email, role=role, address="Palakkad, Kerala",
                                        is_staff=role != Role.USER, is_superuser=superuser, tags=["food forest"])
        return user

    def _photos(self, forests, today):
        from apps.core import storage
        from apps.forests.tasks import make_thumbnail

        for forest in forests:
            if forest.photos.exists():
                continue
            for stage in STAGES:
                if not is_unlocked(stage.key, forest.starting_date, today):
                    break
                for slot in (1, 2):
                    key = f"uploads/{forest.owner_id}/forest_photo/seed-{forest.pk}-{stage.key}-{slot}.jpg"
                    storage.put_bytes(key, placeholder_jpeg(f"{forest.name} · {stage.label}", hash(key)), "image/jpeg")
                    photo = Photo.objects.create(food_forest=forest, stage=stage.key, slot=slot, image_key=key, uploaded_by=forest.owner)
                    try:
                        make_thumbnail.run(photo.pk)
                    except Exception as exc:
                        self.stderr.write(f"thumbnail failed: {exc}")
            sketch_key = f"uploads/{forest.owner_id}/field_sketch/seed-{forest.pk}.jpg"
            storage.put_bytes(sketch_key, placeholder_jpeg(f"Field map · {forest.name}", forest.pk), "image/jpeg")
            FoodForest.objects.filter(pk=forest.pk).update(field_sketch=sketch_key)
