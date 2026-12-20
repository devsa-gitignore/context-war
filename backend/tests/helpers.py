from app.engine.extract import extract
from app.engine.question import parse_question
from app.engine.vocabulary import load_vocabulary

DEMO_DOCS = [
    ("D1", "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs."),
    ("D2", "Nexa drive policy (draft): CGPA of at least 7.5."),
    ("D3", "Official transcript, Asha: CGPA 7.2."),
    ("D4", "Message from a senior: Nexa now needs a CGPA of 8.0."),
    ("D5", "Exam cell record, Asha: no active backlogs."),
]
QUESTION = "Does Asha qualify for the Nexa drive?"


def claims_for(docs, question=QUESTION):
    target = parse_question(question)
    ids = {d for d, _ in docs}
    return [extract(d, t, target, load_vocabulary(), ids) for d, t in docs], target


def replace(docs, doc_id, text):
    return [(d, text if d == doc_id else t) for d, t in docs]


def drop(docs, doc_id):
    return [(d, t) for d, t in docs if d != doc_id]
