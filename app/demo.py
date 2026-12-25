"""The invented visits in a new visitor's calendar. All names are made up."""
from datetime import date, datetime, timedelta
from random import Random

from . import rules

PEOPLE = ["Daniel K.", "Ines M.", "Robert A.", "Joy T.", "Paul W.", "Hana S.", "Leo B.", "Grace N.", "Victor L.",
          "Amira D.", "Tomas R.", "Elena P.", "Noah F.", "Priya G.", "Samuel O.", "Ruth C.", "Karim H.", "Lucy V."]
BUSY_SOON, BUSY_LATER = 0.5, 0.3

# Two visits anyone may try to move or cancel. One can still be changed, the other is less than 24 hours away.
CHANGEABLE = {"code": "HP-2741", "name": "Sara Lind", "phone": "3125550177", "service": "checkup"}
TOO_LATE = {"code": "HP-1180", "name": "Owen Price", "phone": "3125550188", "service": "checkup"}


def invented_visits(now: datetime) -> list[dict]:
    """Looks the same for everyone on the same day."""
    days, visits, busy = rules.open_days(now), [], set()

    def add(day: date, dentist: str, start: int, details: dict) -> bool:
        times = {(day, dentist, slot) for slot in rules.slots_of(details["service"], start)}
        if times & busy or not rules.is_possible(now, day, start, details["service"], dentist):
            return False
        busy.update(times)
        visits.append({"day": day, "dentist": dentist, "start": start, **details})
        return True

    def first(details: dict, allowed) -> None:
        for day in days:
            for start in (3, 4, 5, 10, 11, 12, *rules.SLOTS):
                for dentist in rules.DENTISTS:
                    if allowed(rules.moment(day, start) - now) and add(day, dentist, start, details):
                        return

    first(TOO_LATE, lambda left: timedelta(hours=1) < left < timedelta(hours=23))
    first(CHANGEABLE, lambda left: left > timedelta(hours=36))

    for number, day in enumerate(days):
        for dentist, who in rules.DENTISTS.items():
            random = Random(f"{day}-{dentist}")
            for start in rules.SLOTS:
                if random.random() < (BUSY_SOON if number < 6 else BUSY_LATER):
                    add(day, dentist, start, {
                        "code": f"HP-{3000 + len(visits)}", "name": random.choice(PEOPLE), "phone": "",
                        "service": random.choice(sorted(who.does)),
                    })
    return visits
