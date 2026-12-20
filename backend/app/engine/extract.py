"""Rule-based extractor: one record's text to a typed Claim.

Only the record text is used. Everything the rules cannot classify is reported in
``Claim.unparsed`` or ``Claim.confident`` so the pipeline can decide whether the
LLM fallback is worth a call.
"""
from __future__ import annotations

import re

from .question import STOPWORDS, bind_target_name, find_students, same_drive, same_person
from .types import Claim, Criterion, Fact, Target
from .vocabulary import FieldSpec, Vocabulary

NUM = r"(?<![\w.])(\d+(?:\.\d+)?)(?![\w])"
WORD_NUMBERS = {"zero": 0, "no": 0, "nil": 0, "none": 0, "one": 1, "a single": 1, "an": 1, "a": 1, "two": 2, "three": 3, "four": 4, "five": 5}
_WORD_NUM_RE = r"(zero|nil|none|no|one|a single|two|three|four|five|\d+)"

POLICY_WORDS = re.compile(
    r"\b(policy|policies|criteria|criterion|eligibility|eligible|circular|requirements?|requires?|required|must|"
    r"cut-?off|minimum|at least|open to|only|mandatory|needs?|should|allowed|permitted|not more than|at most|maximum)\b",
    re.I,
)
POLICY_NOUNS = re.compile(r"\b(policy|policies|criteria|eligibility|circular|guidelines?|rules?)\b", re.I)
EXPLICIT_POLICY_STATUS = re.compile(r"\((?:final|draft)|\b(?:final|draft)\s+(?:policy|criteria|circular)\b", re.I)
REQUIREMENT_WORDS = re.compile(
    r"\b(must|required|requires?|only|not eligible|ineligible|excluded|should|mandatory|need to|needs to|have to|has to|compulsory)\b",
    re.I,
)
CLAUSE_SIGNAL = re.compile(r"\b(minimum|at least|at most|maximum|must|required|requires?|mandatory|compulsory)\b|%|≥|>=|≤|<=", re.I)
NEGATIVE_ELIGIBILITY = re.compile(r"\b(not eligible|ineligible|cannot apply|can't apply|not allowed|excluded|disqualified|barred|will be rejected)\b", re.I)
GE_WORDS = r"(?:at least|minimum(?: of)?|min\.?|>=|≥|above|or above|or more|or higher|greater than|more than|not less than|no less than|needs?|requires?|required|cut-?off(?: of| is)?|must be|should be|threshold(?: of)?)"
LE_WORDS = r"(?:at most|maximum(?: of)?|max\.?|<=|≤|not more than|no more than|up to|below|less than|fewer than|under)"
POINTER_VERBS = r"(?:replac|supersed|correct|amend|revis|overrid|updat|withdraw|cancel)\w*"
REVISION = re.compile(r"\b(revised|erratum|errata|replaces|supersedes|amended|amendment|correction|corrected|updated criteria|revision)\b", re.I)
YEAR = re.compile(r"\b(20[0-4]\d)\b(?!\s*batch)")
ACRONYM_STOP = {"CGPA", "GPA", "SSC", "HSC", "AM", "PM", "HR", "TPO", "ID", "PDF", "OK", "NA", "TBD", "FAQ", "CC", "AI", "LLM", "SYSTEM"}


def _sentences(text: str) -> list[str]:
    parts = re.split(r";|(?<!\d)[.!?]|[.!?](?!\d)|\n+", text)
    return [p.strip() for p in parts if p and p.strip()]


def _clauses(sentence: str) -> list[str]:
    parts = re.split(r",|\band\b|\bas well as\b|\bplus\b", sentence, flags=re.I)
    return [p.strip() for p in parts if p and p.strip()]


def _in_range(spec: FieldSpec, value: float) -> bool:
    return spec.range is None or spec.range[0] <= value <= spec.range[1]


def _word_number(token: str) -> float | None:
    token = token.casefold().strip()
    if token in WORD_NUMBERS:
        return float(WORD_NUMBERS[token])
    try:
        return float(token)
    except ValueError:
        return None


def _alias_spans(sentence: str, vocab: Vocabulary) -> list[tuple[int, int, str]]:
    spans = []
    for name, spec in vocab.fields.items():
        for m in re.finditer(spec.alias_re, sentence, re.I):
            spans.append((m.start(), m.end(), name))
    return spans


