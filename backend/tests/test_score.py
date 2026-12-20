from eval.score import case_score

IDS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7"]
EXP = [["D1", "D3", "D5"]]


def test_spec_examples():
    assert case_score({"decision": "eligible", "evidence": ["D1", "D3", "D5"]}, "eligible", EXP, IDS) == 100
    assert case_score({"decision": "eligible", "evidence": ["D1", "D3"]}, "eligible", EXP, IDS) == 88
    assert case_score({"decision": "eligible", "evidence": ["D1", "D3", "D5", "D6", "D7"]}, "eligible", EXP, IDS) == 85


def test_invalid_is_zero():
    assert case_score({"decision": "eligible", "evidence": ["D1", "D1"]}, "eligible", [["D1"]], ["D1"]) == 0
    assert case_score({"decision": "eligible", "evidence": ["X1"]}, "eligible", [["D1"]], ["D1"]) == 0
    assert case_score({"decision": "eligible", "evidence": []}, "eligible", [["D1"]], ["D1"]) == 0
    assert case_score({"decision": "yes", "evidence": ["D1"]}, "eligible", [["D1"]], ["D1"]) == 0


def test_wrong_decision_keeps_evidence_points():
    assert case_score({"decision": "ineligible", "evidence": ["D1", "D3", "D5"]}, "eligible", EXP, IDS) == 60


def test_best_of_accepted_sets():
    assert case_score({"decision": "eligible", "evidence": ["D1", "D4"]}, "eligible", [["D1", "D3"], ["D1", "D4"]], IDS) == 100
