from datetime import UTC, date, datetime, timedelta

import pytest

from app import rules

NOW = datetime(2027, 1, 11, 16, 39, tzinfo=rules.ZONE)
MONDAY, TUESDAY = date(2027, 1, 11), date(2027, 1, 12)
SATURDAY, SUNDAY = date(2027, 1, 16), date(2027, 1, 17)


@pytest.mark.parametrize(("why", "day", "start", "service", "dentist", "possible"), [
    ("a normal check-up", TUESDAY, 0, "checkup", "reyes", True),
    ("the last half hour", TUESDAY, 15, "checkup", "reyes", True),
    ("an hour at 16:30 runs past closing", TUESDAY, 15, "cleaning", "reyes", False),
    ("an hour at 12:30 runs into lunch", TUESDAY, 7, "cleaning", "reyes", False),
    ("lunch", TUESDAY, 8, "checkup", "reyes", False),
    ("today, but already over", MONDAY, 15, "checkup", "reyes", False),
    ("Dr. Okafor does no fillings", TUESDAY, 2, "filling", "okafor", False),
    ("Dr. Okafor is off on Monday", MONDAY + timedelta(7), 2, "checkup", "okafor", False),
    ("Dr. Reyes is off on Saturday", SATURDAY, 2, "checkup", "reyes", False),
    ("Saturday at 10:00", SATURDAY, 2, "checkup", "okafor", True),
    ("Saturday at 9:30", SATURDAY, 1, "checkup", "okafor", False),
    ("Saturday at 13:30 ends at closing", SATURDAY, 9, "checkup", "okafor", True),
    ("Saturday, an hour at 13:30", SATURDAY, 9, "cleaning", "okafor", False),
    ("Sunday", SUNDAY, 4, "checkup", "okafor", False),
    ("too far ahead", MONDAY + timedelta(21), 4, "checkup", "reyes", False),
])
def test_what_the_clinic_offers(why, day, start, service, dentist, possible):
    assert rules.is_possible(NOW, day, start, service, dentist) is possible, why


def test_a_finished_day_is_not_shown():
    assert rules.open_days(NOW)[0] == TUESDAY
    assert rules.open_days(NOW - timedelta(hours=2))[0] == MONDAY
    assert SUNDAY not in rules.open_days(NOW)
    assert len(rules.open_days(NOW)) == rules.DAYS_AHEAD


@pytest.mark.parametrize(("day", "utc_hour"), [
    (date(2027, 3, 12), 15), (date(2027, 3, 15), 14), (date(2027, 11, 5), 14), (date(2027, 11, 8), 15)])
def test_nine_stays_nine_when_the_clocks_change(day, utc_hour):
    nine = rules.moment(day, 0)
    assert nine == datetime(day.year, day.month, day.day, utc_hour, tzinfo=UTC)
    assert rules.place(nine) == (day, 0)


def test_the_last_free_change_is_24_hours_before():
    visit = rules.moment(TUESDAY, 4)
    assert rules.can_change(visit - timedelta(hours=24), visit)
    assert not rules.can_change(visit - timedelta(hours=24) + timedelta(minutes=1), visit)
