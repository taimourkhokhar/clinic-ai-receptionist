"""Asks the real AI the 40 questions and writes the answers next to what was expected. A person judges them.

    python -m tests.ask_all_questions        all questions
    python -m tests.ask_all_questions F01 S  only some, by the start of their id

It waits between questions, because a free key allows only a few requests a minute.
"""
import csv
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path

from fastapi.testclient import TestClient

from app import rules
from app.main import ROOT, _default_ai, create_app

PAUSE = 8
MONDAY = datetime(2027, 1, 11, 16, 39, tzinfo=rules.ZONE)


def in_short(message: dict) -> str:
    times = "; ".join(f"{t['day']} slot {t['start']} {t['dentist']}" for t in message.get("times", []))
    source = f" [{message['source'][0]}]" if message.get("source") else ""
    details = times or message.get("summary") or message.get("mode") or ""
    return message.get("text", "") + source + (f"({message['kind']}: {details})" if message.get("kind") else "")


def main(wanted: list[str]) -> None:
    ai = _default_ai()
    if not ai:
        sys.exit("There is no key yet. Paste it into .env after GEMINI_API_KEY=")
    rows = list(csv.DictReader((ROOT / "tests/questions.csv").open(encoding="utf-8")))
    rows = [row for row in rows if not wanted or row["id"].startswith(tuple(wanted))]
    lines = ["| ID | Question | Expected | Answer | Seconds |", "|---|---|---|---|---|"]
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        app = create_app(f"sqlite:///{Path(folder, 'questions.db').as_posix()}", lambda: MONDAY, ai)
        for number, row in enumerate(rows):
            if number:
                time.sleep(PAUSE)
            patient = TestClient(app)
            patient.get("/api/calendar")
            began = time.monotonic()
            said = patient.post("/api/chat", json={"text": row["question"]}).json()
            answer = " ".join(map(in_short, said["messages"])) if "messages" in said else f"FAILED: {said}"
            lines.append(f"| {row['id']} | {row['question']} | {row['expected']} | {answer} | {time.monotonic() - began:.1f} |")
            print(f"{row['id']}  {row['question']}\n     {answer}\n")
    result = ROOT / "data" / "answers.md"
    result.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Saved in {result}")


if __name__ == "__main__":
    main(sys.argv[1:])
