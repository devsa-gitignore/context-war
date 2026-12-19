from __future__ import annotations

import asyncio
import json
from pathlib import Path

from app.pipeline import _CACHE, evaluate
from app.schemas import ContextWarRequest

CASES = Path(__file__).with_name("cases.json")


async def run() -> tuple[int, int, list[dict[str, str]]]:
    cases = json.loads(CASES.read_text(encoding="utf-8"))
    failures: list[dict[str, str]] = []
    _CACHE.clear()
    for case in cases:
        result = await evaluate(ContextWarRequest.model_validate(case["request"]), trace=True)
        if result["decision"] != case["expected"]:
            failures.append({"case": case["name"], "expected": case["expected"], "actual": result["decision"]})
    return len(cases) - len(failures), len(cases), failures


if __name__ == "__main__":
    passed, total, failures = asyncio.run(run())
    print(json.dumps({"passed": passed, "total": total, "failures": failures}, indent=2))
    raise SystemExit(1 if failures else 0)
