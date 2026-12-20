import time

import pytest

from app.engine import pipeline
from app.engine.guard import guard
from conftest import load_fixture


def test_api_demo_exact(client, demo):
    assert client.post("/api/context-war", json=demo).json() == {
        "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"]}


def test_guard_strips_unknown_and_duplicates():
    assert guard("eligible", ["D1", "D1", "X9"], ["D1", "D2"]) == ("eligible", ["D1"])


def test_guard_empty_becomes_insufficient():
    assert guard("eligible", [], ["D1"]) == ("insufficient_info", ["D1"])


def test_guard_caps_at_five_and_fixes_bad_decision():
    ids = [f"D{i}" for i in range(1, 9)]
    assert guard("maybe", ids, ids) == ("insufficient_info", ids[:5])


def test_internal_error_never_500(client, demo, monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("boom")
    monkeypatch.setattr(pipeline, "solve", boom)
    pipeline.clear_cache()
    r = client.post("/api/context-war", json=demo)
    assert r.status_code == 200
    body = r.json()
    assert body["decision"] == "insufficient_info" and len(body["evidence"]) == 1
    pipeline.clear_cache()


def test_cache_hit_same_result_different_case_id(client, demo):
    pipeline.clear_cache()
    first = client.post("/api/context-war", json=demo).json()
    second = client.post("/api/context-war", json={**demo, "case_id": "CW-XYZ"}).json()
    assert second == {**first, "case_id": "CW-XYZ"}


def test_thirty_document_packet(client):
    packet = load_fixture("full_packet_30.json")
    pipeline.clear_cache()
    started = time.perf_counter()
    body = client.post("/api/context-war/trace", json=packet).json()
    elapsed = time.perf_counter() - started
    assert (body["decision"], body["evidence"]) == ("eligible", ["D1", "D3", "D5"])
    assert body["mode"] == "deterministic"
    assert elapsed < 0.5
    statuses = {a["id"]: a["status"] for a in body["audit"]}
    assert statuses["D2"] == "superseded"
    assert statuses["D4"] == "unverified"
    assert statuses["D6"] == "other_subject"
    assert statuses["D11"] == "unverified"
    assert all(statuses[i] == "cited" for i in ("D1", "D3", "D5"))
