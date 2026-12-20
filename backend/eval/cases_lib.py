"""Load eval cases and pad each packet to 30 records with shared distractors."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

CASES_DIR = Path(__file__).with_name("cases")
PACKET_SIZE = 30


def load_cases(directory: Path = CASES_DIR) -> list[dict[str, Any]]:
    pool = json.loads((directory / "_distractors.json").read_text(encoding="utf-8"))
    cases = []
    for path in sorted(directory.glob("*.json")):
        if path.name.startswith("_"):
            continue
        case = json.loads(path.read_text(encoding="utf-8"))
        docs = case["request"]["documents"]
        used = {d["id"] for d in docs}
        n = 1
        for text in pool:
            if len(docs) >= PACKET_SIZE:
                break
            while f"D{n}" in used:
                n += 1
            docs.append({"id": f"D{n}", "text": text})
            used.add(f"D{n}")
        cases.append(case)
    return cases
