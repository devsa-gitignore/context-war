import asyncio
import json
import time

import httpx
import pytest

from app.engine import llm, pipeline
from app.engine.types import Target
from app.engine.vocabulary import load_vocabulary
from conftest import load_fixture

TARGET = Target("Asha", "Nexa")
BOOTCAMP = "Nexa drive policy (final): CGPA of at least 7.0; candidates must have completed the aptitude bootcamp."


def provider(name, **extra):
    return {"name": name, "base_url": f"https://{name}.test/v1", "model": "m", "key_env": f"{name.upper()}_KEY",
            "json_mode": True, "enabled": True, "daily_limit": 1000, **extra}


PROVIDERS = [provider(n) for n in ("groq", "gemini", "cerebras", "openrouter", "github", "cloudflare", "mistral", "sambanova", "cohere")]
ENV = {p["key_env"]: "k" for p in PROVIDERS}


def reply(records, tokens=10):
    return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"records": records})}}], "usage": {"total_tokens": tokens}})


POLICY_RECORD = {"id": "D1", "kind": "policy", "status": "final", "issuer": "official", "student": None, "drive": "Nexa",
                 "criteria": [{"field": "cgpa", "op": ">=", "value": 7.0}], "facts": [], "pending_fields": [],
                 "waived_fields": [], "supersedes": [], "corrects_fields": []}


@pytest.fixture(autouse=True)
def fresh_state():
    llm.reset_state()
    pipeline.clear_cache()
    yield
    llm.reset_state()


def handler_by_host(plan):
    async def handle(request):
        action = plan[request.url.host.split(".")[0]]
        return await action(request)
    return httpx.MockTransport(handle)


async def ok(request):
    return reply([POLICY_RECORD])


async def rate_limited(request):
    return httpx.Response(429, headers={"Retry-After": "60"})


async def fail(request):
    return httpx.Response(500)


def slow(seconds, response=ok):
    async def handle(request):
        await asyncio.sleep(seconds)
        return await response(request)
    return handle


def run(plan, docs=(("D1", BOOTCAMP),), budget=7.0, providers=PROVIDERS):
    return asyncio.run(llm.llm_extract(list(docs), TARGET, budget_s=budget, transport=handler_by_host(plan), providers=providers, env=ENV))


def test_grounding_rejects_invented_number():
    raw = {**POLICY_RECORD, "kind": "student_record", "student": "Asha", "criteria": [], "facts": [{"field": "cgpa", "value": 7.5}]}
    assert llm.ground(raw, "Official transcript, Asha: CGPA 7.2.", {"D1"}, load_vocabulary()) is None


def test_grounding_accepts_literal_number():
    raw = {**POLICY_RECORD, "kind": "student_record", "student": "Asha", "criteria": [], "facts": [{"field": "cgpa", "value": 7.2}]}
    claim = llm.ground(raw, "Official transcript, Asha: CGPA 7.2.", {"D1"}, load_vocabulary())
    assert claim.facts[0].value == 7.2 and claim.origin == "llm"


def test_waterfall_skips_429():
    result = run({"groq": rate_limited, "gemini": ok})
    assert result.provider == "gemini" and len(result.attempts) == 2


def test_cooldown_skips_benched_provider():
    calls = []

    async def counting(request):
        calls.append(request.url.host)
        return httpx.Response(429, headers={"Retry-After": "60"}) if request.url.host.startswith("groq") else await ok(request)

    plan = {name["name"]: counting for name in PROVIDERS}
    run(plan)
    run(plan)
    assert sum(1 for host in calls if host.startswith("groq")) == 1


def test_hedge_starts_second_provider_after_hedge_delay():
    hedge = llm._config()["hedge_after_s"]
    started = time.perf_counter()
    result = run({"groq": slow(hedge + 2.0), "gemini": slow(0.3)})
    assert result.provider == "gemini" and time.perf_counter() - started < hedge + 0.8


