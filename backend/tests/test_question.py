from app.engine.question import find_students, parse_question, same_person
from app.engine.types import Target


def test_demo_question():
    assert parse_question("Does Asha qualify for the Nexa drive?") == Target("Asha", "Nexa")


def test_is_eligible_form():
    assert parse_question("Is Rohan Mehta eligible for Orion Labs placement?") == Target("Rohan Mehta", "Orion Labs")


def test_can_apply_form():
    assert parse_question("Can Mira P. apply for the Acme recruitment drive?") == Target("Mira P.", "Acme")


def test_partial_name_matches_and_namesake_is_excluded():
    assert same_person("Asha", "Asha K.")
    assert same_person("Asha K.", "Asha Kapoor")
    assert not same_person("Asha Kapoor", "Asha Rao")
    assert not same_person("Asha", "Rohan")


def test_find_students_in_record():
    assert find_students("Official transcript, Asha: CGPA 7.2.") == ["Asha"]
    assert find_students("Exam cell record for Rohan Mehta: 2 active backlogs.") == ["Rohan Mehta"]
    assert find_students("Correction to Asha's transcript: CGPA is 6.9.") == ["Asha"]
    assert find_students("Student: Rohan Mehta · Roll 21CS104 · CGPA 8.1.") == ["Rohan Mehta"]


def test_find_students_ignores_policy_words():
    assert find_students("Nexa drive policy (final): CGPA of at least 7.0.") == []
