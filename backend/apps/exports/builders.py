"""Builds the PDF and Excel files. Kept free of storage and Celery so tests can call them directly."""
import io
from datetime import datetime

from django.utils import timezone

from apps.forests.choices import Addon, BoundaryProtection, Tier

COLUMNS = [
    ("Food Forest ID", lambda f: f.code),
    ("Name", lambda f: f.name),
    ("Owner", lambda f: f.owner.name),
    ("Phone", lambda f: f.owner.phone),
    ("Plot Address", lambda f: f.plot_address),
    ("Location", lambda f: f.location),
    ("Latitude", lambda f: f.latitude),
    ("Longitude", lambda f: f.longitude),
    ("Plot Area (cents)", lambda f: f.plot_area_cents),
    ("Starting Date", lambda f: f.starting_date),
    ("Land Type", lambda f: f.get_land_type_display()),
    ("Slope", lambda f: f.get_slope_details_display()),
    ("Stage", lambda f: f.get_present_stage_display()),
    ("Water Source", lambda f: f.get_water_source_display()),
    ("Irrigation Method", lambda f: f.get_irrigation_method_display()),
    ("Daily Water Usage (L)", lambda f: f.daily_water_usage_litres),
    ("Soil Type", lambda f: f.get_soil_type_display()),
    ("Wind Condition", lambda f: f.get_wind_condition_display()),
    ("Boundary Protection", lambda f: ", ".join(BoundaryProtection(b.value).label for b in f.boundaries.all())),
    ("Compost Vendor", lambda f: f.get_compost_vendor_display()),
    ("Total Expenditure (₹)", lambda f: f.total_expenditure),
    ("Expenditure per Pit (₹)", lambda f: f.expenditure_per_pit()),
    ("Food Forest Type", lambda f: f.get_food_forest_type_display()),
    ("Add-ons", lambda f: ", ".join(Addon(a.value).label for a in f.addons.all())),
    ("Min Temp (°C)", lambda f: f.min_temperature_c),
    ("Max Temp (°C)", lambda f: f.max_temperature_c),
    ("Humidity (%)", lambda f: f.humidity_percent),
    ("Max Wind Speed (km/h)", lambda f: f.max_wind_speed_kmph),
    ("Annual Rainfall (cm)", lambda f: f.annual_rainfall_cm),
    ("Elevation (ft)", lambda f: f.elevation_feet),
    ("Water Filter", lambda f: "Yes" if f.uses_water_filter else "No"),
    ("Water Logging Area", lambda f: "Yes" if f.water_logging_area else "No"),
    ("Fire Prone Area", lambda f: "Yes" if f.fire_prone_area else "No"),
    ("No. of Trees", lambda f: sum(p.count for p in f.plants.all())),
    ("No. of Species", lambda f: len({p.plant.lower() for p in f.plants.all()})),
]


def _cell(value):
    if value is None:
        return ""
    return value


def _text(value):
    if value is None or value == "":
        return "—"
    if isinstance(value, datetime):
        return f"{value:%d %b %Y}"
    if hasattr(value, "strftime"):
        return f"{value:%d %b %Y}"
    return str(value)


def build_xlsx(forests):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = "Food Forests"
    header_fill = PatternFill("solid", fgColor="3F6B26")
    ws.append([c[0] for c in COLUMNS])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(wrap_text=True, vertical="center")
    plants_ws = wb.create_sheet("Plants")
    plants_ws.append(["Food Forest ID", "Food Forest", "Tier", "Plant", "Breed", "Count", "Existing plant"])
    for cell in plants_ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
    count = 0
    for f in forests:
        ws.append([_cell(fn(f)) for _, fn in COLUMNS])
        for p in f.plants.all():
            plants_ws.append([f.code, f.name, Tier(p.tier).label, p.plant, p.breed, p.count, "Yes" if p.is_existing else "No"])
        count += 1
    for i, (title, _) in enumerate(COLUMNS, start=1):
        ws.column_dimensions[get_column_letter(i)].width = max(12, min(40, len(title) + 4))
    ws.freeze_panes = "B2"
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue(), count


def build_pdf(forests):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    green = colors.HexColor("#3F6B26")
    styles = getSampleStyleSheet()
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=A4, leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm, title="Jaivorg food forests")
    story = [
        Paragraph("Jaivorg — Food Forests", styles["Title"]),
        Paragraph(f"Exported {timezone.localtime():%d %b %Y %H:%M}", styles["Normal"]),
        Spacer(1, 6 * mm),
    ]
    count = 0
    small = styles["BodyText"].clone("small", fontSize=8, leading=10)
    for f in forests:
        rows = [[Paragraph(f"<b>{title}</b>", small), Paragraph(_text(fn(f)), small)] for title, fn in COLUMNS[2:]]
        detail = Table(rows, colWidths=[55 * mm, 125 * mm])
        detail.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#CCCCCC")),
            ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F5EC")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        block = [Paragraph(f"{f.code} · {f.name}", styles["Heading2"]), detail, Spacer(1, 3 * mm)]
        plant_rows = [["Tier", "Plant", "Breed", "Count"]] + [
            [Tier(p.tier).label + (" (existing)" if p.is_existing else ""), p.plant, p.breed or "—", p.count] for p in f.plants.all()
        ]
        if len(plant_rows) > 1:
            pt = Table(plant_rows, colWidths=[50 * mm, 50 * mm, 55 * mm, 25 * mm], repeatRows=1)
            pt.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), green),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#CCCCCC")),
            ]))
            block.append(pt)
        story.append(KeepTogether(block[:2]))
        story.extend(block[2:])
        story.append(Spacer(1, 8 * mm))
        count += 1
    if count == 0:
        story.append(Paragraph("No food forests matched.", styles["Normal"]))
    doc.build(story)
    return out.getvalue(), count