def _bound_number(sentence: str, start: int, end: int, spec: FieldSpec, others: list[tuple[int, int, str]], after_window: int = 40, before_window: int = 22) -> tuple[float, int, int] | None:
    """The number belonging to an alias: prefer one after it, never across another field's alias."""
    def usable(m: re.Match) -> bool:
        value = float(m.group(1))
        if not _in_range(spec, value):
            return False
        return not (re.fullmatch(r"20\d{2}", m.group(1)) and spec.name != "graduation_year")

    def crosses(lo: int, hi: int) -> bool:
        return any(lo <= s < hi or lo < e <= hi for s, e, name in others if name != spec.name)

    for m in re.finditer(NUM, sentence[end:]):
        lo, hi = end + m.start(), end + m.end()
        if m.start() > after_window or crosses(end, lo):
            break
        if usable(m):
            return float(m.group(1)), lo, hi
    best = None
    for m in re.finditer(NUM, sentence[:start]):
        if start - m.end() <= before_window and usable(m) and not crosses(m.end(), start):
            between = sentence[m.end():start]
            if re.search(r"\b(and|but|or)\b", between, re.I):
                continue
            best = (float(m.group(1)), m.start(), m.end())
    return best


# ---------------------------------------------------------------- criteria (policy side)

def _numeric_criteria(sentence: str, spec: FieldSpec, doc_id: str, spans: list) -> list[Criterion]:
    negative = bool(NEGATIVE_ELIGIBILITY.search(sentence))
    for alias in re.finditer(spec.alias_re, sentence, re.I):
        if re.search(r"\b(no|not)\s+(?:minimum|required|cut-?off|requirement)\b", sentence, re.I):
            return []
        hit = _bound_number(sentence, alias.start(), alias.end(), spec, spans)
        if not hit:
            continue
        value, n_start, n_end = hit
        lo, hi = min(alias.start(), n_start), max(alias.end(), n_end)
        context = sentence[max(0, lo - 28): hi + 18]
        if re.search(LE_WORDS, context, re.I):
            op = "<="
        elif re.search(GE_WORDS, context, re.I):
            op = ">="
        else:
            op = spec.default_op
        if negative and op in (">=", "<="):
            op = ">=" if op == "<=" else "<="
        if spec.name == "graduation_year":
            op = "=="
        return [Criterion(spec.name, op, value, doc_id)]
    return []


def _backlog_criteria(sentence: str, spec: FieldSpec, doc_id: str) -> list[Criterion]:
    a = spec.alias_re
    patterns = (
        (rf"\b(?:zero|no|nil|0|without(?: any)?|not have any|free of(?: any)?)\s+(?:active\s+|live\s+|pending\s+|current\s+|standing\s+)?{a}", lambda m: 0.0),
        (rf"{LE_WORDS}\s+{_WORD_NUM_RE}\s+(?:active\s+|live\s+)?{a}", lambda m: _word_number(m.group(1))),
        (rf"{a}\s*(?:allowed|permitted)?\s*(?:[:=]|<=|≤|must be|should be)\s*{_WORD_NUM_RE}\b", lambda m: _word_number(m.group(1))),
        (rf"{_WORD_NUM_RE}\s+(?:active\s+)?{a}\s+(?:allowed|permitted)", lambda m: _word_number(m.group(1))),
    )
    for pattern, value_of in patterns:
        match = re.search(pattern, sentence, re.I)
        if match:
            value = value_of(match)
            if value is not None:
                return [Criterion(spec.name, "<=", float(value), doc_id)]
    if NEGATIVE_ELIGIBILITY.search(sentence) and re.search(rf"\b(?:any|with|having|has|have)\s+(?:an?\s+)?(?:active\s+|live\s+|pending\s+)?{a}", sentence, re.I):
        return [Criterion(spec.name, "<=", 0.0, doc_id)]
    return []


def _acronym_list(fragment: str) -> tuple[str, ...]:
    names = [token for token in re.findall(r"\b[A-Z]{2,6}\b", fragment) if token not in ACRONYM_STOP]
    return tuple(dict.fromkeys(names))


def _branch_criteria(sentence: str, spec: FieldSpec, doc_id: str) -> list[Criterion]:
    if not re.search(rf"{spec.alias_re}|open to|only for|restricted to|limited to", sentence, re.I):
        return []
    names = _acronym_list(sentence)
    if not names:
        return []
    op = "not_in" if re.search(r"\b(not open to|excluding|except|excluded)\b", sentence, re.I) else "in"
    return [Criterion(spec.name, op, names, doc_id)]


def _year_criteria(sentence: str, spec: FieldSpec, doc_id: str) -> list[Criterion]:
    match = re.search(r"\b(20\d{2})\s+(?:batch|pass-?outs?|graduates)|\b(?:batch(?: of)?|graduating(?: in)?|passing out(?: in)?|class of)\s+(20\d{2})\b", sentence, re.I)
    if not match:
        return []
    return [Criterion(spec.name, "==", float(match.group(1) or match.group(2)), doc_id)]


