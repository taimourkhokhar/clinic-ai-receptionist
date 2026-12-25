import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from fastapi.testclient import TestClient

from app import chat, rules
from app.gemini import AiFailed, Done, Gemini
from app.main import create_app
from app.papers import PAPERS

ANSWER = ("answer", {"text": "A cleaning costs $95.", "source": "02-price-list#Cleaning"})


class ScriptedAi:
    """Does what the test says, and keeps what it was told and what the tools gave back."""

    def __init__(self):
        self.script, self.told, self.results = [], [], []

    def converse(self, instructions, text, tools, use):
        self.told.append((instructions, text))
        for step in self.script:
            name, details = step(self.results) if callable(step) else step
            outcome = use(name, dict(details))
            if isinstance(outcome, Done):
                return outcome
            self.results.append(outcome)
        raise AiFailed("the script is over")


@pytest.fixture
def ai():
    return ScriptedAi()


@pytest.fixture
def patient(database, clock, ai):
    client = TestClient(create_app(database, clock, ai))
    client.calendar = client.get("/api/calendar").json()
    return client


def ask(client, text, **more):
    return client.post("/api/chat", json={"text": text, **more})


def messages(client, text, **more):
    answer = ask(client, text, **more)
    assert answer.status_code == 200, answer.text
    return answer.json()["messages"]


def offer_all(results):
    found = results[-1]
    return "offer_times", {"text": "These are free:", "ids": [t["id"] for t in found["free"] or found["later"]]}


# ---- before the AI ----------------------------------------------------------

def test_an_emergency_never_waits_for_the_ai(patient, ai):
    assert messages(patient, "I cannot breathe") == [{"kind": "emergency"}]
    assert ai.told == []


def test_a_medical_question_never_reaches_the_ai(patient, ai):
    text, passed = messages(patient, "My gum is swollen, which medicine should I take?")
    assert "medical advice" in text["text"]
    assert (passed["kind"], passed["reason"]) == ("handoff", "Medical question")
    assert ai.told == []


def test_the_ai_never_sees_private_details(patient, ai):
    ai.script = [("open_visit_form", {"text": "Sure.", "action": "move"})]
    form = messages(patient, "My name is Sara, move HP-2741, phone 312-555-0177")[1]
    assert form == {"kind": "verify", "mode": "move", "code": "HP-2741"}
    messages(patient, "and please hurry")
    told = json.dumps(ai.told)
    assert not any(secret in told for secret in ("Sara", "2741", "0177"))


# ---- what the AI may say ----------------------------------------------------

def test_an_answer_names_its_paper(patient, ai):
    ai.script = [ANSWER]
    assert messages(patient, "How much is a cleaning?") == [
        {"text": "A cleaning costs $95.", "source": ["02-price-list", "Cleaning"]}]


@pytest.mark.parametrize("wrong", [
    ("answer", {"text": "A cleaning costs $80."}), ("answer", {"text": "We open at 7:15."}), ("answer", {"text": ""}),
    ("answer", {"text": "x" * 700}), ("answer", {"words": "?"}), ("offer_times", {"text": "Free:", "ids": ["2027-01-13/9:00/reyes"]}),
    ("find_times", {"service": "surgery"}), ("find_times", {"service": "checkup", "from_day": "soon"}),
    ("book_visit", {"text": "Booked!"}), ("use", {"text": "?"})])
def test_wrong_steps_are_sent_back_and_not_shown(patient, ai, wrong):
    ai.script = [wrong, ANSWER]
    assert messages(patient, "How much is a cleaning?")[0]["text"] == "A cleaning costs $95."
    assert "error" in ai.results[0]


def test_times_may_be_said_in_both_ways(patient, ai):
    ai.script = [("answer", {"text": "We are open from 9:00 to 5:00, and close for lunch at 13:00."})]
    assert messages(patient, "When are you open?")


def test_offered_times_can_really_be_booked(patient, ai):
    ai.script = [("find_times", {"service": "cleaning", "from_day": "2027-01-12", "to_day": "2027-01-15", "earliest": "15:00"}), offer_all]
    offers = messages(patient, "A cleaning this week after 3")[1]
    assert offers["kind"] == "offers" and 1 <= len(offers["times"]) <= 3
    for time in offers["times"]:
        assert time["start"] >= 12
        booked = patient.post("/api/visits", json={"request_id": f"press-{time['day']}-{time['start']}", "service": "cleaning",
                                                   "name": "Mina", "phone": "3125550164", **time})
        assert booked.status_code == 201 or booked.json()["reason"] == "taken"
    assert patient.get("/api/calendar").json()["visits"][-1]["mine"]


