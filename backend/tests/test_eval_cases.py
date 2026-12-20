import pytest

from app.contract import CaseRequest
from app.engine import llm, pipeline
from eval.cases_lib import load_cases
from eval.score import case_score

CASES = load_cases()


@pytest.fixture(autouse=True)
def no_llm(monkeypatch):
    monkeypatch.setattr(llm, "load_providers", lambda: [])
    pipeline.clear_cache()


def test_every_case_has_thirty_documents():
    assert len(CASES) == 20
    assert all(len(c["request"]["documents"]) == 30 for c in CASES)


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
async def test_case(case):
    req = CaseRequest.model_validate(case["request"])
    resp = (await pipeline.evaluate_case(req, trace=False)).model_dump()
    ids = [d.id for d in req.documents]
    if "llm" in case["tags"]:
        assert case_score(resp, case["expected"]["decision"], case["expected"]["evidence_sets"], ids) > 0
        return
    assert resp["decision"] == case["expected"]["decision"], resp
    assert case_score(resp, case["expected"]["decision"], case["expected"]["evidence_sets"], ids) == 100, resp
