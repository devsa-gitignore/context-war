def test_spec_payload_is_accepted_and_echoes_case_id(client, demo):
    r = client.post("/api/context-war", json=demo)
    assert r.status_code == 200
    body = r.json()
    assert body["case_id"] == "CW-001"
    assert body["decision"] in {"eligible", "ineligible", "insufficient_info"}
    assert 1 <= len(body["evidence"]) <= 5
    assert set(body["evidence"]) <= {"D1", "D2", "D3", "D4", "D5"}


def test_extra_fields_are_ignored(client, demo):
    payload = {**demo, "foo": 1, "documents": [{**d, "meta": {}} for d in demo["documents"]]}
    assert client.post("/api/context-war", json=payload).status_code == 200


def test_non_d_ids_are_echoed_exactly(client, demo):
    payload = {**demo, "documents": [{"id": f"doc-{i}", "text": d["text"]} for i, d in enumerate(demo["documents"])]}
    body = client.post("/api/context-war", json=payload).json()
    assert set(body["evidence"]) <= {f"doc-{i}" for i in range(5)}


def test_trace_endpoint_returns_audit_for_every_document(client, demo):
    body = client.post("/api/context-war/trace", json=demo).json()
    assert [a["id"] for a in body["audit"]] == ["D1", "D2", "D3", "D4", "D5"]


def test_health(client):
    assert client.get("/health").json()["status"] == "ok"


def test_eval_latest_shape(client, tmp_path, monkeypatch):
    from app import main
    monkeypatch.setattr(main, "RESULTS_DIR", tmp_path)
    assert client.get("/api/eval/latest").json() == {"totals": None, "cases": [], "history": []}
    (tmp_path / "latest.json").write_text('{"run_at": "x", "totals": {"cases": 1}, "cases": [{"name": "a"}]}', encoding="utf-8")
    (tmp_path / "history.jsonl").write_text('{"run_at": "x", "mean_score": 100}\n', encoding="utf-8")
    body = client.get("/api/eval/latest").json()
    assert body["totals"] == {"cases": 1} and body["cases"] == [{"name": "a"}] and body["history"] == [{"run_at": "x", "mean_score": 100}]


def test_rules_endpoint(client):
    body = client.get("/api/rules").json()
    assert "cgpa" in body["fields"] and "draft" in body["cues"] and "distilled" in body
