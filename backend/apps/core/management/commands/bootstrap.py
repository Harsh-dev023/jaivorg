import os

from django.core.management.base import BaseCommand

from apps.notifications.defaults import ensure_default_rules
from apps.notifications.models import SeasonConfig


class Command(BaseCommand):
    help = "Idempotent first-run setup: storage bucket, default alert rules and Kerala season dates."

    def add_arguments(self, parser):
        parser.add_argument("--skip-bucket", action="store_true")

    def handle(self, *args, **opts):
        ensure_default_rules()
        SeasonConfig.current()
        self.stdout.write("alert rules and season config ready")
        self.ensure_superadmin()
        if not opts["skip_bucket"]:
            from apps.core import storage

            try:
                storage.ensure_bucket()
                self.stdout.write("storage bucket ready")
            except Exception as exc:  # storage may be external / not reachable yet
                self.stderr.write(f"could not reach storage: {exc}")

    def ensure_superadmin(self):
        """Creates the first super admin from SUPERADMIN_PHONE / SUPERADMIN_PASSWORD (never overwrites)."""
        from apps.accounts.models import User

        phone = os.environ.get("SUPERADMIN_PHONE", "").strip()
        password = os.environ.get("SUPERADMIN_PASSWORD", "")
        if not phone or not password or User.objects.filter(phone=phone).exists():
            return
        User.objects.create_superuser(phone, password, name=os.environ.get("SUPERADMIN_NAME", "Super Admin"))
        self.stdout.write(f"super admin {phone} created")
