"""Typed claims shared by every engine stage."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal, Union

Kind = Literal["policy", "student_record", "correction", "waiver", "pending_notice", "message", "noise"]
Status = Literal["final", "draft", "archived", "unknown"]
Issuer = Literal["official", "informal", "unknown"]
Op = Literal[">=", "<=", "==", "in", "not_in"]
Value = Union[float, str, tuple]


@dataclass(frozen=True)
class Criterion:
    field: str
    op: Op
    value: Value
    source_id: str


@dataclass(frozen=True)
class Fact:
    field: str
    value: Value
    source_id: str


@dataclass
class Claim:
    doc_id: str
    kind: Kind = "noise"
    status: Status = "unknown"
    issuer: Issuer = "unknown"
    student: str | None = None
    drive: str | None = None
    criteria: list[Criterion] = field(default_factory=list)
    facts: list[Fact] = field(default_factory=list)
    pending_fields: list[str] = field(default_factory=list)
    waived_fields: list[str] = field(default_factory=list)
    supersedes: list[str] = field(default_factory=list)
    corrects_fields: list[str] = field(default_factory=list)
    unparsed: list[str] = field(default_factory=list)
    confident: bool = True
    origin: Literal["rules", "llm"] = "rules"
    mentions_target: bool = False
    injection: bool = False
    year: int | None = None
    revision: bool = False


@dataclass(frozen=True)
class Target:
    student: str | None
    drive: str | None
    strict: bool = False


@dataclass
class Verdict:
    decision: str
    evidence: list[str]
    steps: list[str] = field(default_factory=list)
    needs_llm: bool = False
    triggers: list[str] = field(default_factory=list)
    audit_notes: dict[str, tuple[str, str]] = field(default_factory=dict)