def _offer_criteria(sentence: str, spec: FieldSpec, doc_id: str) -> list[Criterion]:
    if re.search(rf"{spec.alias_re}", sentence, re.I) and re.search(r"\b(not eligible|ineligible|excluded|cannot|can't|not allowed|barred)\b", sentence, re.I):
        return [Criterion(spec.name, "==", "no", doc_id)]
    return []


def _shared_threshold(sentence: str, vocab: Vocabulary, doc_id: str, have: set[str]) -> list[Criterion]:
    """'minimum 60% in 10th and 12th' gives both fields the same threshold."""
    out: list[Criterion] = []
    numeric = [s for s in vocab.fields.values() if s.kind == "number"]
    for first in numeric:
        for second in numeric:
            if first is second or second.name in have:
                continue
            m = re.search(
                rf"{GE_WORDS}?\s*{NUM}\s*(?:%|percent)?\s*(?:marks\s+)?(?:in|for)\s+(?:both\s+)?(?:the\s+)?{first.alias_re}\s*(?:,|and|&)\s*(?:in\s+)?{second.alias_re}",
                sentence, re.I,
            )
            if m and _in_range(second, float(m.group(1))):
                op = "<=" if re.search(LE_WORDS, m.group(0), re.I) else ">="
                out.append(Criterion(second.name, op, float(m.group(1)), doc_id))
                have.add(second.name)
    return out


def _criteria(text: str, vocab: Vocabulary, doc_id: str) -> tuple[list[Criterion], list[str]]:
    criteria: list[Criterion] = []
    unparsed: list[str] = []
    for sentence in _sentences(text):
        spans = _alias_spans(sentence, vocab)
        before = len(criteria)
        for spec in vocab.fields.values():
            if any(c.field == spec.name for c in criteria):
                continue
            if spec.name == "active_backlogs":
                criteria += _backlog_criteria(sentence, spec, doc_id)
            elif spec.name == "branch":
                criteria += _branch_criteria(sentence, spec, doc_id)
            elif spec.name == "graduation_year":
                criteria += _year_criteria(sentence, spec, doc_id)
            elif spec.name == "existing_offer":
                criteria += _offer_criteria(sentence, spec, doc_id)
            else:
                criteria += _numeric_criteria(sentence, spec, doc_id, spans)
        criteria += _shared_threshold(sentence, vocab, doc_id, {c.field for c in criteria})
        if re.search(r"\b(no|not)\s+(?:minimum|required|cut-?off|requirement)\b", sentence, re.I) and spans:
            unparsed.append(sentence)
            continue
        if len(criteria) == before and REQUIREMENT_WORDS.search(sentence):
            unparsed.append(sentence)
            continue
        for clause in _clauses(sentence):
            if CLAUSE_SIGNAL.search(clause) and not _alias_spans(clause, vocab) and not re.search(r"\b(open to|branches?|batch)\b", clause, re.I):
                if not re.fullmatch(r"[^%]*\b20\d{2}\b[^%]*", clause):
                    unparsed.append(clause)
    return criteria, unparsed


# ---------------------------------------------------------------- facts (record side)

def _numeric_fact(text: str, spec: FieldSpec, doc_id: str, vocab: Vocabulary) -> Fact | None:
    spans = _alias_spans(text, vocab)
    for alias in re.finditer(spec.alias_re, text, re.I):
        hit = _bound_number(text, alias.start(), alias.end(), spec, spans, after_window=40, before_window=14)
        if hit:
            return Fact(spec.name, hit[0], doc_id)
    return None


def _backlog_fact(text: str, spec: FieldSpec, doc_id: str) -> Fact | None:
    a = spec.alias_re
    zero = (
        rf"\b(?:no|zero|nil|0|not have any|without any|does not have any|doesn't have any)\s+(?:active\s+|live\s+|pending\s+|current\s+|standing\s+)?{a}",
        rf"\bcleared (?:all|every)\s+(?:(?:of (?:her|his|their)|her|his|their|the|pending|standing|active)\s+){{0,2}}(?:{a}|papers?|subjects?|courses?)",
        rf"{a}\s*(?:[:=\-–—]|status\s*[:=]?)\s*(?:nil|none|0|zero|cleared)\b",
        rf"\bno\s+(?:pending|standing|active)\s+(?:papers?|subjects?|courses?)",
        rf"\ball\s+(?:active\s+)?{a}\s+(?:are\s+|have been\s+)?cleared",
    )
    for pattern in zero:
        if re.search(pattern, text, re.I):
            return Fact(spec.name, 0.0, doc_id)
    counted = (
        rf"\b{_WORD_NUM_RE}\s+(?:active\s+|live\s+|pending\s+|current\s+|standing\s+)?{a}",
        rf"{a}\s*(?:[:=\-–—]|count\s*[:=]?)\s*(\d+)",
        rf"\b(?:has|have|with|holds?)\s+(an?|one|a single)\s+(?:active\s+|live\s+|pending\s+)?{a}",
    )
    for pattern in counted:
        match = re.search(pattern, text, re.I)
        if match:
            value = _word_number(match.group(1))
            if value is not None and _in_range(spec, value):
                return Fact(spec.name, float(value), doc_id)
    return None


