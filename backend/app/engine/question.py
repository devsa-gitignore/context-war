"""Who and which drive the question asks about, and person-name matching."""
from __future__ import annotations

import re
from dataclasses import replace
from typing import Iterable

from .types import Target

_WORD = r"[A-Z](?:[a-z]+|['’][A-Z][a-z]+)(?:-[A-Z][a-z]+)*"
_PART = rf"(?:{_WORD}|[A-Z]\.?)"
_NAME = rf"{_WORD}(?:[ ]{_PART})?(?:[ ]{_PART})?"
DASH = r"[\-–—]"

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
    "name", "does", "do", "can", "will", "would", "should", "could", "determine", "check", "whether", "if",
    "qualify", "qualifies", "eligibility", "criteria", "system", "return", "treat", "she", "he", "they", "her",
    "his", "be", "allowed", "apply", "appear", "sit", "meet", "meets", "campus", "recruitment", "hiring",
    "reeval", "re-evaluation", "exam cell", "confirms", "confirm", "library", "hostel", "sports", "alumni",
    "training", "cultural", "nil", "none", "zero", "active", "backlog", "backlogs", "revised", "verified",
    "unverified", "registrar", "erratum", "relaxation", "aggregate", "percentage", "marks",
}

_SUBJECT_PATTERNS = (
    rf"(?:^|[,;(]\s*|{DASH}\s*)(?P<n>{_NAME})\s*(?:[:(]|{DASH})",
    rf"(?P<n>{_NAME})['’]s\b",
    rf"\b(?i:student|name)\s*(?i:name)?\s*[:\-–—]?\s*(?P<n>{_NAME})",
    rf"\b(?i:for|of|about|regarding)\s+(?P<n>{_NAME})\s*(?:[:,(.;]|{DASH}|$)",
    rf"\b(?i:for|of|about|regarding|confirms|that)\s+(?P<n>{_NAME})\s+(?:still\s+)?(?:has|had|is|was|holds|cleared|scored|got|secured|meets)\b",
    rf"(?:^|[:,;.]\s*)(?P<n>{_NAME})\s+(?:still\s+)?(?:has|had|is|was|holds|cleared|scored|got|secured|meets)\b",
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


def matches_target(name: str | None, target: Target) -> bool:
    """A record's subject is the target. In strict mode only the exact bare name counts."""
    if target.strict:
        return bool(name) and _tokens(name) == _tokens(target.student or "")
    return same_person(name, target.student)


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
        compatible = [other for other in result if same_person(name, other)]
        if compatible:
            for other in compatible:
                if len(name) > len(other):
                    result[result.index(other)] = name
            continue
        result.append(name)
    return result


def bind_target_name(text: str, target: Target) -> str | None:
    """If the target's first name appears in the text, return it with any surname that follows."""
    if not target.student:
        return None
    first = target.student.split()[0]
    match = re.search(rf"\b{re.escape(first)}\b((?:[ ]{_PART}){{0,2}})", text, re.I)
    if not match:
        return None
    name = first + match.group(1)
    return _clean_name(name) or first


def same_drive(a: str | None, b: str | None) -> bool:
    if not a or not b:
        return False
    ta, tb = _tokens(a), _tokens(b)
    short, long_ = (ta, tb) if len(ta) <= len(tb) else (tb, ta)
    return long_[: len(short)] == short


_QUESTION = re.compile(
    rf"\b(?i:does|is|can|will|should|would|could|has|if|whether)\s+(?P<student>{_NAME})\s+"
    r"(?:\S+\s+){0,2}?(?i:qualify|qualifies|qualified|eligible|apply|sit|meet|meets|appear|allowed|able|be)\b",
)
_DRIVE = re.compile(
    r"\b(?i:for|in|to|of|at)\s+(?i:the\s+)?(?P<drive>[A-Z][\w&.\-]*(?:\s+[A-Z][\w&.\-]*){0,2}?)"
    r"(?=\s+(?i:drive|placement|recruitment|hiring|campus|process|role|internship|interview|test|opening)\b|\s*[?.!,]|\s*$)"
)


def _normalise_caps(question: str) -> str:
    return re.sub(r"\b[A-Z]{3,}\b", lambda m: m.group(0).title() if m.group(0) not in {"CGPA", "GPA", "CSE", "ECE", "IT"} else m.group(0), question)


def parse_question(question: str, known_names: Iterable[str] = (), known_drives: Iterable[str] = ()) -> Target:
    q = _normalise_caps(question)
    known_names = [n for n in known_names if n]
    known_drives = [d for d in known_drives if d]

    student = None
    match = _QUESTION.search(q)
    if match:
        student = _clean_name(match.group("student"))
    if not student:
        for candidate in re.finditer(_NAME, q):
            name = _clean_name(candidate.group(0))
            if not name:
                continue
            if known_drives and any(same_drive(name, d) for d in known_drives):
                continue
            if not known_names or any(same_person(name, k) for k in known_names):
                student = name
                break

    drive = None
    for candidate in _DRIVE.finditer(q):
        value = _clean_name(candidate.group("drive"))
        if not value or (student and same_person(value, student)):
            continue
        drive = value
    if drive is None and known_drives:
        hits = [d for d in known_drives if re.search(rf"\b{re.escape(d)}\b", q, re.I)]
        if hits:
            drive = max(hits, key=len)
    if drive and known_drives:
        exact = [d for d in known_drives if d.casefold() == drive.casefold()]
        if exact:
            drive = exact[0]
    if student and drive and same_person(drive, student):
        drive = None
    return Target(student=student, drive=drive)


def refine_target(target: Target, names: Iterable[str]) -> Target:
    """With a bare first name, use only bare-name records when they exist or when surnames disagree."""
    if not target.student or len(_tokens(target.student)) > 1:
        return target
    first = _tokens(target.student)[0]
    same_first = [n for n in names if n and _tokens(n) and _tokens(n)[0] == first]
    if any(len(_tokens(n)) == 1 for n in same_first):
        return replace(target, strict=True)
    full = [n for n in same_first if len(_tokens(n)) > 1]
    for a in full:
        for b in full:
            if not same_person(a, b):
                return replace(target, strict=True)
    return target
