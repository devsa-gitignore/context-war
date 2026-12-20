import json

import pytest

from eval import distill


def log_line(text, rule_kind="noise", llm_kind="pending_notice", llm_status="unknown", llm_issuer="official"):
    return json.dumps({
        "ts": 1, "question_hash": "q", "doc_id": "D9", "text": text,
        "rule_claim": {"kind": rule_kind, "status": "unknown", "issuer": "unknown"},
        "llm_claim": {"kind": llm_kind, "status": llm_status, "issuer": llm_issuer},
        "triggers": [],
    })


@pytest.fixture
def log(tmp_path):
    path = tmp_path / "fallback.jsonl"
    return path


def test_propose_requires_two_examples(log):
    log.write_text(log_line("Exam cell: Asha's marks are not yet uploaded for semester 6.") + "\n", encoding="utf-8")
    assert distill.propose(log) == []


def test_propose_finds_shared_phrase(log):
    log.write_text("\n".join([
        log_line("Exam cell: Asha's marks are not yet uploaded for semester 6."),
        log_line("Registrar: Dev's marks are not yet uploaded, check next week."),
    ]) + "\n", encoding="utf-8")
    proposals = distill.propose(log)
    assert any(p["cue_type"] == "pending" and p["phrase"] == "marks are not yet uploaded" for p in proposals)
    assert all(len(p["examples"]) >= 2 for p in proposals)


def test_propose_rejects_negated_phrase(log):
    log.write_text("\n".join([
        log_line("Exam cell: Asha's result is no longer pending."),
        log_line("Exam cell: Dev's result is no longer pending."),
    ]) + "\n", encoding="utf-8")
    assert not any("no longer" in p["phrase"] for p in distill.propose(log))


def test_promote_reverts_on_regression(tmp_path, monkeypatch):
    patterns = tmp_path / "patterns.json"
    original = distill.CONFIG_PATH.read_bytes()
    patterns.write_bytes(original)
    monkeypatch.setattr(distill, "CONFIG_PATH", patterns)
    accepted = [{"cue_type": "informal_issuer", "phrase": "official transcript", "added": "2026-12-20"}]
    result = distill.promote(accepted, history_path=tmp_path / "history.jsonl")
    assert result["promoted"] is False
    assert result["regressed"]
    assert patterns.read_bytes() == original


def test_promote_keeps_a_harmless_phrase(tmp_path, monkeypatch):
    patterns = tmp_path / "patterns.json"
    patterns.write_bytes(distill.CONFIG_PATH.read_bytes())
    monkeypatch.setattr(distill, "CONFIG_PATH", patterns)
    accepted = [{"cue_type": "pending", "phrase": "marks are not yet uploaded", "added": "2026-12-20"}]
    result = distill.promote(accepted, history_path=tmp_path / "history.jsonl")
    assert result["promoted"] is True
    saved = json.loads(patterns.read_text(encoding="utf-8"))
    assert saved["distilled"][-1]["phrase"] == "marks are not yet uploaded"
    assert (tmp_path / "history.jsonl").read_text(encoding="utf-8").strip()
