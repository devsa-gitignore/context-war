"""Orchestration: parse, extract, solve, (optionally) ask the LLM, guard, audit, cache."""
from __future__ import annotations

import dataclasses
import hashlib
import json
import time
from collections import OrderedDict

from ..contract import CaseRequest, CaseResponse, CaseTrace, DocAudit
from .authority import rank, superseded_ids
from .extract import extract
from .guard import guard
from .question import parse_question, same_person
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
        elif claim.student and target.student and not same_person(claim.student, target.student):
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
    target = parse_question(req.question)
    ids = {d.id for d in req.documents}
    claims = [extract(d.id, d.text, target, vocab, ids) for d in req.documents]
    return claims, target, solve(claims, target)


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
