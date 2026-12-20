"""Reviewed rule distillation: graduate phrases the LLM had to read into the local rules.

    python -m eval.distill propose   # read logs/fallback.jsonl, write eval/proposals.json
    python -m eval.distill review    # accept or reject each proposal in the terminal
    python -m eval.distill promote   # add accepted phrases only if no eval case regresses

The deployed service never edits patterns.json. Logging happens during offline eval
runs (`CONTEXT_WAR_LOG_FALLBACKS=1 python -m eval.run_eval --llm`).
"""
from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
import re
from collections import defaultdict
from pathlib import Path
from typing import Any

from app.engine import pipeline, vocabulary
from app.engine.pipeline import FALLBACK_LOG
from app.engine.vocabulary import CONFIG_PATH
from eval.cases_lib import load_cases

HERE = Path(__file__).parent
PROPOSALS = HERE / "proposals.json"
HISTORY = HERE / "results" / "history.jsonl"
# phrases that reverse a cue ("no longer pending") are never promoted; "not yet" is itself a pending signal
NEGATION = re.compile(r"\b(no longer|never|without|except|unless|cannot|can't|doesn't|isn't|no)\b", re.I)
STOP_EDGE = {"the", "a", "an", "of", "for", "to", "in", "on", "is", "are", "and", "or", "her", "his", "their", "s"}
MIN_EXAMPLES = 2


def _cue_type(rule: dict[str, Any], llm: dict[str, Any]) -> str | None:
    """Which cue list the LLM's reading points at, when it differs from the rules' reading."""
    kind_to_cue = {"pending_notice": "pending", "correction": "correction", "waiver": "waiver"}
    if llm.get("kind") != rule.get("kind") and llm.get("kind") in kind_to_cue:
        return kind_to_cue[llm["kind"]]
    if llm.get("issuer") != rule.get("issuer") and llm.get("issuer") in ("informal", "official"):
        return f"{llm['issuer']}_issuer"
    if llm.get("status") != rule.get("status") and llm.get("status") in ("draft", "final", "archived"):
        return llm["status"]
    return None


def _ngrams(text: str, low: int = 2, high: int = 5) -> set[str]:
    words = re.findall(r"[a-z][a-z'-]*", text.casefold())
    grams = set()
    for n in range(low, high + 1):
        for i in range(len(words) - n + 1):
            gram = words[i : i + n]
            if gram[0] in STOP_EDGE or gram[-1] in STOP_EDGE:
                continue
            grams.add(" ".join(gram))
    return grams


def _eval_texts() -> list[str]:
    return [d["text"].casefold() for case in load_cases() for d in case["request"]["documents"]]


def propose(log_path: Path = FALLBACK_LOG) -> list[dict[str, Any]]:
    if not log_path.exists():
        return []
    groups: dict[str, list[str]] = defaultdict(list)
    for line in log_path.read_text(encoding="utf-8").splitlines():
        try:
            row = json.loads(line)
        except ValueError:
            continue
        cue = _cue_type(row.get("rule_claim") or {}, row.get("llm_claim") or {})
        if cue and row.get("text"):
            groups[cue].append(row["text"])

    known = _eval_texts()
    proposals: list[dict[str, Any]] = []
    for cue, texts in groups.items():
        if len(texts) < MIN_EXAMPLES:
            continue
        counts: dict[str, list[str]] = defaultdict(list)
        for text in texts:
            for gram in _ngrams(text):
                counts[gram].append(text)
        candidates = [
            (gram, examples) for gram, examples in counts.items()
            if len(set(examples)) >= MIN_EXAMPLES and not NEGATION.search(gram) and not any(gram in t for t in known)
        ]
        # prefer phrases seen most often, then the longest (most specific) one
        candidates.sort(key=lambda item: (-len(set(item[1])), -len(item[0].split()), item[0]))
        chosen: list[str] = []
        for gram, examples in candidates:
            if any(gram in c or c in gram for c in chosen):
                continue
            chosen.append(gram)
            proposals.append({"id": f"P{len(proposals) + 1:03d}", "cue_type": cue, "phrase": gram, "examples": sorted(set(examples))[:3]})
            if len(chosen) >= 3:
                break
    return proposals


