"""The problem statement's case score: 40 for the decision, up to 60 for evidence."""
from __future__ import annotations

from typing import Any

DECISIONS = {"eligible", "ineligible", "insufficient_info"}


def is_valid(resp: dict[str, Any], request_ids: list[str]) -> bool:
    evidence = resp.get("evidence")
    if resp.get("decision") not in DECISIONS or not isinstance(evidence, list):
        return False
    if not 1 <= len(evidence) <= 5 or len(set(evidence)) != len(evidence):
        return False
    return all(isinstance(i, str) and i in request_ids for i in evidence)


def case_score(resp: dict[str, Any], expected_decision: str, accepted_sets: list[list[str]], request_ids: list[str]) -> float:
    if not is_valid(resp, request_ids):
        return 0
    submitted = set(resp["evidence"])
    best = max(
        (120 * len(submitted & set(expected)) / (len(submitted) + len(expected)) for expected in accepted_sets),
        default=0.0,
    )
    total = (40 if resp["decision"] == expected_decision else 0) + best
    return round(total, 2)
