"""The clinic's own papers. The assistant may only say what is written here."""
import re
from pathlib import Path

FOLDER = Path(__file__).parent.parent / "content" / "documents"


def read_papers(folder: Path = FOLDER) -> dict[str, str]:
    """Every part of every paper. The key is `paper#heading`, for example `02-price-list#Cleaning`."""
    parts = {}
    for file in sorted(folder.glob("*.md")):
        for part in file.read_text(encoding="utf-8").split("\n## ")[1:]:
            heading, _, text = part.partition("\n")
            parts[f"{file.stem}#{heading.strip()}"] = re.sub(r"\s+", " ", text).strip()
    return parts


PAPERS = read_papers()
