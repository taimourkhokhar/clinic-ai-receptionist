"""Makes app/free_ai_networks.bin from DB-IP's free list (IP to Country Lite, CC BY 4.0).

    python deploy/make_networks.py dbip-country-lite-2026-12.csv.gz

A new list appears every month at https://db-ip.com/db/download/ip-to-country-lite.
"""
import csv
import gzip
import sys
from array import array
from bisect import bisect_left, bisect_right
from ipaddress import ip_address
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
from app.region import NETWORKS, country_is_fine  # noqa: E402

found: dict[int, list[list[int]]] = {4: [], 6: []}
blocked: set[int] = set()  # IPv6: halves that hold more than one country, some of them not allowed
rows = 0
with gzip.open(sys.argv[1], "rt", encoding="utf-8", newline="") as file:
    for first, last, country in csv.reader(file):
        rows += 1
        one, two = ip_address(first), ip_address(last)
        shift = 0 if one.version == 4 else 64
        low, high = int(one) >> shift, int(two) >> shift
        if not country_is_fine(country):
            if shift:
                blocked.update((low, high))
            continue
        nets = found[one.version]
        if nets and low <= nets[-1][1] + 1:
            nets[-1][1] = max(nets[-1][1], high)
        else:
            nets.append([low, high])

clean, holes = [], sorted(blocked)
for low, high in found[6]:  # take the shared halves out
    for hole in holes[bisect_left(holes, low):bisect_right(holes, high)]:
        if low < hole:
            clean.append([low, hole - 1])
        low = hole + 1
    if low <= high:
        clean.append([low, high])
found[6] = clean
numbers = array("Q", [len(found[4]), len(found[6])])
for version in (4, 6):
    numbers.extend(net[0] for net in found[version])
    numbers.extend(net[1] for net in found[version])
if sys.byteorder == "big":
    numbers.byteswap()
NETWORKS.write_bytes(numbers.tobytes())
print(f"{rows} rows, {len(found[4])} IPv4 and {len(found[6])} IPv6 networks, {NETWORKS.stat().st_size / 1e6:.1f} MB")
