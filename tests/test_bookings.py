from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import bookings, rules
from app.main import create_app

ME = {"name": "Mina", "phone": "312-555-0164"}


def calendar(client):
    return client.get("/api/calendar").json()


def free_times(client, service="checkup", hours_ahead=0):
    """What the page would offer, found from the calendar and the rules."""
    data, found = calendar(client), []
    busy = {(v["day"], v["dentist"], s) for v in data["visits"] for s in range(v["start"], v["start"] + v["length"])}
    mine = {(v["day"], s) for v in data["visits"] if v["mine"] for s in range(v["start"], v["start"] + v["length"])}
    days = data["days"][2:] if hours_ahead else data["days"]
    for day in days:
        for start in rules.SLOTS:
            for dentist, who in rules.DENTISTS.items():
                slots, when = rules.slots_of(service, start), date.fromisoformat(day)
                if (service in who.does and when.weekday() in who.weekdays
                        and all(rules.is_open(when, s) and (day, dentist, s) not in busy and (day, s) not in mine
                                for s in slots)):
                    found.append({"day": day, "start": start, "dentist": dentist})
    return found


def book(client, time, service="checkup", request_id=None, **changes):
    return client.post("/api/visits", json={
        "request_id": request_id or str(uuid4()), "service": service, **ME, **time, **changes})


def reason(answer):
    return answer.status_code, answer.json()["reason"]


def test_a_booked_visit_is_still_there_after_a_refresh(patient):
    time = free_times(patient)[0]
    answer = book(patient, time)
    assert answer.status_code == 201
    saved = [v for v in calendar(patient)["visits"] if v["mine"]]
    assert saved == [answer.json()]
    assert saved[0] | time == saved[0]
    assert saved[0]["code"].startswith("HP-")


def test_every_offered_time_can_be_booked(server):
    for service in rules.SERVICES:
        client = TestClient(server)
        for time in free_times(client, service)[::9][:4]:
            assert book(client, time, service).status_code == 201, (service, time)


def test_fifty_people_want_the_same_time(patient):
    time = free_times(patient)[0]
    with ThreadPoolExecutor(50) as people:
        answers = list(people.map(lambda _: book(patient, time), range(50)))
    assert Counter(a.status_code for a in answers) == {201: 1, 409: 49}
    assert {a.json()["reason"] for a in answers if a.status_code == 409} == {"taken"}
    assert sum(v["mine"] for v in calendar(patient)["visits"]) == 1


def test_overlapping_hours_are_refused(patient):
    time = next(t for t in free_times(patient, "cleaning"))
    assert book(patient, time, "cleaning").status_code == 201
    second_half = time | {"start": time["start"] + 1}
    assert reason(book(patient, second_half)) == (409, "taken")


def test_a_patient_cannot_be_with_two_dentists_at_once(patient):
    times = free_times(patient)
    one, other = next((a, b) for a in times for b in times
                      if (a["day"], a["start"]) == (b["day"], b["start"]) and a["dentist"] != b["dentist"])
    assert book(patient, one).status_code == 201
    assert reason(book(patient, other)) == (409, "taken")


def test_confirm_pressed_twice_books_once(patient):
    time, press = free_times(patient)[0], str(uuid4())
    with ThreadPoolExecutor(8) as fingers:
        answers = list(fingers.map(lambda _: book(patient, time, request_id=press), range(8)))
    assert {a.status_code for a in answers} == {201}
    assert len({a.json()["code"] for a in answers}) == 1


def test_a_time_that_passed_while_waiting_is_refused(patient, clock):
    time = free_times(patient)[0]
    clock.set(f"{time['day']} {9 + time['start'] // 2:02}:{time['start'] % 2 * 30:02}")
    assert reason(book(patient, time)) == (409, "not-possible")


@pytest.mark.parametrize("changes", [
    {"name": "   "}, {"name": "x" * 41}, {"phone": "12"}, {"phone": "no number"}, {"start": 16}, {"start": -1},
    {"service": "surgery"}, {"dentist": "me"}, {"day": "soon"}])
def test_wrong_details_are_refused(patient, changes):
    assert book(patient, free_times(patient)[0] | changes).status_code == 422


def test_five_visits_are_the_limit(patient):
    for _ in range(5):
        assert book(patient, free_times(patient)[0]).status_code == 201
    assert reason(book(patient, free_times(patient)[0])) == (409, "too-many")


def test_moving_keeps_the_code_and_frees_the_old_time(patient):
    old, new = (free_times(patient, hours_ahead=24)[i] for i in (0, 5))
    visit = book(patient, old).json()
    proof = {"code": visit["code"], "phone": visit["phone"]}
    moved = patient.post("/api/visits/move", json=proof | new)
    assert moved.status_code == 200
    assert moved.json() | new == moved.json()
    assert moved.json()["code"] == visit["code"]
    assert old in free_times(patient) and new not in free_times(patient)


