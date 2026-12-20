"""Run every eval case and write eval/results/latest.json plus a line in history.jsonl.

Usage: python -m eval.run_eval [--llm]
Without --llm the LLM fallback is switched off so the run measures the rules alone.
"""
from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
from pathlib import Path

from app.contract import CaseRequest
from app.engine import llm, pipeline
from eval.cases_lib import load_cases
from eval.score import case_score

RESULTS = Path(__file__).with_name("results")


async def run(use_llm: bool) -> dict:
    if not use_llm:
        llm.load_providers = lambda: []  # type: ignore[assignment]
    pipeline.clear_cache()
    rows = []
    for case in load_cases():
        req = CaseRequest.model_validate(case["request"])
        trace = await pipeline.evaluate_case(req, trace=True)
        ids = [d.id for d in req.documents]
        resp = {"decision": trace.decision, "evidence": trace.evidence}
        expected = case["expected"]
        rows.append({
            "name": case["name"], "tags": case["tags"], "decision": trace.decision, "expected": expected["decision"],
            "evidence": trace.evidence, "expected_evidence": expected["evidence_sets"][0],
            "score": case_score(resp, expected["decision"], expected["evidence_sets"], ids),
            "mode": trace.mode, "latency_ms": trace.latency_ms,
        })
    total = len(rows)
    by_mode = {m: sum(1 for r in rows if r["mode"] == m) for m in ("deterministic", "llm_assisted", "fallback")}
    totals = {
        "cases": total,
        "decision_acc": round(sum(r["decision"] == r["expected"] for r in rows) / total, 4) if total else 0,
        "mean_score": round(sum(r["score"] for r in rows) / total, 2) if total else 0,
        "local_resolution": round(by_mode["deterministic"] / total, 4) if total else 0,
        "by_mode": by_mode,
    }
    return {"run_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "llm": use_llm, "totals": totals, "cases": rows}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--llm", action="store_true", help="allow the LLM fallback during the run")
    args = parser.parse_args()
    report = asyncio.run(run(args.llm))
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "latest.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    with (RESULTS / "history.jsonl").open("a", encoding="utf-8") as handle:
        handle.write(json.dumps({"run_at": report["run_at"], "llm": report["llm"], **report["totals"]}) + "\n")
    print(json.dumps(report["totals"], indent=2))
    for row in report["cases"]:
        if row["score"] < 100:
            print(f"  {row['name']}: {row['decision']} {row['evidence']} (expected {row['expected']} {row['expected_evidence']}) score {row['score']}")


if __name__ == "__main__":
    main()
