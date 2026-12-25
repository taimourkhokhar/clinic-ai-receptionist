"""One message in the chat: limits, safety, the AI, and what is remembered."""
import logging
from datetime import date, datetime, timedelta
from typing import Protocol

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import assistant, bookings, rules, safety
from .bookings import Refused
from .gemini import AiFailed, Done, UseTool
from .tables import ChatLine, Visit, Visitor

log = logging.getLogger(__name__)

MOST_FOR_ONE = 30
MOST_IN_A_DAY = 300
REMEMBERED = 12


class Ai(Protocol):
    def converse(self, instructions: str, text: str, tools: list[dict], use: UseTool) -> Done: ...


def reply(db: Session, visitor: Visitor, now: datetime, ai: Ai | None, text: str, moving_id: int | None) -> list[dict]:
    if done := assistant.answer_without_ai(text):
        return done.messages
    if not ai:
        raise Refused("no-ai", "The AI is switched off.", 503)
    _check_limits(db, visitor, now)

    moving = db.get(Visit, moving_id) if moving_id else None
    if moving and (moving.visitor_id != visitor.id or moving.cancelled):
        moving = None
    service = moving and moving.service
    turn = assistant.Turn(now, lambda kind: bookings.free_times(db, visitor, now, kind, moving),
                          code=safety.booking_code(text), moving=service)
    message = _with_history(db, visitor, safety.without_private_details(text))
    _remember(db, visitor, now, True, safety.without_private_details(text))
    try:
        done = ai.converse(assistant.instructions(now, service), message, assistant.TOOLS, turn.use)
    except AiFailed as failure:
        log.warning("No answer from the AI: %s", failure)
        raise Refused("ai-down", "I can't answer right now. Please try again in a minute, or ask a person.", 503) from None
    _remember(db, visitor, now, False, _in_words(done.messages))
    return done.messages


def _check_limits(db: Session, visitor: Visitor, now: datetime) -> None:
    asked = select(func.count()).select_from(ChatLine).where(ChatLine.by_patient)
    if db.scalar(asked.where(ChatLine.visitor_id == visitor.id)) >= MOST_FOR_ONE:
        raise Refused("chat-limit", "This demo chat has reached its limit for today. You can still book a time.", 429)
    if db.scalar(asked.where(ChatLine.at > now - timedelta(days=1))) >= MOST_IN_A_DAY:
        raise Refused("chat-limit", "The AI has answered enough for today. You can still book a time.", 429)


def _with_history(db: Session, visitor: Visitor, text: str) -> str:
    recent = select(ChatLine).where(ChatLine.visitor_id == visitor.id).order_by(ChatLine.id.desc()).limit(REMEMBERED)
    lines = [f"{'Patient' if line.by_patient else 'You'}: {line.text}" for line in reversed(list(db.scalars(recent)))]
    earlier = "The chat so far:\n" + "\n".join(lines) + "\n\n" if lines else ""
    return f"{earlier}The patient's new message:\n{text}"


def _remember(db: Session, visitor: Visitor, now: datetime, by_patient: bool, text: str) -> None:
    db.add(ChatLine(visitor_id=visitor.id, by_patient=by_patient, text=text[:1200], at=now))
    db.commit()


def _in_words(messages: list[dict]) -> str:
    """The answer as one line, so that "the second one" makes sense in the next message."""
    words = []
    for message in messages:
        if message.get("text"):
            words.append(message["text"])
        if message.get("kind") == "offers":
            words.append("(Buttons: " + "; ".join(
                f"{date.fromisoformat(time['day']):%A %Y-%m-%d} {9 + time['start'] // 2}:{time['start'] % 2 * 30:02} "
                f"{rules.DENTISTS[time['dentist']].name}" for time in message["times"]) + ")")
        elif message.get("kind"):
            words.append(f"(Shown: {message['kind']})")
    return " ".join(words)
