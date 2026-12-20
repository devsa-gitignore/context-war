"""Pick the active policy and resolve each criterion to the fact that proves it."""
from __future__ import annotations

import datetime as _dt
from dataclasses import dataclass, field
from typing import Literal

from .authority import rank, superseded_ids
from .question import same_person
from .types import Claim, Target


@dataclass
class PolicyPick:
    policy: Claim | None
    conflict: list[Claim] = field(default_factory=list)
    dropped: dict[str, str] = field(default_factory=dict)
    drafts: list[Claim] = field(default_factory=list)


@dataclass
class FactPick:
    field: str
    status: Literal["proven", "missing", "pending", "conflict"]
    value: float | str | None = None
    ids: list[str] = field(default_factory=list)
    waived_by: str | None = None


def _same_drive(a: str | None, b: str | None) -> bool:
    return bool(a and b and a.casefold() == b.casefold())


def _criteria_key(claim: Claim) -> tuple:
    return tuple(sorted((c.field, c.op, str(c.value)) for c in claim.criteria))


def _label(claim: Claim) -> str:
    return claim.status if claim.status != "unknown" else "official"


def pick_policy(claims: list[Claim], target: Target, *, now_year: int | None = None) -> PolicyPick:
    now_year = now_year or _dt.date.today().year
    policies = [c for c in claims if c.kind == "policy"]
    drives = {c.drive.casefold() for c in policies if c.drive}
    dropped: dict[str, str] = {}

    def for_target(claim: Claim) -> bool:
        if target.drive:
            if claim.drive:
                return _same_drive(claim.drive, target.drive)
            return len(drives) <= 1
        return True

    relevant = []
    for claim in policies:
        if for_target(claim):
            relevant.append(claim)
        else:
            dropped[claim.doc_id] = f"policy for another drive ({claim.drive})"

    gone = superseded_ids(claims)
    by_id = {c.doc_id: c for c in claims}
    live = []
    for claim in relevant:
        if claim.doc_id in gone:
            newer = next((c for c in relevant if claim.doc_id in c.supersedes), None)
            dropped[claim.doc_id] = f"superseded by {newer.doc_id}" if newer else "superseded"
        else:
            live.append(claim)

    official = [c for c in live if rank(c) >= 3]
    drafts = [c for c in live if rank(c) == 2]
    years = [c.year for c in official if c.year]
    if years:
        newest = max(years)
        undated = any(c.year is None for c in official)
        kept = []
        for claim in official:
            if claim.year and (claim.year < newest or (undated and claim.year < now_year - 1)):
                dropped[claim.doc_id] = f"older policy ({claim.year})"
            else:
                kept.append(claim)
        official = kept

    if not official:
        for claim in live:
            if claim.doc_id not in dropped:
                dropped[claim.doc_id] = "draft or unofficial policy; no final policy found"
        return PolicyPick(policy=None, dropped=dropped, drafts=drafts)

    top_rank = max(rank(c) for c in official)
    top = [c for c in official if rank(c) == top_rank]
    distinct = {}
    for claim in top:
        distinct.setdefault(_criteria_key(claim), claim)
    if len(distinct) > 1:
        return PolicyPick(policy=None, conflict=list(distinct.values()), dropped=dropped)

    chosen = top[0]
    for claim in live:
        if claim is chosen or claim.doc_id in dropped:
            continue
        if claim in top:
            dropped[claim.doc_id] = f"same criteria as {chosen.doc_id}"
        else:
            dropped[claim.doc_id] = f"superseded by {chosen.doc_id} ({_label(chosen)})"
    for claim in policies:
        if claim.doc_id not in dropped and claim is not chosen and claim.doc_id in by_id:
            dropped[claim.doc_id] = f"superseded by {chosen.doc_id} ({_label(chosen)})"
    return PolicyPick(policy=chosen, dropped=dropped)


def resolve_field(field_name: str, claims: list[Claim], target: Target) -> FactPick:
    gone = superseded_ids(claims)

    def about_target(claim: Claim) -> bool:
        return same_person(claim.student, target.student)

    waiver = next(
        (c for c in claims if c.kind == "waiver" and about_target(c) and rank(c) >= 3 and field_name in c.waived_fields),
        None,
    )
    facts = [
        (c, f)
        for c in claims
        if c.kind in ("student_record", "correction") and about_target(c) and rank(c) >= 3 and c.doc_id not in gone
        for f in c.facts
        if f.field == field_name
    ]
    waived_by = waiver.doc_id if waiver else None
    if facts:
        top_rank = max(rank(c) for c, _ in facts)
        top = [(c, f) for c, f in facts if rank(c) == top_rank]
        firsts: dict[str, tuple] = {}
        for claim, fact in top:
            firsts.setdefault(str(fact.value), (claim, fact))
        if len(firsts) == 1:
            claim, fact = top[0]
            return FactPick(field_name, "proven", fact.value, [claim.doc_id], waived_by)
        ids = [claim.doc_id for claim, _ in list(firsts.values())[:2]]
        return FactPick(field_name, "conflict", None, ids, waived_by)
    pending = [c for c in claims if c.kind == "pending_notice" and about_target(c) and rank(c) >= 2 and field_name in c.pending_fields]
    if pending:
        return FactPick(field_name, "pending", None, [pending[0].doc_id], waived_by)
    return FactPick(field_name, "missing", None, [], waived_by)
