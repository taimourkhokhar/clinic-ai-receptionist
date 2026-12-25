"""The web server: a few addresses under /api, and the page itself."""
import logging
import mimetypes
import os
import re
import secrets
from collections.abc import Callable
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Annotated, Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import AfterValidator, BaseModel, Field, StringConstraints
from sqlalchemy.orm import Session

from . import bookings, chat, rules
from .bookings import Refused
from .gemini import Gemini
from .region import address_is_fine, country_is_fine
from .tables import Visit, Visitor, connect

ROOT = Path(__file__).parent.parent
COOKIE = "visitor"
mimetypes.add_type("image/webp", ".webp")  # not every system knows it
MODELS = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.6-flash"  # the next one helps when one is busy


def _digits(value: str) -> str:
    digits = re.sub(r"\D", "", value)
    if not 7 <= len(digits) <= 15:
        raise ValueError("A phone number has 7 to 15 digits.")
    return digits


Phone = Annotated[str, Field(max_length=30), AfterValidator(_digits)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, max_length=12)]
Slot = Annotated[int, Field(ge=0, le=15)]
ServiceId = Literal["checkup", "child", "cleaning", "filling", "whitening"]
DentistId = Literal["reyes", "okafor"]


class NewVisit(BaseModel):
    request_id: Annotated[str, Field(min_length=8, max_length=64)]
    day: date
    start: Slot
    service: ServiceId
    dentist: DentistId
    name: Name
    phone: Phone


class Proof(BaseModel):
    """What a patient needs to see or change a visit."""

    code: Code
    phone: Phone


class NewTime(Proof):
    day: date
    start: Slot
    dentist: DentistId


class Question(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    moving: int | None = None  # the visit that the patient is moving right now


def show(visit: Visit, private: bool = False) -> dict:
    """A visit for the page. The code and phone number go only to the person they belong to."""
    day, start = rules.place(visit.starts_at)
    seen = {"id": visit.id, "day": day.isoformat(), "start": int(start), "dentist": visit.dentist,
            "service": visit.service, "length": rules.SERVICES[visit.service].length, "name": visit.name,
            "mine": visit.mine}
    return seen | {"code": visit.code, "phone": visit.phone} if visit.mine or private else seen


def create_app(database_url: str, now: Callable[[], datetime] = lambda: datetime.now(UTC),
               ai: chat.Ai | None = None, country_header: str | None = None, check_address: bool = False,
               paid_plan: bool = False, door_key: str | None = None) -> FastAPI:
    app = FastAPI(title="Half Past Dental")
    engine = connect(database_url)

    def database():
        with Session(engine, expire_on_commit=False) as db:
            yield db

    Database = Annotated[Session, Depends(database)]

    def known_visitor(request: Request, db: Database) -> Visitor:
        visitor = bookings.find_visitor(db, request.cookies.get(COOKIE), now())
        if not visitor:
            raise Refused("expired", "Your copy of the demo has ended. Please load the page again.", 401)
        return visitor

    Known = Annotated[Visitor, Depends(known_visitor)]

    def ai_for(request: Request) -> chat.Ai | None:
        """On a laptop nobody else can visit, so nothing is checked there."""
        if country_header:
            fine = country_is_fine(request.headers.get(country_header, ""))
        else:
            fine = not check_address or address_is_fine(request.client and request.client.host)
        return ai if paid_plan or fine else None

    @app.exception_handler(Refused)
    def refused(_: Request, error: Refused) -> JSONResponse:
        return JSONResponse({"reason": error.reason, "message": error.message}, error.status)

    @app.middleware("http")
    async def fresh(request: Request, call_next):
        """Bookings are never cached, and the browser asks whether a file has changed."""
        # Online only our own front door (CloudFront) knows this key. It writes the visitor's country, so nobody may go around it.
        if door_key and not secrets.compare_digest(request.headers.get("x-door-key", ""), door_key):
            return JSONResponse({"reason": "door", "message": "Please use the public address."}, 403)
        response = await call_next(request)
        path = request.url.path
        response.headers["Cache-Control"] = "no-store" if path.startswith("/api/") else \
            "public, max-age=604800" if path.endswith(".webp") else "no-cache"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.get("/api/calendar")
    def calendar(request: Request, response: Response, db: Database) -> dict:
        moment = now()
        visitor = bookings.find_visitor(db, request.cookies.get(COOKIE), moment)
        if not visitor:
            visitor = bookings.new_visitor(db, moment)
            response.set_cookie(COOKIE, visitor.id, max_age=int(bookings.COPY_LASTS.total_seconds()),
                                httponly=True, samesite="lax", secure=request.url.scheme == "https")
        day, slot = rules.place(moment)
        return {"now": {"day": day.isoformat(), "slot": slot},
                "days": [day.isoformat() for day in rules.open_days(moment)],
                "ai": ai_for(request) is not None,
                "visits": [show(visit) for visit in bookings.visits_of(db, visitor)]}

    @app.post("/api/visits", status_code=201)
    def book(details: NewVisit, visitor: Known, db: Database) -> dict:
        return show(bookings.book(db, visitor, now(), **details.model_dump()))

    @app.post("/api/visits/find")
    def find(proof: Proof, visitor: Known, db: Database) -> dict:
        return show(bookings.find(db, visitor, proof.code, proof.phone), private=True)

    @app.post("/api/visits/move")
    def move(to: NewTime, visitor: Known, db: Database) -> dict:
        visit = bookings.find(db, visitor, to.code, to.phone)
        return show(bookings.move(db, now(), visit, day=to.day, start=to.start, dentist=to.dentist), private=True)

    @app.post("/api/visits/cancel", status_code=204)
    def cancel(proof: Proof, visitor: Known, db: Database) -> None:
        bookings.cancel(db, now(), bookings.find(db, visitor, proof.code, proof.phone))

    @app.post("/api/chat")
    def ask(question: Question, request: Request, visitor: Known, db: Database) -> dict:
        return {"messages": chat.reply(db, visitor, now(), ai_for(request), question.text, question.moving)}

    app.mount("/", StaticFiles(directory=ROOT / "web", html=True, check_dir=False), name="page")
    return app


def _default_database() -> str:
    if os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
        raise RuntimeError("DATABASE_URL is missing")
    folder = ROOT / "data"
    folder.mkdir(exist_ok=True)
    return f"sqlite:///{(folder / 'clinic.db').as_posix()}"


def _default_ai() -> Gemini | None:
    """Without a key the page uses prepared answers."""
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    models = os.environ.get("GEMINI_MODELS") or MODELS
    return Gemini(key, [name.strip() for name in models.split(",")]) if key else None


logging.basicConfig(level=logging.WARNING)
load_dotenv(ROOT / ".env")
app = create_app(os.environ.get("DATABASE_URL") or _default_database(), ai=_default_ai(),
                 country_header=os.environ.get("COUNTRY_HEADER"), check_address=os.environ.get("CHECK_ADDRESS") == "yes",
                 paid_plan=os.environ.get("GEMINI_PAID_PLAN") == "yes",
                 door_key=os.environ.get("DOOR_KEY"))
