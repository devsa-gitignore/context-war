"""Orchestration: parse, extract, solve, (optionally) ask the LLM, guard, audit, cache."""
from __future__ import annotations

import dataclasses
import hashlib
import json
import os
import time
from pathlib import Path
from collections import OrderedDict

from ..contract import CaseRequest, CaseResponse, CaseTrace, DocAudit
from .authority import rank, superseded_ids
from .extract import extract
from . import llm
from .guard import guard
from .question import find_students, matches_target, parse_question, refine_target, same_person
from .solver import solve
from .types import Claim, Target, Verdict
from .vocabulary import load_vocabulary

CACHE_LIMIT = 512
_CACHE: "OrderedDict[str, CaseTrace]" = OrderedDict()


def clear_cache() -> None:
    _CACHE.clear()


def _cache_key(req: CaseRequest, version: int) -> str:
    material = json.dumps(
        {"q": req.question, "d": [[d.id, d.text] for d in req.documents], "v": version},
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def _describe(claim: Claim) -> list[str]:
    lines = [f"{c.field} {c.op} {c.value if not isinstance(c.value, tuple) else ', '.join(c.value)}" for c in claim.criteria]
    lines += [f"{f.field} = {f.value}" for f in claim.facts]
    lines += [f"{name} pending" for name in claim.pending_fields]
    lines += [f"{name} waived" for name in claim.waived_fields]
    lines += [f"supersedes {doc_id}" for doc_id in claim.supersedes]
    return lines


def build_audit(claims: list[Claim], verdict: Verdict, target: Target) -> list[DocAudit]:
    gone = superseded_ids(claims)
    cited = set(verdict.evidence)
    audit: list[DocAudit] = []
    for claim in claims:
        status, reason = verdict.audit_notes.get(claim.doc_id, ("", ""))
        if claim.doc_id in cited:
            status, reason = "cited", reason or "part of the minimal proof"
        elif status == "cited":
            status, reason = "not_needed", reason
        elif status == "superseded" and reason.startswith("policy for another drive"):
            status = "other_subject"
        elif status == "superseded":
            pass
        elif claim.kind == "noise":
            status, reason = "noise", "not about eligibility"
        elif claim.injection:
            status, reason = "unverified", "instruction-like text, treated as data and ignored"
        elif rank(claim) == 1:
            status, reason = "unverified", "informal source; cannot override official records"
        elif claim.student and target.student and not matches_target(claim.student, target):
            status, reason = "other_subject", f"about {claim.student}, not {target.student}"
        elif claim.doc_id in gone:
            newer = next((c.doc_id for c in claims if claim.doc_id in c.supersedes), None)
            status, reason = "superseded", f"replaced by {newer}" if newer else "replaced by an official correction"
        elif claim.status in ("draft", "archived"):
            status, reason = "superseded", f"{claim.status} record"
        else:
            status, reason = "not_needed", "valid, but not needed for the minimal proof"
        audit.append(DocAudit(id=claim.doc_id, status=status, kind=claim.kind, rank=rank(claim), reason=reason, claims=_describe(claim)))
    return audit


def run_rules(req: CaseRequest) -> tuple[list[Claim], Target, Verdict]:
    vocab = load_vocabulary()
    ids = {d.id for d in req.documents}
    blank = Target(None, None)
    known_names = [n for d in req.documents for n in find_students(d.text)]
    known_drives = [c.drive for d in req.documents if (c := extract(d.id, d.text, blank, vocab, ids)).kind == "policy" and c.drive]
    target = parse_question(req.question, known_names, known_drives)
    claims = [extract(d.id, d.text, target, vocab, ids) for d in req.documents]
    target = refine_target(target, [c.student for c in claims if c.student])
    return claims, target, solve(claims, target)


FALLBACK_LOG = Path(__file__).resolve().parents[2] / "logs" / "fallback.jsonl"


MAX_OUTGOING = 12


def outgoing_ids(claims: list[Claim], target: Target, verdict: Verdict) -> list[str]:
    """Only the records the rules could not settle, so the LLM call stays small and fast."""
    no_policy = any("no final policy" in t for t in verdict.triggers)
    unknown_target = any("could not be identified" in t for t in verdict.triggers)
    chosen: list[str] = []
    for claim in claims:
        if claim.injection or claim.kind == "message":
            continue
        if claim.student and target.student and not matches_target(claim.student, target):
            continue
        unsettled = not claim.confident and claim.mentions_target
        policy_gap = no_policy and claim.mentions_target and claim.kind in ("noise", "policy")
        if unsettled or policy_gap or (unknown_target and claim.kind in ("policy", "noise") and not claim.confident):
            chosen.append(claim.doc_id)
    return chosen[:MAX_OUTGOING]


def merge_llm(claims: list[Claim], llm_claims: dict[str, Claim], target: Target) -> tuple[list[Claim], list[str]]:
    merged, replaced = [], []
    for claim in claims:
        new = llm_claims.get(claim.doc_id)
        found_something = new is not None and (new.criteria or new.facts or new.pending_fields or new.waived_fields)
        if new is not None and (not claim.confident or (claim.kind == "noise" and found_something)):
            new.mentions_target = claim.mentions_target
            new.year = claim.year
            if claim.kind == "policy" and new.kind == "policy":
                new.unparsed = new.unparsed or ([] if len(new.criteria) > len(claim.criteria) else list(claim.unparsed))
            merged.append(new)
            replaced.append(claim.doc_id)
        else:
            merged.append(claim)
    return merged, replaced


def _log_fallback(req: CaseRequest, claims: list[Claim], merged: list[Claim], replaced: list[str], triggers: list[str]) -> None:
    if os.environ.get("CONTEXT_WAR_LOG_FALLBACKS") != "1" or not replaced:
        return
    FALLBACK_LOG.parent.mkdir(parents=True, exist_ok=True)
    texts = {d.id: d.text for d in req.documents}
    before = {c.doc_id: c for c in claims}
    after = {c.doc_id: c for c in merged}
    qhash = hashlib.sha256(req.question.encode("utf-8")).hexdigest()[:12]
    with FALLBACK_LOG.open("a", encoding="utf-8") as handle:
        for doc_id in replaced:
            handle.write(json.dumps({
                "ts": int(time.time()), "question_hash": qhash, "doc_id": doc_id, "text": texts[doc_id],
                "rule_claim": dataclasses.asdict(before[doc_id]), "llm_claim": dataclasses.asdict(after[doc_id]),
                "triggers": triggers,
            }, ensure_ascii=False, default=str) + "\n")


async def evaluate_case(req: CaseRequest, *, trace: bool) -> CaseResponse | CaseTrace:
    started = time.perf_counter()
    request_ids = [d.id for d in req.documents]
    key = _cache_key(req, load_vocabulary().version)
    cached = _CACHE.get(key)
    if cached is not None:
        _CACHE.move_to_end(key)
        result = cached.model_copy(update={"case_id": req.case_id, "latency_ms": round((time.perf_counter() - started) * 1000)})
        return result if trace else CaseResponse(case_id=req.case_id, decision=result.decision, evidence=result.evidence)

    mode = "deterministic"
    llm_info = None
    try:
        claims, target, verdict = run_rules(req)
        if verdict.needs_llm and llm.available(llm.load_providers(), os.environ) and outgoing_ids(claims, target, verdict):
            texts = {d.id: d.text for d in req.documents}
            outgoing = [(i, texts[i]) for i in outgoing_ids(claims, target, verdict)]
            answer = await llm.llm_extract(outgoing, target)
            llm_info = {"provider": answer.provider, "attempts": answer.attempts, "tokens": answer.tokens, "triggers": verdict.triggers}
            if answer.claims:
                merged, replaced = merge_llm(claims, answer.claims, target)
                if replaced:
                    _log_fallback(req, claims, merged, replaced, verdict.triggers)
                    claims, verdict = merged, solve(merged, target)
                    verdict.steps.append(f"Re-read {', '.join(replaced)} with {answer.provider}.")
                    mode = "llm_assisted"
        decision, evidence = guard(verdict.decision, verdict.evidence, request_ids)
        steps = list(verdict.steps)
        audit = build_audit(claims, dataclasses.replace(verdict, decision=decision, evidence=evidence), target)
        target_info = {"student": target.student, "drive": target.drive}
    except Exception as error:  # the endpoint must never fail on a well-formed case
        mode = "fallback"
        decision, evidence = guard("insufficient_info", [], request_ids)
        steps = [f"Internal error, safe answer returned: {type(error).__name__}"]
        audit = [DocAudit(id=i, status="not_needed", kind="unknown", rank=0, reason="not evaluated") for i in request_ids]
        target_info = {}

    result = CaseTrace(
        case_id=req.case_id,
        decision=decision,
        evidence=evidence,
        mode=mode,
        latency_ms=round((time.perf_counter() - started) * 1000),
        llm=llm_info,
        steps=steps,
        audit=audit,
        target=target_info,
    )
    if mode != "fallback":
        _CACHE[key] = result
        if len(_CACHE) > CACHE_LIMIT:
            _CACHE.popitem(last=False)
    return result if trace else CaseResponse(case_id=req.case_id, decision=decision, evidence=evidence)
