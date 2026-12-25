"""Checks that run before the AI, so they work even when the AI is slow, wrong or switched off."""
import re

# The same pattern is in web/assistant.js, where it works without the server. A test keeps the two equal.
EMERGENCY = re.compile(r"\b(can.?t|can ?not|could ?n.?t|unable to|hard to|struggl\w+ to|barely|not able to) (breathe?|swallow)\b|(trouble|difficulty|problems?) (with )?(breathing|swallowing)|\bchok(ing|ed)\b|(won.?t|will not|not|doesn.?t|does not|can.?t|cannot) stop (the )?bleed|bleed(ing)? (that |which )?(just )?(won.?t|will not|doesn.?t|does not|is not|isn.?t|not) stop|bleeding (a lot|heavily|badly)|heavy bleeding|knocked[- ]out|unconscious|passed out|(face|throat|tongue|neck) (is|are|has|keeps?) (\w+ )?(swelling|swollen)", re.IGNORECASE)

MEDICAL = re.compile(
    r"medicine|medication|painkiller|antibiotic|ibuprofen|paracetamol|aspirin|swollen|swelling|\bhurt(s|ing)?\b|"
    r"\bpain(ful|s)?\b|\b\w*aches?\b|\baching\b|\bsore\b|\bnumb(ness)?\b|\bpus\b|fever|infect|cancer|pregnan|allerg|abscess|"
    r"diagnos|bleed|black spot|\bis (it|this|that) (serious|safe|normal|dangerous)", re.IGNORECASE)

_CODE = re.compile(r"\bHP-?\s?(\d{4})\b", re.IGNORECASE)
_PRIVATE = [
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"), "[email]"),
    (_CODE, "[booking code]"),
    (re.compile(r"(?<![\d-])(?!\d{4}-\d\d-\d\d\b)\+?\(?\d(?:[\s().-]{0,2}\d){6,14}"), "[phone number]"),
    (re.compile(r"\b((?i:my name is|my name's|i am called|i am|i'm))\s+[A-Z][\w'-]+(\s+[A-Z][\w'-]+)?"), r"\1 [name]"),
]


def is_emergency(text: str) -> bool:
    return bool(EMERGENCY.search(text))


def is_medical(text: str) -> bool:
    return bool(MEDICAL.search(text))


def booking_code(text: str) -> str:
    found = _CODE.search(text)
    return f"HP-{found[1]}" if found else ""


def without_private_details(text: str) -> str:
    """What the AI company may see. On a free plan people there may read it."""
    for pattern, instead in _PRIVATE:
        text = pattern.sub(instead, text)
    return text
