"""Pick the active policy and resolve each criterion to the fact that proves it."""
from __future__ import annotations

import copy
import datetime as _dt
from dataclasses import dataclass, field
from typing import Literal

from .authority import rank, superseded_ids
from .question import matches_target, same_drive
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


def _criteria_key(claim: Claim) -> tuple:
    return tuple(sorted((c.field, c.op, str(c.value)) for c in claim.criteria))


def _label(claim: Claim) -> str:
    if claim.revision or claim.supersedes:
        return "revised final"
    return claim.status if claim.status != "unknown" else "official"


def _effective_drives(policies: list[Claim]) -> dict[str, str | None]:
    """A policy without a drive inherits the drive of a policy it supersedes."""
    by_id = {c.doc_id: c for c in policies}
    drives = {c.doc_id: c.drive for c in policies}
    for claim in policies:
        if drives[claim.doc_id] is None:
            for doc_id in claim.supersedes:
                if doc_id in by_id and by_id[doc_id].drive:
                    drives[claim.doc_id] = by_id[doc_id].drive
                    break
    return drives


def pick_policy(claims: list[Claim], target: Target, *, now_year: int | None = None) -> PolicyPick:
    now_year = now_year or _dt.date.today().year
    policies = [c for c in claims if c.kind == "policy"]
    drives = _effective_drives(policies)
    dropped: dict[str, str] = {}

    if target.drive:
        relevant = [c for c in policies if same_drive(drives[c.doc_id], target.drive)]
        undriven = [c for c in policies if drives[c.doc_id] is None]
        if not [c for c in relevant if rank(c) >= 3]:
            relevant += undriven
        else:
            # an undriven revision still applies to the drive's policies
            relevant += [c for c in undriven if c.revision and rank(c) >= 3]
        for claim in policies:
            if claim not in relevant:
                dropped[claim.doc_id] = f"policy for another drive ({drives[claim.doc_id] or 'unnamed'})"
    else:
        relevant = list(policies)

    gone = superseded_ids(claims)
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
            dropped.setdefault(claim.doc_id, "draft or unofficial policy; no final policy found")
        return PolicyPick(policy=None, dropped=dropped, drafts=drafts)

    top_rank = max(rank(c) for c in official)
    top = [c for c in official if rank(c) == top_rank]
    distinct: dict[tuple, Claim] = {}
    for claim in top:
        distinct.setdefault(_criteria_key(claim), claim)
    if len(distinct) > 1:
        return PolicyPick(policy=None, conflict=list(distinct.values()), dropped=dropped)

    chosen = top[0]
    base = [c for c in official if rank(c) < top_rank] + [p for p in relevant if p.doc_id in chosen.supersedes]
    if top_rank == 4 and base:
        # a revision restates some requirements; the rest carry over from the policy it revises
        merged = copy.copy(chosen)
        merged.criteria = list(chosen.criteria)
        have = {c.field for c in chosen.criteria}
        for old in base:
            for criterion in old.criteria:
                if criterion.field not in have:
                    merged.criteria.append(criterion)
                    have.add(criterion.field)
        chosen = merged

    for claim in policies:
        if claim.doc_id == chosen.doc_id or claim.doc_id in dropped:
            continue
        if claim in top:
            dropped[claim.doc_id] = f"same criteria as {chosen.doc_id}"
        else:
            dropped[claim.doc_id] = f"superseded by {chosen.doc_id} ({_label(chosen)})"
    return PolicyPick(policy=chosen, dropped=dropped)


def resolve_field(field_name: str, claims: list[Claim], target: Target) -> FactPick:
    gone = superseded_ids(claims)

    def about_target(claim: Claim) -> bool:
        return matches_target(claim.student, target)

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
    pending = [c for c in claims if c.pending_fields and about_target(c) and rank(c) >= 2 and field_name in c.pending_fields]
    if pending:
        return FactPick(field_name, "pending", None, [pending[0].doc_id], waived_by)
    return FactPick(field_name, "missing", None, [], waived_by)
