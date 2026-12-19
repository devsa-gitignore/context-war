from __future__ import annotations

import asyncio
import json
import re
import tempfile
from pathlib import Path

from app.pipeline import CONFIG_PATH, FALLBACK_LOG, _CACHE, evaluate
from app.schemas import ContextWarRequest
from run_eval import CASES

NEGATION = re.compile(r"\b(no|not|never|without|except|unless|cannot|can't|doesn't|isn't)\b", re.I)


def proposed_rules() -> list[dict[str, object]]:
    if not FALLBACK_LOG.exists():
        return []
    seen: set[tuple[str, ...]] = set()
    result: list[dict[str, object]] = []
    for line in FALLBACK_LOG.read_text(encoding="utf-8").splitlines():
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            continue
        phrase = str(record.get("phrase", "")).strip()
        # Only explicit, reviewed-style candidates are eligible; free-form trigger explanations are not rules.
        if not phrase.startswith("PATTERN:") or NEGATION.search(phrase):
            continue
        match = tuple(dict.fromkeys(re.findall(r"[a-z0-9]+", phrase.removeprefix("PATTERN:").casefold())))
        if len(match) < 2 or len(match) > 8 or match in seen:
            continue
        seen.add(match)
        result.append({"id": f"R-D{len(result) + 1:03d}", "match": list(match), "distilled": True})
    return result


async def _evaluate_cases() -> list[tuple[str, str]]:
    cases = json.loads(CASES.read_text(encoding="utf-8"))
    _CACHE.clear()
    results = []
    for case in cases:
        output = await evaluate(ContextWarRequest.model_validate(case["request"]), trace=False)
        results.append((case["expected"], output["decision"]))
    return results


async def promote() -> dict[str, object]:
    baseline = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    before = await _evaluate_cases()
    candidate = json.loads(json.dumps(baseline))
    additions = proposed_rules()
    known = {rule["id"] for rule in candidate.get("rules", [])}
    additions = [rule for rule in additions if rule["id"] not in known]
    candidate.setdefault("rules", []).extend(additions)

    # Hard gate: all expected cases must pass, and regression count may not increase.
    original_text = CONFIG_PATH.read_text(encoding="utf-8")
    try:
        CONFIG_PATH.write_text(json.dumps(candidate, indent=2) + "\n", encoding="utf-8")
        after = await _evaluate_cases()
        baseline_errors = sum(expected != actual for expected, actual in before)
        candidate_errors = sum(expected != actual for expected, actual in after)
        negation_cases = [case for case in json.loads(CASES.read_text(encoding="utf-8")) if "negation" in case["name"]]
        negation_passes = True
        for case in negation_cases:
            output = await evaluate(ContextWarRequest.model_validate(case["request"]), trace=False)
            if output["decision"] != case["expected"]:
                negation_passes = False
                break
        if candidate_errors > baseline_errors or candidate_errors > 0 or not negation_passes:
            CONFIG_PATH.write_text(original_text, encoding="utf-8")
            return {"promoted": False, "reason": "evaluation regression or negation safety failure", "proposed": len(additions)}
        return {"promoted": bool(additions), "reason": "all eval cases passed; no regression", "added_rules": additions}
    except Exception:
        CONFIG_PATH.write_text(original_text, encoding="utf-8")
        raise


if __name__ == "__main__":
    print(json.dumps(asyncio.run(promote()), indent=2))
