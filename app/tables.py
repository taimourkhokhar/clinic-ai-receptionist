"""The database. SQLite on a laptop, Postgres online: DATABASE_URL decides."""
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.pool import NullPool
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import TypeDecorator


class UtcTime(TypeDecorator):
    """Saves UTC and gives UTC back, because SQLite forgets time zones."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return value and value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value, dialect):
        return value and value.replace(tzinfo=UTC)


class Base(DeclarativeBase):
    type_annotation_map = {datetime: UtcTime}


class Visitor(Base):
    """Someone who tries the demo. Each visitor has a private copy of the clinic's calendar."""

    __tablename__ = "visitors"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(index=True)
    wrong_codes: Mapped[int] = mapped_column(default=0)


class Visit(Base):
    __tablename__ = "visits"
    __table_args__ = (UniqueConstraint("visitor_id", "code"), UniqueConstraint("visitor_id", "request_id"))
    id: Mapped[int] = mapped_column(primary_key=True)
    visitor_id: Mapped[str] = mapped_column(ForeignKey("visitors.id", ondelete="CASCADE"))
    code: Mapped[str] = mapped_column(String(12))
    request_id: Mapped[str | None] = mapped_column(String(64))
    dentist: Mapped[str] = mapped_column(String(20))
    service: Mapped[str] = mapped_column(String(20))
    starts_at: Mapped[datetime]
    name: Mapped[str] = mapped_column(String(40))
    phone: Mapped[str] = mapped_column(String(15))
    mine: Mapped[bool] = mapped_column(default=False)
    cancelled: Mapped[bool] = mapped_column(default=False)


class ChatLine(Base):
    """One line of a chat, without private details. It is deleted together with the visitor's copy."""

    __tablename__ = "chat_lines"
    id: Mapped[int] = mapped_column(primary_key=True)
    visitor_id: Mapped[str] = mapped_column(ForeignKey("visitors.id", ondelete="CASCADE"), index=True)
    by_patient: Mapped[bool]
    text: Mapped[str] = mapped_column(String(1200))
    at: Mapped[datetime] = mapped_column(index=True)


class BusyTime(Base):
    """One row for each half hour that someone is busy.

    The primary key is what stops double bookings: the same person can't be busy twice at the same moment, even if
    two people press Confirm together. `who` is a dentist, or "patient" for the visitor's own visits.
    """

    __tablename__ = "busy_times"
    visitor_id: Mapped[str] = mapped_column(ForeignKey("visitors.id", ondelete="CASCADE"), primary_key=True)
    who: Mapped[str] = mapped_column(String(20), primary_key=True)
    starts_at: Mapped[datetime] = mapped_column(primary_key=True)
    visit_id: Mapped[int] = mapped_column(ForeignKey("visits.id", ondelete="CASCADE"), index=True)


def connect(url: str) -> Engine:
    url = url.strip().removeprefix("psql").strip(" '\"")  # Neon also offers the address as a whole psql command
    if not url.startswith("sqlite"):
        # Online the host's own pooler keeps the connections, so the app opens a fresh one for each request.
        url = url.replace("postgres://", "postgresql://", 1).replace("postgresql://", "postgresql+psycopg://", 1)
        engine = create_engine(url, poolclass=NullPool, connect_args={"prepare_threshold": None, "connect_timeout": 15})
    else:
        engine = create_engine(url, connect_args={"timeout": 20})

        @event.listens_for(engine, "connect")
        def prepare(connection, _):
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    return engine