def test_timeouts_leave_room_for_a_real_answer():
    config = llm._config()
    assert config["attempt_timeout_s"] >= 4.5 and config["hedge_after_s"] >= 2.0


def test_falls_through_all_eight():
    plan = {p["name"]: fail for p in PROVIDERS}
    plan["cohere"] = ok
    assert run(plan).provider == "cohere"


def test_disabled_provider_never_called():
    called = []

    async def tracking(request):
        called.append(request.url.host)
        return await ok(request)

    providers = [provider("groq", enabled=False), provider("gemini")]
    run({"groq": tracking, "gemini": tracking}, providers=providers)
    assert not any(h.startswith("groq") for h in called)


def test_budget_exhausted_returns_empty():
    plan = {p["name"]: slow(5.0) for p in PROVIDERS}
    started = time.perf_counter()
    result = run(plan, budget=1.0)
    assert result.claims == {} and time.perf_counter() - started < 1.3


def test_ungroundable_requirement_stays_insufficient(client, monkeypatch):
    policy = {**POLICY_RECORD, "criteria": [{"field": "cgpa", "op": ">=", "value": 7.0}, {"field": "bootcamp", "op": "==", "value": "done"}]}

    async def answer(request):
        return reply([policy])

    monkeypatch.setattr(llm, "DEFAULT_TRANSPORT", handler_by_host({p["name"]: answer for p in PROVIDERS}))
    monkeypatch.setattr(llm, "load_providers", lambda: PROVIDERS)
    for key, value in ENV.items():
        monkeypatch.setenv(key, value)
    demo = load_fixture("demo.json")
    demo["documents"][0]["text"] = BOOTCAMP
    body = client.post("/api/context-war/trace", json=demo).json()
    assert (body["decision"], body["evidence"]) == ("insufficient_info", ["D1"])
    assert body["llm"]["provider"] == "groq"


def test_no_keys_means_no_http_call(client, monkeypatch):
    def explode(request):
        raise AssertionError("no HTTP call expected")

    monkeypatch.setattr(llm, "DEFAULT_TRANSPORT", httpx.MockTransport(explode))
    for p in llm.load_providers():
        monkeypatch.delenv(p["key_env"], raising=False)
    demo = load_fixture("demo.json")
    demo["documents"][0]["text"] = BOOTCAMP
    body = client.post("/api/context-war/trace", json=demo).json()
    assert body["mode"] == "deterministic" and body["decision"] == "insufficient_info"


def test_grounding_student_surname_must_appear():
    raw = {**POLICY_RECORD, "kind": "student_record", "student": "Asha Kapoor", "criteria": [], "facts": [{"field": "cgpa", "value": 9.0}]}
    claim = llm.ground(raw, "Official transcript — Asha Rao — CGPA 9.0", {"D1"}, load_vocabulary())
    assert claim is None or claim.student != "Asha Kapoor"


def test_grounding_zero_backlog_needs_a_backlog_phrase():
    raw = {**POLICY_RECORD, "kind": "student_record", "student": "Asha", "criteria": [], "facts": [{"field": "active_backlogs", "value": 0}]}
    assert llm.ground(raw, "Exam cell: no information on Asha backlog status yet.", {"D1"}, load_vocabulary()) is None


def test_grounding_official_and_correction_need_cues():
    raw = {**POLICY_RECORD, "kind": "correction", "issuer": "official", "student": "Asha", "criteria": [], "facts": [{"field": "cgpa", "value": 7.2}]}
    claim = llm.ground(raw, "Asha said: CGPA 7.2", {"D1"}, load_vocabulary())
    assert claim.issuer != "official" and claim.kind != "correction"


def test_only_triggered_records_are_sent():
    from app.contract import CaseRequest
    demo = load_fixture("full_packet_30.json")
    demo["documents"][0]["text"] = BOOTCAMP
    claims, target, verdict = pipeline.run_rules(CaseRequest.model_validate(demo))
    assert pipeline.outgoing_ids(claims, target, verdict) == ["D1"]
