"""Photo timeline stages. A stage opens only on its date, counted from the food forest's starting
date. The server is the authority; the app only mirrors these rules for display."""
from dataclasses import dataclass
from datetime import date

from dateutil.relativedelta import relativedelta


@dataclass(frozen=True)
class PhotoStage:
    key: str
    label: str
    offset: relativedelta | None  # None = open from the day the food forest is created


STAGES = [
    PhotoStage("land_before", "Land before Food Foresting", None),
    PhotoStage("after_leveling", "After Initial Plot Leveling", None),
    PhotoStage("during_planting", "During Planting", relativedelta()),
    PhotoStage("week_2", "After 2 weeks", relativedelta(weeks=2)),
    PhotoStage("month_1", "After 1 month", relativedelta(months=1)),
    PhotoStage("month_3", "After 3 months", relativedelta(months=3)),
    PhotoStage("month_6", "After 6 months", relativedelta(months=6)),
] + [
    PhotoStage(f"year_{n}", f"After {n} year" + ("s" if n > 1 else ""), relativedelta(years=n)) for n in range(1, 11)
]

STAGE_BY_KEY = {s.key: s for s in STAGES}
STAGE_CHOICES = [(s.key, s.label) for s in STAGES]
PHOTOS_PER_STAGE = 4


def unlock_date(stage_key: str, starting_date: date | None) -> date | None:
    """The first day photos may be added. None means already open (no date rule)."""
    stage = STAGE_BY_KEY[stage_key]
    if stage.offset is None:
        return None
    if starting_date is None:
        return date.max  # no starting date yet: dated stages stay closed
    return starting_date + stage.offset


def is_unlocked(stage_key: str, starting_date: date | None, today: date) -> bool:
    opens = unlock_date(stage_key, starting_date)
    return opens is None or today >= opens