def _run_eval() -> list[tuple[str, bool, str]]:
    """(case name, decision correct, mode) for every eval case, LLM off."""
    from app.contract import CaseRequest
    from app.engine import llm

    real = llm.load_providers
    llm.load_providers = lambda: []  # type: ignore[assignment]
    try:
        pipeline.clear_cache()
        out = []
        for case in load_cases():
            trace = asyncio.run(pipeline.evaluate_case(CaseRequest.model_validate(case["request"]), trace=True))
            out.append((case["name"], trace.decision == case["expected"]["decision"], trace.mode))
        return out
    finally:
        llm.load_providers = real  # type: ignore[assignment]


def _with_patterns(path: Path):
    vocabulary.CONFIG_PATH = path
    vocabulary.load_vocabulary.cache_clear()
    pipeline.clear_cache()


def promote(accepted: list[dict[str, Any]], *, history_path: Path = HISTORY) -> dict[str, Any]:
    """Add accepted phrases to patterns.json only if every previously passing eval case still passes."""
    target = CONFIG_PATH
    original_bytes = target.read_bytes()
    previous_path = vocabulary.CONFIG_PATH
    try:
        _with_patterns(target)
        before = _run_eval()
        data = json.loads(original_bytes)
        run_at = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        existing = {(d["cue_type"], d["phrase"]) for d in data.get("distilled", [])}
        added = []
        for item in accepted:
            key = (item["cue_type"], item["phrase"])
            if key in existing or item["cue_type"] not in data["cues"]:
                continue
            entry = {"cue_type": item["cue_type"], "phrase": item["phrase"], "added": item.get("added") or run_at[:10], "from_run": run_at}
            data.setdefault("distilled", []).append(entry)
            added.append(entry)
        if not added:
            return {"promoted": False, "regressed": [], "added": [], "reason": "nothing new to add"}
        data["version"] = int(data.get("version", 0)) + 1
        target.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        _with_patterns(target)
        after = _run_eval()
        regressed = [name for (name, ok_before, _), (_, ok_after, _) in zip(before, after) if ok_before and not ok_after]
        if regressed:
            target.write_bytes(original_bytes)
            return {"promoted": False, "regressed": regressed, "added": [], "reason": "eval regression; patterns.json restored"}
        local_before = sum(m == "deterministic" for *_, m in before) / max(1, len(before))
        local_after = sum(m == "deterministic" for *_, m in after) / max(1, len(after))
        history_path.parent.mkdir(parents=True, exist_ok=True)
        with history_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps({"run_at": run_at, "event": "promote", "added": len(added), "local_resolution": round(local_after, 4)}) + "\n")
        return {"promoted": True, "regressed": [], "added": added, "local_resolution": [round(local_before, 4), round(local_after, 4)]}
    except Exception:
        target.write_bytes(original_bytes)
        raise
    finally:
        _with_patterns(previous_path)


def review(proposals: list[dict[str, Any]]) -> list[dict[str, Any]]:
    accepted = []
    for p in proposals:
        print(f"\n[{p['id']}] cue: {p['cue_type']}   phrase: \"{p['phrase']}\"")
        for example in p["examples"]:
            print(f"    e.g. {example}")
        answer = input("  [a]ccept / [r]eject / [s]kip > ").strip().lower()
        if answer.startswith("a"):
            accepted.append({**p, "accepted": True})
    return accepted


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["propose", "review", "promote"])
    args = parser.parse_args()
    if args.command == "propose":
        proposals = propose()
        PROPOSALS.write_text(json.dumps(proposals, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"{len(proposals)} proposal(s) written to {PROPOSALS}")
    elif args.command == "review":
        proposals = json.loads(PROPOSALS.read_text(encoding="utf-8")) if PROPOSALS.exists() else []
        accepted = review(proposals)
        PROPOSALS.write_text(json.dumps([{**p, "accepted": any(a["id"] == p["id"] for a in accepted)} for p in proposals], indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"{len(accepted)} accepted. Run `python -m eval.distill promote` next.")
    else:
        proposals = json.loads(PROPOSALS.read_text(encoding="utf-8")) if PROPOSALS.exists() else []
        print(json.dumps(promote([p for p in proposals if p.get("accepted")]), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
