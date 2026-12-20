"""Last line of defence: the response always satisfies the contract."""
from __future__ import annotations

DECISIONS = {"eligible", "ineligible", "insufficient_info"}
MAX_EVIDENCE = 5


def guard(decision: str, evidence: list[str], request_ids: list[str]) -> tuple[str, list[str]]:
    known = set(request_ids)
    cleaned = [doc_id for doc_id in dict.fromkeys(evidence) if doc_id in known][:MAX_EVIDENCE]
    if decision not in DECISIONS:
        decision = "insufficient_info"
    if not cleaned:
        return "insufficient_info", [request_ids[0]]
    return decision, cleaned
