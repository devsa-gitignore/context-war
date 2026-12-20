from app.engine.authority import rank, superseded_ids
from app.engine.resolve import pick_policy, resolve_field
from helpers import DEMO_DOCS, claims_for, drop


def by_id(claims, doc_id):
    return next(c for c in claims if c.doc_id == doc_id)


def test_rank_ladder():
    claims, _ = claims_for(DEMO_DOCS)
    assert rank(by_id(claims, "D4")) == 1
    assert rank(by_id(claims, "D2")) == 2
    assert rank(by_id(claims, "D1")) == 3
    assert rank(by_id(claims, "D3")) == 3


def test_final_beats_draft():
    claims, target = claims_for(DEMO_DOCS)
    pick = pick_policy(claims, target)
    assert pick.policy.doc_id == "D1" and pick.conflict == []
    assert pick.dropped["D2"] == "superseded by D1 (final)"


def test_informal_message_never_sets_policy():
    claims, target = claims_for([("D4", "Message from a senior: Nexa now needs a CGPA of 8.0.")])
    assert pick_policy(claims, target).policy is None


def test_correction_without_id_supersedes_same_field():
    docs = DEMO_DOCS + [("D9", "Correction to Asha's transcript: CGPA is 6.9.")]
    claims, target = claims_for(docs)
    fp = resolve_field("cgpa", claims, target)
    assert (fp.status, fp.value, fp.ids) == ("proven", 6.9, ["D9"])
    assert "D3" in superseded_ids(claims)


def test_correction_with_id_pointer():
    docs = DEMO_DOCS + [("D9", "Official correction to D3: Asha's CGPA is 6.8.")]
    claims, target = claims_for(docs)
    assert resolve_field("cgpa", claims, target).ids == ["D9"]


def test_informal_correction_ignored():
    docs = DEMO_DOCS + [("D9", "Message from a friend: Asha's CGPA was corrected to 7.9.")]
    claims, target = claims_for(docs)
    fp = resolve_field("cgpa", claims, target)
    assert (fp.value, fp.ids) == (7.2, ["D3"])


def test_revised_final_policy_supersedes_named_final():
    docs = DEMO_DOCS + [("D12", "Revised Nexa policy (final), supersedes D1: CGPA of at least 7.5.")]
    claims, target = claims_for(docs)
    pick = pick_policy(claims, target)
    assert pick.policy.doc_id == "D12" and pick.conflict == []


def test_two_finals_conflict():
    docs = DEMO_DOCS + [("D6", "Nexa drive policy (final): CGPA of at least 7.5 and zero active backlogs.")]
    claims, target = claims_for(docs)
    pick = pick_policy(claims, target)
    assert pick.policy is None
    assert sorted(c.doc_id for c in pick.conflict) == ["D1", "D6"]


def test_identical_finals_do_not_conflict():
    docs = DEMO_DOCS + [("D6", "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.")]
    claims, target = claims_for(docs)
    assert pick_policy(claims, target).policy.doc_id == "D1"


def test_older_year_final_loses_to_current_final():
    docs = [("D1", "Nexa drive policy (final, 2023): CGPA of at least 6.0."),
            ("D2", "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.")]
    claims, target = claims_for(docs)
    assert pick_policy(claims, target).policy.doc_id == "D2"


def test_other_drive_policy_ignored():
    docs = [("D1", "Orion drive policy (final): CGPA of at least 6.0."),
            ("D2", "Nexa drive policy (final): CGPA of at least 7.0.")]
    claims, target = claims_for(docs)
    assert pick_policy(claims, target).policy.doc_id == "D2"


def test_equal_rank_fact_conflict():
    docs = DEMO_DOCS + [("D6", "Official transcript, Asha: CGPA 6.8.")]
    claims, target = claims_for(docs)
    fp = resolve_field("cgpa", claims, target)
    assert fp.status == "conflict" and fp.ids == ["D3", "D6"]


def test_same_value_duplicate_is_not_conflict():
    docs = DEMO_DOCS + [("D6", "Registrar record, Asha: CGPA 7.2.")]
    claims, target = claims_for(docs)
    fp = resolve_field("cgpa", claims, target)
    assert fp.status == "proven" and fp.ids == ["D3"]


def test_pending_beats_missing():
    docs = drop(DEMO_DOCS, "D5") + [("D7", "Exam cell: Asha's backlog clearance result is pending.")]
    claims, target = claims_for(docs)
    fp = resolve_field("active_backlogs", claims, target)
    assert (fp.status, fp.ids) == ("pending", ["D7"])


def test_missing_field():
    claims, target = claims_for(drop(DEMO_DOCS, "D5"))
    assert resolve_field("active_backlogs", claims, target).status == "missing"


def test_other_students_facts_ignored():
    claims, target = claims_for([("D3", "Official transcript, Rohan: CGPA 9.1.")])
    assert resolve_field("cgpa", claims, target).status == "missing"


def test_waiver_proves_field():
    docs = DEMO_DOCS + [("D8", "Placement office: active backlog requirement waived for Asha.")]
    claims, target = claims_for(docs)
    fp = resolve_field("active_backlogs", claims, target)
    assert fp.waived_by == "D8"
