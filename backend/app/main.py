from __future__ import annotations

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from .pipeline import evaluate, reload_patterns
from .schemas import ContextWarRequest

app = FastAPI(
    title="Context War API",
    version="1.0.0",
    description="Deterministic evidence filtering, policy resolution, and minimal-proof trace API.",
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "context-war"}


@app.post("/api/context-war")
async def context_war(request: ContextWarRequest) -> JSONResponse:
    result = await evaluate(request, trace=False)
    return JSONResponse(result)


@app.post("/api/context-war/trace")
async def context_war_trace(request: ContextWarRequest) -> JSONResponse:
    result = await evaluate(request, trace=True)
    return JSONResponse(result)


@app.post("/admin/reload-patterns")
async def reload_rule_patterns() -> dict[str, int]:
    """Reload the read-only-on-request rules file after an offline distillation run."""
    patterns = reload_patterns()
    return {"rules": len(patterns.get("rules", []))}
