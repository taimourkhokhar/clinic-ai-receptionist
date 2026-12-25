"""Where the free Gemini plan may answer.

Google's terms: an app that people in the European Economic Area, Switzerland or the United Kingdom can use needs the
paid plan. So on a public link with a free key, visitors from there get the prepared answers and no request to Google.
"""
from collections.abc import Mapping

PAID_PLAN_ONLY = frozenset(
    "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE "  # European Union
    "AX GF GP MF MQ RE YT "  # parts of Finland and France with their own code
    "IS LI NO CH GB".split())


def ai_may_answer(headers: Mapping[str, str], country_header: str | None, paid_plan: bool) -> bool:
    """`country_header` is what the host writes for each visitor. On a laptop there is none, and nobody else can visit."""
    if paid_plan or not country_header:
        return True
    country = headers.get(country_header, "").strip().upper()
    return len(country) == 2 and country not in PAID_PLAN_ONLY | {"XX"}  # an unknown country counts as a no
