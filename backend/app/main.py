from __future__ import annotations

import json
from pathlib import Path

from fastapi import FastAPI

from .contract import CaseRequest
from .engine.pipeline import evaluate_case
from .engine.vocabulary import CONFIG_PATH

RESULTS_DIR = Path(__file__).resolve().parents[1] / "eval" / "results"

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


@app.get("/api/eval/latest")
async def eval_latest() -> dict:
    """Latest eval run plus the history of run summaries (read-only)."""
    latest_path, history_path = RESULTS_DIR / "latest.json", RESULTS_DIR / "history.jsonl"
    latest = json.loads(latest_path.read_text(encoding="utf-8")) if latest_path.exists() else {}
    history = []
    if history_path.exists():
        for line in history_path.read_text(encoding="utf-8").splitlines():
            try:
                history.append(json.loads(line))
            except ValueError:
                continue
    return {"totals": latest.get("totals"), "cases": latest.get("cases", []), "history": history}


@app.get("/api/rules")
async def rules() -> dict:
    """The field vocabulary, authority cues and distilled phrases (read-only)."""
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