@pytest.mark.parametrize(("details", "why"), [
    ({"service": "checkup", "from_day": "2027-01-17"}, "closed on Sunday"),
    ({"service": "checkup", "from_day": "2027-03-01"}, "next two weeks"),
    ({"service": "filling", "from_day": "2027-01-16"}, "Dr. Okafor doesn't do this kind"),
    ({"service": "checkup", "from_day": "2027-01-16", "dentist": "reyes"}, "Dr. Reyes doesn't work on Saturday"),
    ({"service": "checkup", "from_day": "2027-01-18", "earliest": "13:00", "latest": "13:00"}, "lunch"),
    ({"service": "cleaning", "from_day": "2027-01-13", "earliest": "16:30", "latest": "16:30"}, "takes an hour"),
    ({"service": "cleaning", "earliest": "16:30", "latest": "16:30"}, "takes an hour"),
    ({"service": "cleaning", "earliest": "16:30"}, "takes an hour"),
    ({"service": "checkup", "from_day": "2027-01-13", "earliest": "18:00"}, "closed at that time"),
])
def test_a_no_has_a_reason_and_other_times(patient, ai, details, why):
    ai.script = [("find_times", details), ANSWER]
    messages(patient, "Is there a time?")
    assert ai.results[0]["free"] == []
    assert why in " ".join(ai.results[0]["why"])
    assert ai.results[0]["same_day"] + ai.results[0]["later"] or "two weeks" in why


def test_moving_looks_for_the_same_kind_of_visit(patient, ai):
    found = patient.post("/api/visits/find", json={"code": "HP-2741", "phone": "3125550177"}).json()
    ai.script = [("find_times", {"service": "filling", "from_day": found["day"]}), offer_all]
    times = messages(patient, "that day please", moving=found["id"])[1]["times"]
    assert times
    assert "moving a visit (checkup)" in ai.told[0][0]


def test_the_ai_knows_the_day_and_every_paper(patient, ai):
    ai.script = [ANSWER]
    messages(patient, "hi")
    instructions = ai.told[0][0]
    assert "It is Monday, 2027-01-11, 16:39" in instructions
    assert "- 2027-01-12: Tuesday" in instructions
    assert all(text in instructions for text in PAPERS.values())


def test_the_chat_is_remembered_but_only_for_its_visitor(patient, ai):
    ai.script = [ANSWER]
    messages(patient, "How much is a cleaning?")
    messages(patient, "And how long?")
    assert "Patient: How much is a cleaning?\nYou: A cleaning costs $95." in ai.told[1][1]
    other = TestClient(patient.app)
    other.get("/api/calendar")
    messages(other, "Hello")
    assert "cleaning" not in ai.told[2][1]


# ---- when it goes wrong -----------------------------------------------------

def test_a_broken_ai_gives_a_clear_message(patient, ai):
    answer = ask(patient, "Hello")
    assert (answer.status_code, answer.json()["reason"]) == (503, "ai-down")
    assert "try again" in answer.json()["message"]


def test_without_a_key_the_page_knows(server):
    client = TestClient(server)
    assert client.get("/api/calendar").json()["ai"] is False
    assert ask(client, "Hello").json()["reason"] == "no-ai"
    assert messages(client, "I cannot breathe") == [{"kind": "emergency"}]


@pytest.mark.parametrize(("country", "paid", "answers"), [
    ("PK", False, True), ("US", False, True), ("DE", False, False), ("gb", False, False), ("CH", False, False),
    ("", False, False), ("XX", False, False), ("DE", True, True)])
def test_the_free_plan_stays_out_of_europe(database, clock, ai, country, paid, answers):
    ai.script = [ANSWER]
    app = create_app(database, clock, ai, country_header="x-country", paid_plan=paid)
    client = TestClient(app, headers={"x-country": country})
    assert client.get("/api/calendar").json()["ai"] is answers
    assert ask(client, "Hello").status_code == (200 if answers else 503)
    assert bool(ai.told) is answers


