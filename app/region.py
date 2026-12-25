"""Where the free Gemini plan may answer.

Google's terms: an app that people in the European Economic Area, Switzerland or the United Kingdom can use needs the
paid plan. So on a public link with a free key, visitors from there get the prepared answers and no request to Google.

The app learns the country in one of two ways: CloudFront writes it into a header, or the app looks up the visitor's
internet address in `free_ai_networks.bin`. That file is made by deploy/make_networks.py from the IP to Country Lite
list by DB-IP (https://db-ip.com, CC BY 4.0). An unknown country or address always counts as a no.
"""
import sys
from array import array
from bisect import bisect_right
from functools import cache
from ipaddress import ip_address
from pathlib import Path

PAID_PLAN_ONLY = frozenset(
    "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE "  # European Union
    "AX GF GP MF MQ RE YT "  # parts of Finland and France with their own code
    "IS LI NO CH GB".split())
UNKNOWN = frozenset({"", "XX", "ZZ", "EU", "AP"})  # codes that name no single country
NETWORKS = Path(__file__).parent / "free_ai_networks.bin"


def country_is_fine(country: str) -> bool:
    country = country.strip().upper()
    return len(country) == 2 and country not in PAID_PLAN_ONLY | UNKNOWN


@cache
def _networks() -> dict[int, tuple[array, array]]:
    """First and last address of every network where the free plan may answer. IPv6 uses the first half of the address."""
    data, numbers = NETWORKS.read_bytes(), array("Q")
    numbers.frombytes(data)
    if sys.byteorder == "big":
        numbers.byteswap()
    many4, many6 = numbers[0], numbers[1]
    cuts = [2, 2 + many4, 2 + 2 * many4, 2 + 2 * many4 + many6, 2 + 2 * many4 + 2 * many6]
    first4, last4, first6, last6 = (numbers[a:b] for a, b in zip(cuts, cuts[1:]))
    return {4: (first4, last4), 6: (first6, last6)}


def address_is_fine(address: str | None) -> bool:
    try:
        ip = ip_address((address or "").strip())
    except ValueError:
        return False
    if ip.version == 6 and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    number = int(ip) if ip.version == 4 else int(ip) >> 64
    first, last = _networks()[ip.version]
    at = bisect_right(first, number) - 1
    return at >= 0 and number <= last[at]
