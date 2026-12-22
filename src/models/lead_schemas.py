import re
from datetime import date, datetime, time
from enum import StrEnum
from typing import Annotated
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class LeadStatus(StrEnum):
    """Consultation lifecycle (customer decision 2026-10-14): a lead is a call to
    make, not a sale. Mới → Đã nhận → Đã tư vấn → Hoàn tất; "lost" closes it
    early ("Không liên hệ được")."""

    NEW = "new"
    CLAIMED = "claimed"
    CONSULTED = "consulted"
    COMPLETED = "completed"
    LOST = "lost"
    # Legacy sales-style values: accepted on input, normalized (migration 0019).
    CONTACTED = "contacted"
    QUALIFIED = "qualified"
    SCHEDULED = "scheduled"
    CONVERTED = "converted"


OPEN_LEAD_STATUSES = ("new", "claimed", "consulted")

LEAD_TRANSITIONS: dict[str, set[str]] = {
    # An owner is set by claim / admin assignment, which moves new → claimed.
    "new": {"claimed", "lost"},
    "claimed": {"consulted", "lost"},
    "consulted": {"completed"},
    "completed": set(),
    "lost": set(),
}

LEGACY_STATUS_MAP = {"contacted": "consulted", "qualified": "consulted", "scheduled": "consulted",
                  "converted": "completed"}


def normalize_lead_status(value: str) -> str:
    return LEGACY_STATUS_MAP.get(value, value)


class LeadClassification(StrEnum):
    """How promising the customer is after the consultation call."""

    HOT = "hot"  # Tiềm năng cao
    CONSIDERING = "considering"  # Đang cân nhắc
    NO_NEED = "no_need"  # Chưa có nhu cầu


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


# Normalized contact windows (codes stored, labels rendered by clients).
CONTACT_TIME_SLOTS: dict[str, str] = {
    "morning": "Buổi sáng (8:00–12:00)",
    "afternoon": "Buổi chiều (13:00–17:00)",
    "evening": "Buổi tối (17:00–20:00)",
    "anytime": "Bất kỳ lúc nào trong giờ làm việc",
}
# Test-drive time windows offered by the showroom booking form.
TEST_DRIVE_SLOTS: dict[str, str] = {
    "08:00-10:00": "08:00 – 10:00",
    "10:00-12:00": "10:00 – 12:00",
    "13:30-15:30": "13:30 – 15:30",
    "15:30-17:30": "15:30 – 17:30",
    "18:00-20:00": "18:00 – 20:00",
}

# Where a lead came from (customer request 2026-10-14: AI-made leads must stand out).
# "chat" is reserved for leads the assistant creates inside the conversation;
# a form the customer submits after leaving the chat is "chat_form".
LEAD_SOURCE_AI = "chat"
CUSTOMER_LEAD_SOURCES = ("contact", "chat_form")


def customer_lead_source(value: str | None) -> str:
    """Source a customer may set on POST /leads; older clients still send "chat" for the form."""
    if value == LEAD_SOURCE_AI:
        return "chat_form"
    return value if value in CUSTOMER_LEAD_SOURCES else "contact"


# Booking times are the showroom's wall clock, not the server's.
SHOWROOM_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def showroom_now() -> datetime:
    return datetime.now(SHOWROOM_TZ)


def booking_slot_start(code: str | None) -> time | None:
    """Start of a booking-form slot ("13:30-15:30" -> 13:30); None for free text."""
    if code not in TEST_DRIVE_SLOTS:
        return None
    return time.fromisoformat(code.split("-")[0])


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
    # Routing hints: the showroom the customer chose, else their city.
    showroom_id: str | None = Field(default=None, max_length=50)
    city: str | None = Field(default=None, max_length=20)
    source: str | None = Field(default=None, max_length=20)
    # The trim the customer picked and their free-text note; kept in handoff_context for the consultant.
    variant_id: str | None = Field(default=None, max_length=64)
    note: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def require_unique_vehicle_ids(self):
        if len(self.interested_vehicle_ids) != len(set(self.interested_vehicle_ids)):
            raise ValueError("interested_vehicle_ids must be unique")
        return self


class LeadStatusUpdate(BaseModel):
    """Moving to ``consulted`` needs a classification; ``completed`` needs the
    test-drive decision. Values sent here are stored with the move."""

    status: LeadStatus
    classification: LeadClassification | None = None
    consultation_note: str | None = Field(default=None, max_length=1000)
    test_drive_confirmed: bool | None = None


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
    showroom_id: str | None = None
    consultant_id: str | None = None
    assignment_reason: str | None = None
    source: str | None = None
    classification: str | None = None
    consultation_note: str | None = None
    test_drive_confirmed: bool | None = None
    consulted_at: datetime | None = None
    closed_at: datetime | None = None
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
    showroom_name: str | None = None
    consultant_name: str | None = None
    test_drive_date: date | None = None
    test_drive_time: str | None = None
    source: str | None = None


class TestDriveCreate(BaseModel):
    name: Name
    phone: Phone
    session_id: SessionId
    variant_id: VehicleId
    requested_date: date
    preferred_location: str | None = Field(default=None, max_length=200)
    preferred_time: str | None = Field(default=None, max_length=80)
    note: str | None = Field(default=None, max_length=1000)
    exterior_color_id: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=160)
    # The showroom where the drive happens; the web form requires it.
    showroom_id: str | None = Field(default=None, max_length=50)
    lead_id: str | None = None
    idempotency_key: str | None = Field(default=None, max_length=64)

    @model_validator(mode="after")
    def validate_contact_and_schedule(self):
        name = (self.name or "").strip()
        if not 2 <= len(name) <= 80:
            raise ValueError("name must be 2-80 characters")
        phone = re.sub(r"[\s.\-]", "", self.phone or "")
        if not re.fullmatch(r"(0\d{9}|\+84\d{9})", phone):
            raise ValueError("phone must be a valid Vietnamese mobile number")
        object.__setattr__(self, "phone", phone)
        if self.email is not None:
            email = self.email.strip().lower()
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
                raise ValueError("email must be a valid email address")
            object.__setattr__(self, "email", email)
        now = showroom_now()
        today = now.date()
        if self.requested_date < today:
            raise ValueError("requested_date cannot be in the past")
        start = booking_slot_start(self.preferred_time)
        if self.requested_date == today and start is not None and start <= now.time():
            raise ValueError("preferred_time has already started today; choose a later slot or another day")
        if self.requested_date > date(today.year + 5, today.month, today.day):
            raise ValueError("requested_date is too far in the future")
        return self


class TestDriveStatusUpdate(BaseModel):
    status: TestDriveStatus


class TestDriveQueueItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    lead_id: str
    customer_name: str
    customer_phone: str
    vehicle_id: str
    vehicle_name: str
    variant_id: str
    variant_name: str
    requested_date: date
    preferred_location: str | None = None
    preferred_time: str | None = None
    status: TestDriveStatus = TestDriveStatus.REQUESTED
    showroom_id: str | None = None
    showroom_name: str | None = None


class TestDriveResponse(BaseModel):
    id: str
    lead_id: str
    variant_id: str
    showroom_id: str | None = None
    requested_date: date
    status: TestDriveStatus = TestDriveStatus.REQUESTED
    preferences: dict | None = None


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