@pytest.mark.parametrize(("address", "answers"), [
    ("8.8.8.8", True), ("39.32.0.1", True), ("::ffff:8.8.8.8", True), ("212.58.244.1", False),
    ("2a00:1450:4001:800::1", False), ("10.0.0.1", False), ("not an address", False)])
def test_without_a_front_door_the_address_decides(database, clock, ai, address, answers):
    client = TestClient(create_app(database, clock, ai, check_address=True), client=(address, 1234))
    assert client.get("/api/calendar").json()["ai"] is answers


def test_the_chat_has_limits(patient, ai, monkeypatch):
    ai.script = [ANSWER]
    monkeypatch.setattr(chat, "MOST_FOR_ONE", 2)
    monkeypatch.setattr(chat, "MOST_IN_A_DAY", 3)
    assert [ask(patient, "Hi").status_code for _ in range(3)] == [200, 200, 429]
    other = TestClient(patient.app)
    other.get("/api/calendar")
    assert [ask(other, "Hi").status_code for _ in range(2)] == [200, 429]
    assert messages(other, "I cannot breathe") == [{"kind": "emergency"}]


@pytest.mark.parametrize("text", ["", "   ", "x" * 501])
def test_empty_and_very_long_messages_are_refused(patient, text):
    assert ask(patient, text).status_code == 422


def test_papers_and_page_have_the_same_parts():
    page = (rules_root() / "web/documents.js").read_text(encoding="utf-8")
    documents = json.loads(page[page.index("{"):page.rindex("}") + 1])
    parts = {f"{name}#{s['heading']}": s["text"] for name, d in documents.items() for s in d["sections"]}
    assert parts == PAPERS


def rules_root():
    from pathlib import Path
    return Path(rules.__file__).parent.parent


# ---- the real Gemini library against a stand-in address ----------------------

@pytest.fixture
def google():
    """Speaks like Gemini, so the real library can be tested without a key."""
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            google.seen.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            status, body = google.answers.pop(0)
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *_):
            pass

    google = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    google.seen, google.answers = [], []
    threading.Thread(target=google.serve_forever, daemon=True).start()
    google.ai = Gemini("test-key", ["first", "second"], f"http://127.0.0.1:{google.server_port}")
    yield google
    google.shutdown()


def call(name, details):
    return 200, {"id": "v1_x", "object": "interaction", "status": "completed", "model": "first",
                 "created": "2027-01-11T00:00:00Z", "updated": "2027-01-11T00:00:00Z",
                 "steps": [{"type": "thought", "signature": "thinking"},
                           {"type": "function_call", "id": "call-1", "name": name, "arguments": details, "signature": "s"}]}


def error(status):
    return status, {"error": {"code": status, "message": "no", "status": "X"}}


def use(name, details):
    return Done([details]) if name == "answer" else {"free": []}


def test_gemini_gets_the_result_of_its_tool(google):
    google.answers = [call("find_times", {"service": "checkup"}), call("answer", {"text": "Nothing."})]
    assert google.ai.converse("rules", "Hi", [{"name": "answer"}], use).messages == [{"text": "Nothing."}]
    first, second = google.seen
    assert first["store"] is False and first["system_instruction"] == "rules"
    assert [step["type"] for step in second["input"]] == ["user_input", "thought", "function_call", "function_result"]
    assert second["input"][1]["signature"] == "thinking"
    assert second["input"][3]["call_id"] == "call-1"


@pytest.mark.parametrize("status", [429, 500, 503])
def test_the_second_model_helps_when_the_first_is_busy(google, status):
    google.answers = [error(status), call("answer", {"text": "Hi"})]
    assert google.ai.converse("rules", "Hi", [{"name": "answer"}], use).messages == [{"text": "Hi"}]
    assert [seen["model"] for seen in google.seen] == ["first", "second"]


@pytest.mark.parametrize("answers", [[error(429), error(429)], [error(403)], [error(503), error(429)],
                                     [call("find_times", {})] * 4])
def test_gemini_problems_become_one_clear_error(google, answers):
    google.answers = list(answers)
    with pytest.raises(AiFailed):
        google.ai.converse("rules", "Hi", [{"name": "answer"}], use)
    assert len(google.seen) == len(answers)
