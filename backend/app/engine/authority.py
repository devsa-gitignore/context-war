"""Authority ranks and supersession links between records."""
from __future__ import annotations

from .question import _tokens, same_person
from .types import Claim


def rank(claim: Claim) -> int:
    """0 noise, 1 informal, 2 draft/archived, 3 official or plain, 4 official correction or revised final."""
    if claim.kind == "noise":
        return 0
    if claim.injection or claim.issuer == "informal" or claim.kind == "message":
        return 1
    if claim.status in ("draft", "archived"):
        return 2
    if claim.kind == "correction":
        return 4
    if claim.kind == "policy" and (claim.supersedes or claim.revision):
        return 4
    return 3


def superseded_ids(claims: list[Claim]) -> set[str]:
    by_id = {c.doc_id: c for c in claims}
    out: set[str] = set()
    for claim in claims:
        if rank(claim) < 3:
            continue
        for doc_id in claim.supersedes:
            older = by_id.get(doc_id)
            if older is None or rank(older) <= rank(claim):
                out.add(doc_id)
        if claim.kind == "correction" and not claim.supersedes:
            for other in claims:
                if other is claim or other.kind != "student_record":
                    continue
                if not same_person(other.student, claim.student) or rank(other) > rank(claim):
                    continue
                # a correction naming a full name does not reach records that only give a first name
                if len(_tokens(claim.student or "")) > len(_tokens(other.student or "")):
                    continue
                if any(f.field in claim.corrects_fields for f in other.facts):
                    out.add(other.doc_id)
    return out