def _branch_fact(text: str, spec: FieldSpec, doc_id: str) -> Fact | None:
    match = re.search(rf"{spec.alias_re}\s*(?:is|:|-|–|=)?\s*([A-Z]{{2,6}})\b", text)
    if not match:
        match = re.search(r"\b(?:student of|studies|studying|enrolled in|from (?:the )?)\s*([A-Z]{2,6})\b", text)
    if match and match.group(1) not in ACRONYM_STOP:
        return Fact(spec.name, match.group(1), doc_id)
    return None


def _year_fact(text: str, spec: FieldSpec, doc_id: str) -> Fact | None:
    match = re.search(r"\b(20\d{2})\s+batch\b|\bbatch(?: of)?\s*[:\-]?\s*(20\d{2})\b|\bgraduat\w*\s+(?:in\s+)?(20\d{2})\b", text, re.I)
    if not match:
        return None
    return Fact(spec.name, float(next(g for g in match.groups() if g)), doc_id)


def _offer_fact(text: str, spec: FieldSpec, doc_id: str) -> Fact | None:
    if re.search(r"\b(not (?:yet )?placed|no (?:job )?offers?|unplaced|does not hold an offer)\b", text, re.I):
        return Fact(spec.name, "no", doc_id)
    if re.search(rf"{spec.alias_re}|\b(placed at|accepted an offer|holds? an offer|received an offer)\b", text, re.I):
        return Fact(spec.name, "yes", doc_id)
    return None


def _facts(text: str, vocab: Vocabulary, doc_id: str) -> list[Fact]:
    facts: list[Fact] = []
    for spec in vocab.fields.values():
        if spec.name == "active_backlogs":
            fact = _backlog_fact(text, spec, doc_id)
        elif spec.name == "branch":
            fact = _branch_fact(text, spec, doc_id)
        elif spec.name == "graduation_year":
            fact = _year_fact(text, spec, doc_id)
        elif spec.name == "existing_offer":
            fact = _offer_fact(text, spec, doc_id)
        else:
            fact = _numeric_fact(text, spec, doc_id, vocab)
        if fact:
            facts.append(fact)
    order = {name: i for i, name in enumerate(vocab.fields)}
    positions = {f.field: _first_alias_pos(text, vocab.fields[f.field]) for f in facts}
    facts.sort(key=lambda f: (positions[f.field], order[f.field]))
    return facts


def _first_alias_pos(text: str, spec: FieldSpec) -> int:
    match = re.search(spec.alias_re, text, re.I)
    return match.start() if match else len(text)


# ---------------------------------------------------------------- misc signals

def _mentioned_fields(text: str, vocab: Vocabulary) -> list[str]:
    hits = [(m.start(), name) for name, spec in vocab.fields.items() if (m := re.search(spec.alias_re, text, re.I))]
    return [name for _, name in sorted(hits)]


def _pointers(text: str, all_ids: set[str], self_id: str) -> list[str]:
    found: list[tuple[int, str]] = []
    for doc_id in all_ids:
        if doc_id == self_id:
            continue
        match = re.search(rf"{POINTER_VERBS}\W+(?:[\w()]+\W+){{0,4}}?{re.escape(doc_id)}(?![\w-])", text, re.I)
        if match:
            found.append((match.start(), doc_id))
    return [doc_id for _, doc_id in sorted(found)]


def _drive(text: str, target: Target) -> str | None:
    for match in re.finditer(r"\b([A-Z][\w&.\-]*(?:\s+[A-Z][\w&.\-]*){0,2})\s+(?:(?:final|draft)\s+)?(?:drive|placement|recruitment|hiring|policy|criteria|circular|eligibility)\b", text):
        words = [w for w in match.group(1).split() if w.strip(".").casefold() not in STOPWORDS and w.upper() not in ACRONYM_STOP]
        if words:
            found = " ".join(words)
            if target.drive and same_drive(found, target.drive):
                return target.drive if len(target.drive) >= len(found) else found
            return found
    if target.drive and re.search(rf"\b{re.escape(target.drive.split()[0])}\b", text, re.I):
        return target.drive
    return None


