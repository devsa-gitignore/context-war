from __future__ import annotations

from ..contract import CaseRequest, CaseResponse, CaseTrace, DocAudit


async def evaluate_case(req: CaseRequest, *, trace: bool) -> CaseResponse | CaseTrace:
    first = req.documents[0].id
    if not trace:
        return CaseResponse(case_id=req.case_id, decision="insufficient_info", evidence=[first])
    audit = [DocAudit(id=d.id, status="not_needed", kind="noise", rank=0, reason="stub") for d in req.documents]
    return CaseTrace(case_id=req.case_id, decision="insufficient_info", evidence=[first], mode="fallback", latency_ms=0, audit=audit)
