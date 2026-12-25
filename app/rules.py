"""The clinic's rules: opening hours, dentists, visits and free times.

A day is a grid of 16 half hours from 9:00, one for each tooth in the chart. Slot 0 is 9:00, slot 15 is 16:30.
Days and slots are in the clinic's own time. Everything that is saved is in UTC.
"""
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

ZONE = ZoneInfo("America/Chicago")
SLOTS = range(16)
SLOT_LENGTH = timedelta(minutes=30)
LUNCH = range(8, 10)
SATURDAY_OPEN = range(2, 10)
DAYS_AHEAD = 12
FREE_CHANGE = timedelta(hours=24)

MONDAY, FRIDAY, SATURDAY, SUNDAY = 0, 4, 5, 6


@dataclass(frozen=True)
class Service:
    name: str
    length: int  # in half hours


@dataclass(frozen=True)
class Dentist:
    name: str
    weekdays: range
    does: frozenset[str]


SERVICES = {
    "checkup": Service("Check-up", 1),
    "child": Service("Child check-up", 1),
    "cleaning": Service("Cleaning", 2),
    "filling": Service("Filling", 2),
    "whitening": Service("Whitening talk", 1),
}
DENTISTS = {
    "reyes": Dentist("Dr. Reyes", range(MONDAY, FRIDAY + 1), frozenset(SERVICES)),
    "okafor": Dentist("Dr. Okafor", range(MONDAY + 1, SATURDAY + 1), frozenset({"checkup", "child", "cleaning"})),
}


def is_open(day: date, slot: int) -> bool:
    if slot not in SLOTS or day.weekday() == SUNDAY:
        return False
    return slot in SATURDAY_OPEN if day.weekday() == SATURDAY else slot not in LUNCH


def moment(day: date, slot: int) -> datetime:
    """When a slot begins, in UTC."""
    local = datetime.combine(day, time(9 + slot // 2, slot % 2 * 30), ZONE)
    return local.astimezone(UTC)


def place(when: datetime) -> tuple[date, float]:
    """The clinic's day and slot at a moment. Between two half hours the slot has a fraction."""
    local = when.astimezone(ZONE)
    return local.date(), (local.hour * 60 + local.minute - 9 * 60) / 30


def slots_of(service: str, start: int) -> range:
    return range(start, start + SERVICES[service].length)


def open_days(now: datetime) -> list[date]:
    """The next days with opening hours. Today counts until its last half hour has begun."""
    day, days = now.astimezone(ZONE).date(), []
    while len(days) < DAYS_AHEAD:
        if any(is_open(day, slot) and moment(day, slot) > now for slot in SLOTS):
            days.append(day)
        day += timedelta(days=1)
    return days


def is_possible(now: datetime, day: date, start: int, service: str, dentist: str) -> bool:
    """Whether the clinic offers this visit at all. It doesn't look at other visits."""
    who = DENTISTS[dentist]
    return (
        service in who.does
        and day.weekday() in who.weekdays
        and day in open_days(now)
        and moment(day, start) > now
        and all(is_open(day, slot) for slot in slots_of(service, start))
    )


def can_change(now: datetime, starts_at: datetime) -> bool:
    return starts_at - now >= FREE_CHANGE
