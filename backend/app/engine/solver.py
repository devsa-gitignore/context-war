"""Apply the problem statement's decision order and citation rules."""
from __future__ import annotations

from .authority import rank
from .resolve import FactPick, pick_policy, resolve_field
from .types import Claim, Criterion, Target, Verdict

MAX_EVIDENCE = 5


def satisfies(value: float | str | None, criterion: Criterion) -> bool:
    if value is None:
        return False
    op, wanted = criterion.op, criterion.value
    if op in (">=", "<=") or (op == "==" and isinstance(wanted, float)):
        try:
            number = float(value)
        except (TypeError, ValueError):
            return False
        if op == ">=":
            return number >= float(wanted) - 1e-9
        if op == "<=":
            return number <= float(wanted) + 1e-9
        return abs(number - float(wanted)) < 1e-9
    text = str(value).strip().upper()
    if op == "in":
        return text in {str(v).upper() for v in wanted}
    if op == "not_in":
        return text not in {str(v).upper() for v in wanted}
    return text == str(wanted).strip().upper()


def _dedupe(ids: list[str]) -> list[str]:
    return list(dict.fromkeys(ids))[:MAX_EVIDENCE]


def _in_doc_order(ids: list[str], order: dict[str, int]) -> list[str]:
    return sorted(_dedupe(ids), key=lambda i: order.get(i, 10**6))


def minimal_cover(picks: dict[str, FactPick], policy_id: str) -> list[str]:
    """Policy plus the fewest records that prove every criterion (greedy set cover)."""
    proofs: dict[str, set[str]] = {}
    for name, pick in picks.items():
        doc_id = pick.ids[0] if pick.status == "proven" and pick.ids else pick.waived_by
        if doc_id:
            proofs.setdefault(doc_id, set()).add(name)
    uncovered = set(picks)
    chosen = [policy_id]
    while uncovered and proofs:
        doc_id, fields = max(proofs.items(), key=lambda kv: (len(kv[1] & uncovered), -len(chosen)))
        if not fields & uncovered:
            break
        chosen.append(doc_id)
        uncovered -= fields
        proofs.pop(doc_id)
    return _dedupe(chosen)


def _triggers(claims: list[Claim], policy: Claim | None, target: Target) -> list[str]:
    found: list[str] = []
    if not target.student:
        found.append("the question's student could not be identified")
    if not target.drive:
        found.append("the question's drive could not be identified")
    if policy and policy.unparsed:
        found.append(f"policy {policy.doc_id} has requirements the rules could not parse")
    for claim in claims:
        if not claim.confident and claim.mentions_target and claim is not policy:
            found.append(f"{claim.doc_id} mentions the student or drive but was not understood")
    if policy is None and any(c.mentions_target and c.kind in ("noise", "message", "policy") for c in claims):
        found.append("no final policy was recognised although records mention the drive")
    return found


def solve(claims: list[Claim], target: Target) -> Verdict:
    order = {c.doc_id: i for i, c in enumerate(claims)}
    pick = pick_policy(claims, target)
    notes: dict[str, tuple[str, str]] = {doc_id: ("superseded", reason) for doc_id, reason in pick.dropped.items()}
    steps: list[str] = [f"Question is about {target.student or 'an unnamed student'} for {target.drive or 'an unnamed drive'}."]
    triggers = _triggers(claims, pick.policy, target)

    def verdict(decision: str, evidence: list[str], reason: str) -> Verdict:
        steps.append(reason)
        ids = _in_doc_order(evidence, order) if evidence else [claims[0].doc_id]
        return Verdict(decision, ids, steps, bool(triggers), triggers, notes)

    if pick.conflict:
        ids = [c.doc_id for c in pick.conflict]
        for doc_id in ids:
            notes[doc_id] = ("cited", "final policies of equal authority disagree")
        return verdict("insufficient_info", ids, f"Final policies {', '.join(ids)} disagree at equal authority.")

    policy = pick.policy
    if policy is None:
        gap = [c.doc_id for c in pick.drafts] or [c.doc_id for c in claims if c.kind == "policy"] or [c.doc_id for c in claims if c.mentions_target and c.drive]
        evidence = gap[:1]
        for doc_id in evidence:
            notes[doc_id] = ("cited", "shows the drive has no final policy in the packet")
        return verdict("insufficient_info", evidence, "No final policy for this drive was found.")

    notes[policy.doc_id] = ("cited", "current final policy")
    steps.append(f"Using {policy.doc_id} as the final policy ({len(policy.criteria)} requirement(s)).")
    picks = {c.field: resolve_field(c.field, claims, target) for c in policy.criteria}

    for criterion in policy.criteria:
        fp = picks[criterion.field]
        if fp.status == "proven" and not fp.waived_by and not satisfies(fp.value, criterion):
            notes[fp.ids[0]] = ("cited", f"{criterion.field} {fp.value} fails {criterion.op} {criterion.value}")
            return verdict(
                "ineligible",
                [policy.doc_id, fp.ids[0]],
                f"{fp.ids[0]} shows {criterion.field} = {fp.value}, which fails {criterion.op} {criterion.value}.",
            )

    for criterion in policy.criteria:
        fp = picks[criterion.field]
        if fp.status == "conflict" and not fp.waived_by:
            for doc_id in fp.ids:
                notes[doc_id] = ("cited", f"equal-authority records disagree on {criterion.field}")
            return verdict(
                "insufficient_info",
                [policy.doc_id, *fp.ids],
                f"{' and '.join(fp.ids)} disagree on {criterion.field} at equal authority.",
            )

    gaps = [picks[c.field] for c in policy.criteria if picks[c.field].status in ("missing", "pending") and not picks[c.field].waived_by]
    if gaps:
        shown = [doc_id for fp in gaps for doc_id in fp.ids]
        for doc_id in shown:
            notes[doc_id] = ("cited", "shows the missing requirement is pending")
        names = ", ".join(fp.field for fp in gaps)
        return verdict("insufficient_info", [policy.doc_id, *shown], f"No proof in the packet for: {names}.")

    if policy.unparsed:
        return verdict("insufficient_info", [policy.doc_id], f"{policy.doc_id} has a requirement that cannot be checked from the records.")

    for criterion in policy.criteria:
        fp = picks[criterion.field]
        if fp.waived_by and not (fp.status == "proven" and satisfies(fp.value, criterion)):
            picks[criterion.field] = FactPick(fp.field, "missing", None, [], fp.waived_by)
    evidence = minimal_cover(picks, policy.doc_id)
    for doc_id in evidence[1:]:
        notes[doc_id] = ("cited", "proves a requirement is met")
    return verdict("eligible", evidence, "Every requirement is proven met.")
