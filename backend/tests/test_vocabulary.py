from app.engine.vocabulary import load_vocabulary


def test_vocabulary_loads_all_fields():
    vocab = load_vocabulary()
    assert set(vocab.fields) == {
        "cgpa", "active_backlogs", "tenth_pct", "twelfth_pct",
        "attendance_pct", "branch", "graduation_year", "existing_offer", "aggregate_pct",
    }
    for name in ("final", "draft", "archived", "official_issuer", "informal_issuer",
                 "correction", "waiver", "pending", "injection"):
        assert vocab.cues[name], name


def test_field_specs_have_ranges_and_ops():
    vocab = load_vocabulary()
    assert vocab.fields["cgpa"].range == (0.0, 10.0)
    assert vocab.fields["cgpa"].default_op == ">="
    assert vocab.fields["active_backlogs"].kind == "count"
    assert vocab.fields["branch"].kind == "category"
