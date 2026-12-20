from __future__ import annotations

from fastapi import FastAPI

from .contract import CaseRequest
from .engine.pipeline import evaluate_case

app = FastAPI(
    title="Context War API",
    version="2.0.0",
    description="Decides placement eligibility from a packet of records and cites the minimal proof.",
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "context-war"}


@app.post("/api/context-war")
async def context_war(request: CaseRequest) -> dict:
    result = await evaluate_case(request, trace=False)
    return result.model_dump(include={"case_id", "decision", "evidence"})


@app.post("/api/context-war/trace")
async def context_war_trace(request: CaseRequest) -> dict:
    result = await evaluate_case(request, trace=True)
    return result.model_dump(mode="json")
