"""Contract checks against a deployed Context War URL.

    backend/.venv/Scripts/python scripts/live_check.py https://<your-app>.vercel.app

Uses only the standard library. Exit code 0 means every check passed.
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from eval.cases_lib import load_cases  # noqa: E402

DEMO = json.loads((ROOT / "backend" / "tests" / "fixtures" / "demo.json").read_text(encoding="utf-8"))
PACKET = json.loads((ROOT / "backend" / "tests" / "fixtures" / "full_packet_30.json").read_text(encoding="utf-8"))


def post(url: str, body: dict, timeout: float = 15.0) -> tuple[int, dict | None, float]:
    data = json.dumps(body).encode("utf-8")
    request = urllib.request.Request(f"{url}/api/context-war", data=data, headers={"content-type": "application/json"}, method="POST")
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read()), time.perf_counter() - started
    except urllib.error.HTTPError as error:
        return error.code, None, time.perf_counter() - started


def valid(body: dict | None, request: dict) -> bool:
    if not body:
        return False
    ids = {str(d["id"]) for d in request["documents"]}
    ev = body.get("evidence")
    return (
        body.get("case_id") == request.get("case_id")
        and body.get("decision") in {"eligible", "ineligible", "insufficient_info"}
        and isinstance(ev, list) and 1 <= len(ev) <= 5 and len(set(ev)) == len(ev) and all(i in ids for i in ev)
    )


def main(url: str) -> int:
    url = url.rstrip("/")
    results: list[tuple[str, bool, str]] = []

    status, body, took = post(url, DEMO)
    results.append(("demo case returns the exact answer", status == 200 and body == {"case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"]}, f"{status} {body} {took:.2f}s"))

    slow, bad = [], []
    for case in load_cases():
        status, body, took = post(url, case["request"])
        if status != 200 or not valid(body, case["request"]):
            bad.append(case["name"])
        if took > 10:
            slow.append(f"{case['name']} {took:.1f}s")
    results.append(("all eval cases return valid JSON", not bad, ", ".join(bad) or "ok"))
    results.append(("all eval cases answer within 10 s", not slow, ", ".join(slow) or "ok"))

    extra = {**DEMO, "extra_field": True, "documents": [{**d, "meta": {"x": 1}} for d in DEMO["documents"]]}
    status, body, _ = post(url, extra)
    results.append(("extra fields are accepted", status == 200 and valid(body, extra), str(status)))

    status, body, took = post(url, PACKET)
    results.append(("a 30-record packet works", status == 200 and valid(body, PACKET), f"{body} {took:.2f}s"))

    with ThreadPoolExecutor(max_workers=20) as pool:
        codes = list(pool.map(lambda _: post(url, DEMO)[0], range(20)))
    results.append(("20 concurrent requests all return 200", all(c == 200 for c in codes), str(codes)))

    for name, ok, detail in results:
        print(f"[{'PASS' if ok else 'FAIL'}] {name}  ({detail})")
    return 0 if all(ok for _, ok, _ in results) else 1


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        raise SystemExit(2)
    raise SystemExit(main(sys.argv[1]))