def test_a_visit_can_move_onto_its_own_second_half(patient):
    times = free_times(patient, "cleaning", hours_ahead=24)
    time = next(t for t in times if t | {"start": t["start"] + 1} in times)
    visit = book(patient, time, "cleaning").json()
    later = {"code": visit["code"], "phone": visit["phone"]} | time | {"start": time["start"] + 1}
    assert patient.post("/api/visits/move", json=later).status_code == 200


def test_moving_to_a_taken_time_changes_nothing(patient):
    first, second = (free_times(patient, hours_ahead=24)[i] for i in (0, 5))
    visit = book(patient, first).json()
    book(patient, second)
    before = calendar(patient)["visits"]
    answer = patient.post("/api/visits/move", json={"code": visit["code"], "phone": visit["phone"]} | second)
    assert reason(answer) == (409, "taken")
    assert calendar(patient)["visits"] == before


def test_cancelling_frees_the_time(patient):
    time = free_times(patient, hours_ahead=24)[0]
    visit = book(patient, time).json()
    proof = {"code": visit["code"].lower(), "phone": "+1 (312) 555-0164"}
    assert patient.post("/api/visits/cancel", json=proof).status_code == 204
    assert time in free_times(patient)
    assert reason(patient.post("/api/visits/find", json=proof)) == (404, "no-match")


def test_less_than_24_hours_is_for_a_person(patient):
    late = {"code": "HP-1180", "phone": "312-555-0188"}
    found = patient.post("/api/visits/find", json=late)
    assert found.json()["name"] == "Owen Price"
    assert reason(patient.post("/api/visits/cancel", json=late)) == (409, "too-late")
    assert reason(patient.post("/api/visits/move", json=late | free_times(patient)[0])) == (409, "too-late")


def test_a_wrong_phone_number_shows_nothing(patient):
    answer = patient.post("/api/visits/find", json={"code": "HP-2741", "phone": "312-555-0000"})
    assert answer.status_code == 404
    assert "Sara" not in answer.text


def test_codes_cannot_be_guessed(patient):
    for number in range(10):
        patient.post("/api/visits/find", json={"code": f"HP-{number + 5000}", "phone": "312-555-0177"})
    assert reason(patient.post("/api/visits/find", json={"code": "HP-2741", "phone": "312-555-0177"})) == (429, "locked")


def test_the_calendar_gives_no_codes_or_numbers_of_others(patient):
    others = [v for v in calendar(patient)["visits"] if not v["mine"]]
    assert others
    assert not any("code" in v or "phone" in v for v in others)


def test_visitors_never_see_each_other(server):
    one, two = TestClient(server), TestClient(server)
    time = free_times(one)[0]
    assert time in free_times(two)
    visit = book(one, time).json()
    assert time in free_times(two)
    proof = {"code": visit["code"], "phone": visit["phone"]}
    assert two.post("/api/visits/find", json=proof).status_code == 404
    assert book(two, time).status_code == 201


def test_a_copy_ends_after_24_hours(patient, clock):
    time = free_times(patient)[0]
    book(patient, time)
    clock.set("2027-01-12 16:40")
    assert reason(book(patient, free_times(TestClient(patient.app))[0])) == (401, "expired")
    assert not any(v["mine"] for v in calendar(patient)["visits"])


def test_without_a_copy_nothing_can_be_booked(server):
    time = {"day": "2027-01-13", "start": 0, "dentist": "reyes"}
    assert reason(book(TestClient(server), time)) == (401, "expired")


@pytest.mark.parametrize("moment", [f"2027-01-{day} {hour}" for day in range(11, 18) for hour in ("08:00", "12:15", "20:00")])
def test_the_invented_calendar_works_on_any_day(patient, clock, moment):
    clock.set(moment)
    patient.cookies.clear()
    visits = calendar(patient)["visits"]
    slots = Counter((v["day"], v["dentist"], s) for v in visits for s in range(v["start"], v["start"] + v["length"]))
    assert max(slots.values()) == 1
    assert len(free_times(patient)) > 20
    assert patient.post("/api/visits/find", json={"code": "HP-2741", "phone": "3125550177"}).status_code == 200


def test_a_flood_of_visitors_is_stopped(server, clock, monkeypatch):
    monkeypatch.setattr(bookings, "MOST_VISITORS", 3)
    assert [TestClient(server).get("/api/calendar").status_code for _ in range(4)] == [200, 200, 200, 429]
    clock.set("2027-01-12 16:40")
    assert TestClient(server).get("/api/calendar").status_code == 200


def test_nobody_goes_around_the_front_door(database, clock):
    app = create_app(database, clock, door_key="secret-key")
    assert TestClient(app).get("/api/calendar").status_code == 403
    assert TestClient(app, headers={"x-door-key": "wrong"}).get("/").status_code == 403
    assert TestClient(app, headers={"x-door-key": "secret-key"}).get("/api/calendar").status_code == 200
