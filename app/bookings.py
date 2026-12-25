"""Everything that reads or changes the calendar."""
import secrets
from datetime import date, datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import demo, rules
from .tables import BusyTime, Visit, Visitor

COPY_LASTS = timedelta(hours=24)
MOST_VISITS = 5
MOST_VISITORS = 400  # new copies in 24 hours, so a flood of visitors can't fill the database
MOST_WRONG_CODES = 10


class Refused(Exception):
    """A rule says no. The reason is for the page, the message is for the patient."""

    def __init__(self, reason: str, message: str, status: int = 409):
        super().__init__(message)
        self.reason, self.message, self.status = reason, message, status


TAKEN = ("taken", "Someone just took this time.")


# ---- the visitor's private copy ---------------------------------------------

def new_visitor(db: Session, now: datetime) -> Visitor:
    db.execute(delete(Visitor).where(Visitor.created_at < now - COPY_LASTS))
    if db.scalar(select(func.count()).select_from(Visitor)) >= MOST_VISITORS:
        raise Refused("full", "Too many people are trying the demo today. Please come back tomorrow, or watch the video.", 429)
    visitor = Visitor(id=secrets.token_urlsafe(32), created_at=now)
    db.add(visitor)
    db.flush()
    visits = []
    for details in demo.invented_visits(now):
        day, start = details.pop("day"), details.pop("start")
        visits.append(Visit(visitor_id=visitor.id, starts_at=rules.moment(day, start), **details))
    db.add_all(visits)
    db.flush()
    _hold(db, *visits)
    db.commit()
    return visitor


def find_visitor(db: Session, visitor_id: str | None, now: datetime) -> Visitor | None:
    visitor = db.get(Visitor, visitor_id) if visitor_id else None
    return visitor if visitor and visitor.created_at > now - COPY_LASTS else None


def visits_of(db: Session, visitor: Visitor) -> list[Visit]:
    chosen = select(Visit).where(Visit.visitor_id == visitor.id, Visit.cancelled.is_(False))
    return list(db.scalars(chosen.order_by(Visit.id)))


def free_times(db: Session, visitor: Visitor, now: datetime, service: str, ignore: Visit | None = None) -> list[dict]:
    """Every time that can be booked now. `ignore` is a visit that is being moved, so its own time counts as free."""
    rows = select(BusyTime.who, BusyTime.starts_at).where(BusyTime.visitor_id == visitor.id)
    if ignore:
        rows = rows.where(BusyTime.visit_id != ignore.id)
    busy = {tuple(row) for row in db.execute(rows)}
    return [
        {"day": day.isoformat(), "start": start, "dentist": dentist}
        for day in rules.open_days(now) for start in rules.SLOTS for dentist in rules.DENTISTS
        if rules.is_possible(now, day, start, service, dentist)
        and not any((who, rules.moment(day, slot)) in busy
                    for slot in rules.slots_of(service, start) for who in (dentist, "patient"))
    ]


# ---- booking, moving and cancelling -----------------------------------------

def book(db: Session, visitor: Visitor, now: datetime, *, request_id: str, day: date, start: int, service: str,
         dentist: str, name: str, phone: str) -> Visit:
    if earlier := _by_request(db, visitor, request_id):
        return earlier
    _check_possible(now, day, start, service, dentist)
    own = select(func.count()).where(Visit.visitor_id == visitor.id, Visit.mine, Visit.cancelled.is_(False))
    if db.scalar(own) >= MOST_VISITS:
        raise Refused("too-many", f"You can have {MOST_VISITS} visits at the same time.")
    visitor_id = visitor.id
    visit = Visit(visitor_id=visitor_id, code=_new_code(db, visitor), request_id=request_id, dentist=dentist,
                  service=service, starts_at=rules.moment(day, start), name=name, phone=phone, mine=True)
    try:
        db.add(visit)
        db.flush()
        _hold(db, visit)
        db.commit()
    except IntegrityError:
        db.rollback()
        # Confirm pressed twice: the first press has already saved this visit.
        if earlier := _by_request(db, db.get_one(Visitor, visitor_id), request_id):
            return earlier
        raise Refused(*TAKEN) from None
    return visit


def find(db: Session, visitor: Visitor, code: str, phone: str) -> Visit:
    if visitor.wrong_codes >= MOST_WRONG_CODES:
        raise Refused("locked", "Too many tries. Please ask the front desk.", 429)
    visit = db.scalar(select(Visit).where(
        Visit.visitor_id == visitor.id, Visit.code == code, Visit.phone != "", Visit.cancelled.is_(False)))
    if not visit or not secrets.compare_digest(visit.phone[-10:], phone[-10:]):
        visitor.wrong_codes += 1
        db.commit()
        raise Refused("no-match", "This code and phone number don't match. Please check them.", 404)
    return visit


def move(db: Session, now: datetime, visit: Visit, *, day: date, start: int, dentist: str) -> Visit:
    _check_change(now, visit)
    _check_possible(now, day, start, visit.service, dentist)
    try:
        db.execute(delete(BusyTime).where(BusyTime.visit_id == visit.id))
        visit.starts_at, visit.dentist = rules.moment(day, start), dentist
        db.flush()
        _hold(db, visit)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise Refused(*TAKEN) from None
    return visit


def cancel(db: Session, now: datetime, visit: Visit) -> None:
    _check_change(now, visit)
    db.execute(delete(BusyTime).where(BusyTime.visit_id == visit.id))
    visit.cancelled = True
    db.commit()


# ---- small helpers ----------------------------------------------------------

def _hold(db: Session, *visits: Visit) -> None:
    """Marks the half hours as busy. The database refuses if one of them already is."""
    db.add_all(
        BusyTime(visitor_id=visit.visitor_id, who=who, starts_at=visit.starts_at + slot * rules.SLOT_LENGTH,
                 visit_id=visit.id)
        for visit in visits
        for who in ((visit.dentist, "patient") if visit.mine else (visit.dentist,))
        for slot in range(rules.SERVICES[visit.service].length))
    db.flush()


def _by_request(db: Session, visitor: Visitor, request_id: str) -> Visit | None:
    return db.scalar(select(Visit).where(Visit.visitor_id == visitor.id, Visit.request_id == request_id))


def _new_code(db: Session, visitor: Visitor) -> str:
    used = set(db.scalars(select(Visit.code).where(Visit.visitor_id == visitor.id)))
    while (code := f"HP-{secrets.randbelow(9000) + 1000}") in used:
        pass
    return code


def _check_possible(now: datetime, day: date, start: int, service: str, dentist: str) -> None:
    if not rules.is_possible(now, day, start, service, dentist):
        raise Refused("not-possible", "This time is not possible for this visit.")


def _check_change(now: datetime, visit: Visit) -> None:
    if not rules.can_change(now, visit.starts_at):
        raise Refused("too-late", "The visit is less than 24 hours away, so a person decides.")
