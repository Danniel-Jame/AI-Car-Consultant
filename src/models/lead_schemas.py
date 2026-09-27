from datetime import date, datetime
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class LeadStatus(StrEnum):
    NEW = "new"
    CONTACTED = "contacted"
    SCHEDULED = "scheduled"


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
SessionId = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
VehicleId = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class LeadCreate(BaseModel):
    name: Name
    phone: Phone
    session_id: SessionId
    interested_vehicle_ids: list[VehicleId] = Field(min_length=1)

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
    session_id: str
    interested_vehicle_ids: list[str]
    status: LeadStatus
    created_at: datetime
    updated_at: datetime


class TestDriveCreate(BaseModel):
    name: Name
    phone: Phone
    session_id: SessionId
    variant_id: VehicleId
    requested_date: date


class TestDriveResponse(BaseModel):
    id: str
    lead_id: str
    variant_id: str
    requested_date: date