def _status(text: str, vocab: Vocabulary) -> str:
    if re.search(r"\(\s*final\b|\bfinal\s+(?:policy|criteria|circular)\b", text, re.I):
        return "final"
    if vocab.cue("archived", text):
        return "archived"
    if vocab.cue("draft", text):
        return "draft"
    if vocab.cue("final", text):
        return "final"
    return "unknown"


def _issuer(text: str, vocab: Vocabulary) -> str:
    if vocab.cue("informal_issuer", text):
        return "informal"
    if vocab.cue("official_issuer", text):
        return "official"
    return "unknown"


def _pick_student(text: str, target: Target) -> str | None:
    names = find_students(text)
    for name in names:
        if same_person(name, target.student):
            bound = bind_target_name(text, target)
            if bound and same_person(bound, name) and len(bound) > len(name):
                return bound
            return name
    bound = bind_target_name(text, target)
    if bound:
        return bound
    return names[0] if names else None


def _strip_injection(text: str, vocab: Vocabulary) -> tuple[str, bool]:
    sentences = re.split(r"(?<=[.!?])\s+", text)
    kept = [s for s in sentences if not vocab.cue("injection", s)]
    return " ".join(kept).strip(), len(kept) != len(sentences)


def extract(doc_id: str, text: str, target: Target, vocab: Vocabulary, all_ids: set[str]) -> Claim:
    claim = Claim(doc_id=doc_id)
    text, injected = _strip_injection(text, vocab)
    if injected and not re.search(r"\d|\b(no|zero|nil)\b", text):
        claim.kind, claim.issuer, claim.injection = "message", "informal", True
        return claim

    claim.status = _status(text, vocab)
    claim.issuer = _issuer(text, vocab)
    claim.student = _pick_student(text, target)
    claim.drive = _drive(text, target)
    claim.supersedes = _pointers(text, all_ids, doc_id)
    year = YEAR.search(text)
    claim.year = int(year.group(1)) if year else None
    target_first = (target.student or "").split()[0] if target.student else ""
    drive_first = (target.drive or "").split()[0] if target.drive else ""
    claim.mentions_target = bool(
        (target_first and re.search(rf"\b{re.escape(target_first)}\b", text, re.I))
        or (drive_first and re.search(rf"\b{re.escape(drive_first)}\b", text, re.I))
    )

    criteria, unparsed = _criteria(text, vocab, doc_id)
    facts = _facts(text, vocab, doc_id)
    has_student = claim.student is not None
    record_like = has_student and bool(facts) and not EXPLICIT_POLICY_STATUS.search(text)
    looks_like_policy = bool(POLICY_NOUNS.search(text)) or (not has_student and bool(criteria) and bool(POLICY_WORDS.search(text)))
    pending_cue = vocab.cue("pending", text)

    if claim.issuer == "informal":
        claim.kind = "message"
        claim.criteria, claim.facts = criteria, facts
    elif looks_like_policy and (criteria or unparsed) and not record_like and not (has_student and vocab.cue("waiver", text)):
        claim.kind = "policy"
        claim.criteria, claim.unparsed = criteria, unparsed
        claim.student = None
        claim.revision = bool(REVISION.search(text)) or bool(claim.supersedes)
    elif has_student and vocab.cue("waiver", text):
        claim.kind = "waiver"
        claim.waived_fields = _mentioned_fields(text, vocab)
    elif has_student and vocab.cue("correction", text) and facts:
        claim.kind = "correction"
        claim.facts = facts
        claim.corrects_fields = [f.field for f in facts]
    elif has_student and pending_cue and not facts:
        claim.kind = "pending_notice"
        fields = _mentioned_fields(text, vocab)
        if not fields and re.search(r"\b(result|results|marks|grades?|score|sgpa|semester)\b", text, re.I):
            fields = ["cgpa"]
        claim.pending_fields = fields
    elif has_student and facts:
        claim.kind = "student_record"
        claim.facts = facts
    elif has_student and _mentioned_fields(text, vocab):
        claim.kind = "student_record"
        claim.unparsed = [text.strip()]
    else:
        claim.kind = "noise"

    claim.confident = not claim.unparsed and not (claim.kind == "noise" and claim.mentions_target and _mentioned_fields(text, vocab))
    return claim
