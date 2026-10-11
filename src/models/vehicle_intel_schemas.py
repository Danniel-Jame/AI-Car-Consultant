"""Pydantic contracts for the Vehicle Intelligence namespace.

Deterministic fields (verified facts/features/sources) are always present
and usable even when the AI layer fails — `ai_explanation` is then null.
"""

from pydantic import BaseModel, Field


class ExplainPartRequest(BaseModel):
    vehicle_id: str = Field(min_length=1, max_length=100)
    variant_id: str = Field(min_length=1, max_length=100)
    part_id: str = Field(min_length=1, max_length=100)


class VerifiedFactItem(BaseModel):
    field: str
    value: str | float | None = None
    unit: str | None = None
    measurement_standard: str | None = None


class VerifiedFeatureItem(BaseModel):
    code: str
    name: str
    available: bool
    value: str | None = None


class SourceItem(BaseModel):
    id: str
    name: str


class ExplainPartResponse(BaseModel):
    part_id: str
    title: str
    vehicle_id: str
    vehicle_name: str | None = None
    variant_id: str
    variant_name: str | None = None
    verified_facts: list[VerifiedFactItem] = Field(default_factory=list)
    verified_features: list[VerifiedFeatureItem] = Field(default_factory=list)
    unverified_count: int = 0
    sources: list[SourceItem] = Field(default_factory=list)
    ai_explanation: str | None = None
    ai_model: str | None = None
    cached: bool = False
    suggested_actions: list[str] = Field(default_factory=lambda: ["compare", "ask_more"])


class ComparePartRequest(BaseModel):
    vehicle_id: str = Field(min_length=1, max_length=100)
    variant_id: str = Field(min_length=1, max_length=100)
    part_id: str = Field(min_length=1, max_length=100)
    other_vehicle_id: str = Field(min_length=1, max_length=100)
    other_variant_id: str = Field(min_length=1, max_length=100)


class CompareSide(BaseModel):
    vehicle_id: str
    vehicle_name: str | None = None
    variant_id: str
    variant_name: str | None = None
    verified_facts: list[VerifiedFactItem] = Field(default_factory=list)
    verified_features: list[VerifiedFeatureItem] = Field(default_factory=list)
    unverified_count: int = 0


class ComparePartResponse(BaseModel):
    part_id: str
    title: str
    left: CompareSide
    right: CompareSide
    common_present: list[str] = Field(default_factory=list)
    only_left: list[str] = Field(default_factory=list)
    only_right: list[str] = Field(default_factory=list)
    ai_explanation: str | None = None
    ai_model: str | None = None
    suggested_actions: list[str] = Field(default_factory=lambda: ["ask_more", "open_compare"])


class ExperienceQA(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    answer: str = Field(min_length=1, max_length=2000)


class QueryPartRequest(BaseModel):
    vehicle_id: str = Field(min_length=1, max_length=100)
    variant_id: str = Field(min_length=1, max_length=100)
    part_id: str = Field(min_length=1, max_length=100)
    question: str = Field(min_length=1, max_length=500)
    history: list[ExperienceQA] = Field(default_factory=list, max_length=6)


class QueryPartResponse(ExplainPartResponse):
    answer: str | None = None
