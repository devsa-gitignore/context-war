from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from typing_extensions import Annotated

DocId = Annotated[str, StringConstraints(pattern=r"^D(?:[1-9]|[12][0-9]|30)$")]


class DocumentMeta(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_name: str | None = Field(default=None, max_length=120)
    student_id: str | None = Field(default=None, max_length=80)
    drive: str | None = Field(default=None, max_length=120)
    authority: int | None = Field(default=None, ge=1, le=4)
    document_type: Literal["final", "draft", "archive", "email", "record", "unknown"] = "unknown"
    official: bool = False
    verified: bool = False
    applies_to_all: bool = False
    enabled: bool = True
    source: str | None = Field(default=None, max_length=120)


class Document(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: DocId
    text: str = Field(min_length=1, max_length=3000)
    meta: DocumentMeta = Field(default_factory=DocumentMeta)


class NormRecord(BaseModel):
    document: Document
    authority_rank: int = Field(ge=1, le=4)
    minimum_cgpa: float = Field(ge=0, le=10)


class FactRecord(BaseModel):
    document: Document
    authority_rank: int = Field(ge=1, le=4)
    cgpa: float | None = Field(default=None, ge=0, le=10)
    active_backlogs: bool | None = None

    @model_validator(mode="after")
    def require_typed_fact(self) -> "FactRecord":
        if self.cgpa is None and self.active_backlogs is None:
            raise ValueError("A fact record must contain a CGPA or backlog value")
        return self


class ContextWarRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=2000)
    student_name: str | None = Field(default=None, max_length=120)
    student_ids: list[str] = Field(default_factory=list, max_length=8)
    drive: str | None = Field(default=None, max_length=120)
    docs: list[Document] = Field(min_length=1, max_length=30)

    @model_validator(mode="after")
    def unique_document_ids(self) -> "ContextWarRequest":
        ids = [doc.id for doc in self.docs]
        if len(ids) != len(set(ids)):
            raise ValueError("Document IDs must be unique")
        if len(self.student_ids) != len(set(self.student_ids)):
            raise ValueError("Student IDs must be unique")
        return self


class ContextWarResponse(BaseModel):
    decision: Literal["eligible", "ineligible", "insufficient_info"]
    evidence: list[DocId] = Field(min_length=1, max_length=5)


class DocumentAudit(BaseModel):
    id: DocId
    status: Literal["Cited", "Superseded", "Pruned", "Unverified", "Noise"]
    reason: str
    f1_points_saved: float = 0
    rank: int | None = None
    rule_id: str | None = None


class TraceMeta(BaseModel):
    mode: Literal["deterministic", "hybrid_llm", "offline_fallback"]
    latency_ms: int = Field(ge=0)
    tokens: int = Field(ge=0)
    total_docs: int = Field(ge=1, le=30)
    candidates: int = Field(ge=0, le=30)
    cache_hit: bool = False


class ContextWarTrace(ContextWarResponse):
    meta: TraceMeta
    doc_audit: list[DocumentAudit]
    f1_points_saved: float = Field(ge=0)
    rule_hits: list[str]
