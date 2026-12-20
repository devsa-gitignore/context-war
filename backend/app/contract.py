"""Request and response models in the exact format the problem statement fixes."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

Decision = Literal["eligible", "ineligible", "insufficient_info"]


class SpecDocument(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=1, max_length=40)
    text: str = ""

    @field_validator("id", mode="before")
    @classmethod
    def _id_as_string(cls, value: Any) -> str:
        return str(value).strip()

    @field_validator("text", mode="before")
    @classmethod
    def _text_as_string(cls, value: Any) -> str:
        return ("" if value is None else str(value))[:4000]


class CaseRequest(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    case_id: str = ""
    question: str = ""
    documents: list[SpecDocument] = Field(
        min_length=1, max_length=60, validation_alias=AliasChoices("documents", "docs")
    )

    @field_validator("case_id", mode="before")
    @classmethod
    def _case_id_as_string(cls, value: Any) -> str:
        return "" if value is None else str(value)

    @field_validator("question", mode="before")
    @classmethod
    def _question_as_string(cls, value: Any) -> str:
        return ("" if value is None else str(value))[:2000]

    @field_validator("documents", mode="after")
    @classmethod
    def _drop_duplicate_ids(cls, docs: list[SpecDocument]) -> list[SpecDocument]:
        seen: set[str] = set()
        kept: list[SpecDocument] = []
        for doc in docs:
            if doc.id not in seen:
                seen.add(doc.id)
                kept.append(doc)
        return kept


class CaseResponse(BaseModel):
    case_id: str
    decision: Decision
    evidence: list[str]


AuditStatus = Literal["cited", "superseded", "unverified", "not_needed", "other_subject", "noise"]


class DocAudit(BaseModel):
    id: str
    status: AuditStatus
    kind: str
    rank: int
    reason: str
    claims: list[str] = Field(default_factory=list)


class CaseTrace(CaseResponse):
    mode: Literal["deterministic", "llm_assisted", "fallback"]
    latency_ms: int
    llm: dict[str, Any] | None = None
    steps: list[str] = Field(default_factory=list)
    audit: list[DocAudit] = Field(default_factory=list)
    target: dict[str, Any] = Field(default_factory=dict)
