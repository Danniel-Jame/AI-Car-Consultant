"""Pydantic response schemas for the Part API."""

from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PartFeatureResponse(ORMModel):
    """A feature linked to a part, with per-variant availability."""

    code: str
    name: str
    category: str
    available: bool | None = None
    value: str | None = None
    verification_status: str = "MISSING"


class PartSpecResponse(BaseModel):
    """A fact-table spec linked to a part via related_spec_fields."""

    field: str
    value_numeric: float | None = None
    value_text: str | None = None
    unit: str | None = None
    measurement_standard: str | None = None
    verification_status: str = "verified"


class PartResponse(ORMModel):
    """Full part detail for a specific vehicle context."""

    id: str
    name: str
    display_name_en: str | None = None
    category: str | None = None
    description: str | None = None
    customer_need_tags: list[str] = Field(default_factory=list)
    benefit_tags: list[str] = Field(default_factory=list)
    features: list[PartFeatureResponse] = Field(default_factory=list)
    specs: list[PartSpecResponse] = Field(default_factory=list)


class PartListResponse(BaseModel):
    vehicle_id: str
    parts: list[PartResponse]
