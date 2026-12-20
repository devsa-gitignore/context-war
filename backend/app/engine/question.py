"""Who and which drive the question asks about, and person-name matching."""
from __future__ import annotations

import re

from .types import Target

_NAME = r"[A-Z][a-z]+(?:[ ](?:[A-Z][a-z]+|[A-Z]\.?))?(?:[ ](?:[A-Z][a-z]+|[A-Z]\.?))?"

STOPWORDS = {
    "official", "exam", "examination", "correction", "student", "record", "records", "message", "placement",
    "policy", "final", "draft", "transcript", "roll", "registrar", "notice", "circular", "drive", "the", "cell",
    "office", "controller", "academic", "section", "dear", "note", "update", "updated", "revised", "erratum",
    "result", "results", "semester", "department", "branch", "batch", "attendance", "cgpa", "gpa", "waiver",
    "memo", "email", "from", "to", "re", "subject", "fwd", "senior", "friend", "rumour", "rumor", "announcement",
    "all", "students", "candidates", "applicants", "company", "recruiter", "registration", "deadline", "hr",
    "this", "that", "please", "ignore", "mark", "eligible", "ineligible", "no", "yes", "per", "as", "with",
    "for", "and", "or", "of", "in", "on", "at", "by", "is", "has", "have", "an", "a", "its", "their",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
    "november", "december", "class", "marksheet", "grade", "card", "pending", "status", "list", "schedule",
}

_SUBJECT_PATTERNS = (
    rf"(?:^|[,;(]\s*)(?P<n>{_NAME})\s*[:\-–]",
    rf"(?P<n>{_NAME})['’]s\b",
    rf"\b(?i:student)\s*(?i:name)?\s*[:\-–]?\s*(?P<n>{_NAME})",
    rf"\b(?i:for|of|about|regarding)\s+(?P<n>{_NAME})\s*(?:[:,(\-–.]|$)",
    rf"\b(?:for|of|about|regarding)\s+(?P<n>{_NAME})\s+(?:has|had|is|was|holds|cleared|scored|got|secured)\b",
    rf"(?:^|[:,;]\s*)(?P<n>{_NAME})\s+(?:has|had|is|was|holds|cleared|scored|got|secured)\b",
)


def _tokens(name: str) -> list[str]:
    return [t.strip(".").casefold() for t in name.split() if t.strip(".")]


def _clean_name(raw: str) -> str | None:
    words = raw.split()
    while words and words[0].strip(".").casefold() in STOPWORDS:
        words = words[1:]
    while words and words[-1].strip(".").casefold() in STOPWORDS:
        words = words[:-1]
    if not words or len(words[0].strip(".")) < 2:
        return None
    return " ".join(words)


def same_person(a: str | None, b: str | None) -> bool:
    if not a or not b:
        return False
    ta, tb = _tokens(a), _tokens(b)
    if not ta or not tb or ta[0] != tb[0]:
        return False
    for x, y in zip(ta[1:], tb[1:]):
        if x == y:
            continue
        if len(x) == 1 and y.startswith(x):
            continue
        if len(y) == 1 and x.startswith(y):
            continue
        return False
    return True


def find_students(text: str) -> list[str]:
    found: list[tuple[int, str]] = []
    for pattern in _SUBJECT_PATTERNS:
        for match in re.finditer(pattern, text, re.M):
            name = _clean_name(match.group("n"))
            if name:
                found.append((match.start("n"), name))
    found.sort()
    result: list[str] = []
    for _, name in found:
        if any(same_person(name, other) for other in result):
            longer = [other for other in result if same_person(name, other)]
            for other in longer:
                if len(name) > len(other):
                    result[result.index(other)] = name
            continue
        result.append(name)
    return result


_QUESTION = re.compile(
    rf"\b(?:does|is|can|will|should|would|could|has)\s+(?P<student>{_NAME})\s+"
    r"(?:\w+\s+){0,2}?(?:qualify|qualifies|qualified|eligible|apply|sit|meet|meets|appear|allowed|able)\b",
    re.I,
)
_DRIVE = re.compile(
    r"\b(?:for|in|to|of)\s+(?:the\s+)?(?P<drive>[A-Z][\w&.\-]*(?:\s+[A-Z][\w&.\-]*){0,2}?)"
    r"(?=\s+(?:drive|placement|recruitment|hiring|campus|process|role|internship|interview|test|opening)\b|\s*[?.!]|\s*$)"
)


def parse_question(question: str) -> Target:
    student = None
    match = _QUESTION.search(question)
    if match:
        student = _clean_name(match.group("student"))
    if not student:
        names = find_students(question)
        student = names[0] if names else None
    drive = None
    for candidate in _DRIVE.finditer(question):
        value = candidate.group("drive").strip()
        if student and same_person(value, student):
            continue
        if value.casefold() in STOPWORDS:
            continue
        drive = value
    return Target(student=student, drive=drive)
