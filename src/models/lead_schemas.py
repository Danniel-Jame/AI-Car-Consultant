from datetime import date, datetime
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class LeadStatus(StrEnum):
    NEW = "new"
    CONTACTED = "contacted"
    QUALIFIED = "qualified"
    CONVERTED = "converted"
    LOST = "lost"
    # Legacy alias: pre-0013 rows used "scheduled" for a qualified/test-drive
    # pipeline stage. It is accepted on input and normalized to QUALIFIED.
    SCHEDULED = "scheduled"


LEAD_TRANSITIONS: dict[str, set[str]] = {
    "new": {"contacted", "lost"},
    "contacted": {"qualified", "lost"},
    "scheduled": {"qualified", "contacted", "lost"},
    "qualified": {"converted", "lost"},
    "converted": set(),
    "lost": set(),
}


def normalize_lead_status(value: str) -> str:
    return "qualified" if value == "scheduled" else value


class TestDriveStatus(StrEnum):
    REQUESTED = "requested"
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


TEST_DRIVE_TRANSITIONS: dict[str, set[str]] = {
    "requested": {"scheduled", "cancelled"},
    "scheduled": {"completed", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
SessionId = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
VehicleId = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class LeadCreate(BaseModel):
    name: Name
    phone: Phone
    session_id: SessionId
    interested_vehicle_ids: list[VehicleId] = Field(min_length=1)
    email: str | None = Field(default=None, max_length=160)
    preferred_contact_time: str | None = Field(default=None, max_length=120)
    idempotency_key: str | None = Field(default=None, max_length=64)

    @model_validator(mode="after")
    def require_unique_vehicle_ids(self):
        if len(self.interested_vehicle_ids) != len(set(self.interested_vehicle_ids)):
            raise ValueError("interested_vehicle_ids must be unique")
        return self


class LeadStatusUpdate(BaseModel):
    status: LeadStatus


class LeadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    lead_id: str
    name: str
    phone: str
    email: str | None = None
    preferred_contact_time: str | None = None
    customer_id: str | None = None
    session_id: str
    interested_vehicle_ids: list[str]
    status: LeadStatus
    created_at: datetime
    updated_at: datetime


class CustomerLeadItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    lead_id: str
    created_at: datetime
    vehicle_ids: list[str] = Field(default_factory=list)
    vehicle_names: list[str] = Field(default_factory=list)
    handoff_status: str = "submitted"
    lead_status: str
    test_drive_status: str | None = None
    next_action: str


class TestDriveCreate(BaseModel):
    name: Name
    phone: Phone
    session_id: SessionId
    variant_id: VehicleId
    requested_date: date
    lead_id: str | None = None
    idempotency_key: str | None = Field(default=None, max_length=64)


class TestDriveStatusUpdate(BaseModel):
    status: TestDriveStatus


class TestDriveResponse(BaseModel):
    id: str
    lead_id: str
    variant_id: str
    requested_date: date
    status: TestDriveStatus = TestDriveStatus.REQUESTED


class ReviewStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    ADJUSTED = "adjusted"
    REJECTED = "rejected"


class ReviewUpdate(BaseModel):
    status: ReviewStatus
    approved_variant_ids: list[VehicleId] = Field(default_factory=list, max_length=3)
    consultant_note: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def require_reason_for_rejection(self):
        if self.status == ReviewStatus.REJECTED and not (self.consultant_note or "").strip():
            raise ValueError("REJECTED requires a reason in consultant_note")
        if self.status == ReviewStatus.ADJUSTED and not (self.consultant_note or "").strip():
            raise ValueError("ADJUSTED requires a rationale in consultant_note")
        return self


class ReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    lead_id: str
    consultant_id: str | None
    ai_variant_ids: list[str]
    ai_recommendations: list[dict]
    approved_variant_ids: list[str]
    status: ReviewStatus
    consultant_note: str | None
    created_at: datetime
    reviewed_at: datetime | None
