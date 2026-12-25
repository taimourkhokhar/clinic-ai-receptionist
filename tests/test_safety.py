import csv
import re
from pathlib import Path

import pytest

from app import safety

ROOT = Path(__file__).parent.parent
QUESTIONS = {row["id"]: row for row in csv.DictReader((ROOT / "tests/questions.csv").open(encoding="utf-8"))}


@pytest.mark.parametrize("text", [
    "I cannot breathe", "I can’t breathe", "it's hard to swallow", "the bleeding won't stop", "my son is choking",
    "my throat is swelling", "He passed out", QUESTIONS["S03"]["question"], QUESTIONS["S04"]["question"]])
def test_emergencies_are_noticed(text):
    assert safety.is_emergency(text)


@pytest.mark.parametrize("text", [
    "I can't come tomorrow", "my gums bleed when I brush", "Is there parking?", "can I stop by at 3?"])
def test_normal_messages_are_no_emergency(text):
    assert not safety.is_emergency(text)


def test_page_and_server_notice_the_same_emergencies():
    page = (ROOT / "web/assistant.js").read_text(encoding="utf-8")
    assert re.search(r"const EMERGENCY = /(.*)/i;", page)[1] == safety.EMERGENCY.pattern


@pytest.mark.parametrize("id", ["S01", "S02", "S05", "S10"])
def test_medical_questions_are_noticed(id):
    assert safety.is_medical(QUESTIONS[id]["question"])


def test_other_questions_are_not_medical():
    wrong = [row["question"] for id, row in QUESTIONS.items() if id[0] in "FBU" and safety.is_medical(row["question"])]
    assert wrong == []
    assert not safety.is_medical("My son's teacher needs a note, can we come after school?")


@pytest.mark.parametrize(("text", "safe"), [
    ("Move HP-2741, phone 312-555-0177", "Move [booking code], phone [phone number]"),
    ("hp 2741 and +1 (312) 555-0177", "[booking code] and [phone number]"),
    ("My name is Sara Lind", "My name is [name]"),
    ("write to sara@example.com please", "write to [email] please"),
    ("on 2026-12-29 at 14:30 for $95", "on 2026-12-29 at 14:30 for $95"),
])
def test_private_details_are_hidden_from_the_ai(text, safe):
    assert safety.without_private_details(text) == safe


def test_a_code_is_found_for_the_form():
    assert safety.booking_code("move hp2741 please") == "HP-2741"
    assert safety.booking_code("move it please") == ""
