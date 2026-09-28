from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import Vehicle, VehicleVariant
from src.models.lead import Lead, LeadVehicle, TestDriveRequest
from src.models.lead_schemas import LeadCreate, LeadStatus, TestDriveCreate
from src.models.session import SessionStateRecord
from src.models.user import User, UserRole


class LeadNotFoundError(LookupError):
    pass


class LeadSessionNotFoundError(LookupError):
    pass


class LeadVehicleNotFoundError(LookupError):
    pass


class LeadService:
    def __init__(self, session: Session):
        self.session = session

    def create(self, payload: LeadCreate) -> Lead:
        if self.session.get(SessionStateRecord, payload.session_id) is None:
            raise LeadSessionNotFoundError(f"session '{payload.session_id}' was not found")

        existing_vehicle_ids = set(
            self.session.scalars(select(Vehicle.id).where(Vehicle.id.in_(payload.interested_vehicle_ids))).all()
        )
        missing = [vehicle_id for vehicle_id in payload.interested_vehicle_ids if vehicle_id not in existing_vehicle_ids]
        if missing:
            raise LeadVehicleNotFoundError(f"vehicles not found: {', '.join(missing)}")

        lead = Lead(
            lead_id=f"lead-{uuid4()}",
            status=LeadStatus.NEW.value,
            consultant_id=self.session.scalar(select(User.id).where(User.role == UserRole.CONSULTANT, User.active.is_(True)).order_by(User.created_at, User.id).limit(1)),
            **payload.model_dump(),
        )
        self.session.add(lead)
        self.session.flush()
        for vehicle_id in set(payload.interested_vehicle_ids):
            self.session.add(LeadVehicle(lead_id=lead.lead_id, vehicle_id=vehicle_id))
        self.session.commit()
        self.session.refresh(lead)
        return lead

    def list(self, status: LeadStatus | None = None, consultant_id: str | None = None) -> list[Lead]:
        query = select(Lead)
        if consultant_id is not None:
            query = query.where(Lead.consultant_id == consultant_id)
        if status is not None:
            query = query.where(Lead.status == status.value)
        query = query.order_by(Lead.created_at.desc(), Lead.lead_id.desc())
        return list(self.session.scalars(query))

    def update_status(self, lead_id: str, status: LeadStatus, consultant_id: str | None = None) -> Lead:
        lead = self.session.get(Lead, lead_id)
        if lead is None or (consultant_id is not None and lead.consultant_id != consultant_id):
            raise LeadNotFoundError(f"lead '{lead_id}' was not found")
        lead.status = status.value
        lead.updated_at = datetime.now(UTC)
        self.session.commit()
        self.session.refresh(lead)
        return lead

    def get_assigned(self, lead_id: str, consultant_id: str) -> Lead:
        lead = self.session.get(Lead, lead_id)
        if lead is None or lead.consultant_id != consultant_id:
            raise LeadNotFoundError(f"lead '{lead_id}' was not found")
        return lead

    def create_test_drive(self, payload: TestDriveCreate) -> TestDriveRequest:
        variant = self.session.get(VehicleVariant, payload.variant_id)
        if variant is None:
            raise LeadVehicleNotFoundError(f"variant '{payload.variant_id}' was not found")
        lead = self.create(LeadCreate(name=payload.name, phone=payload.phone,
            session_id=payload.session_id, interested_vehicle_ids=[variant.vehicle_id]))
        request = TestDriveRequest(id=f"drive-{uuid4()}", lead_id=lead.lead_id,
            variant_id=variant.id, requested_date=payload.requested_date)
        self.session.add(request)
        self.session.commit()
        self.session.refresh(request)
        return request
