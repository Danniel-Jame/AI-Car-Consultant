import argparse
import json
import secrets
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.database import get_session_factory
from src.models.catalog import Vehicle, VehicleVariant
from src.models.lead import Lead, LeadVehicle, TestDriveRequest
from src.models.lead_schemas import LeadStatus, Name, Phone, SessionId, TestDriveStatus, VehicleId
from src.models.recommendation_schemas import CustomerProfile
from src.models.session import ConversationMessage, SessionStateRecord
from src.models.user import CustomerProfileRecord, User, UserRole
from src.services.auth import get_password_hash


class LeadSeedTestDrive(BaseModel):
    variant_id: str = Field(min_length=1, max_length=64)
    # Relative to the load date so demo queues never go stale.
    in_days: int = Field(ge=-60, le=60)
    status: TestDriveStatus


class LeadSeedTurn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=2000)


class LeadSeedItem(BaseModel):
    lead_id: str = Field(min_length=1, max_length=50)
    name: Name
    phone: Phone
    session_id: SessionId
    interested_vehicle_ids: list[VehicleId] = Field(min_length=1)
    status: LeadStatus
    # Optional: backdate creation so analytics show a realistic timeline.
    days_ago: int | None = Field(default=None, ge=0, le=365)
    test_drive: LeadSeedTestDrive | None = None
    # Optional needs profile and chat turns shown in the consultant lead view.
    profile: CustomerProfile | None = None
    conversation: list[LeadSeedTurn] = Field(default_factory=list)


def seed_customer_id(lead_id: str) -> str:
    return f"seed-customer-{lead_id}"[:50]


class LeadSeedDocument(BaseModel):
    schema_version: str
    description: str
    leads: list[LeadSeedItem]


def read_lead_seed(path: Path) -> LeadSeedDocument:
    with path.open(encoding="utf-8") as source:
        return LeadSeedDocument.model_validate(json.load(source))


def load_lead_seed(session: Session, document: LeadSeedDocument, *, dry_run: bool = False) -> dict[str, int]:
    requested_vehicle_ids = {
        vehicle_id for lead in document.leads for vehicle_id in lead.interested_vehicle_ids
    }
    existing_vehicle_ids = set(
        session.scalars(select(Vehicle.id).where(Vehicle.id.in_(requested_vehicle_ids))).all()
    )
    missing = sorted(requested_vehicle_ids - existing_vehicle_ids)
    if missing:
        raise ValueError(
            "lead seed references vehicles missing from the catalog: "
            f"{', '.join(missing)}; load the catalog seed first"
        )
    requested_variant_ids = {lead.test_drive.variant_id for lead in document.leads if lead.test_drive}
    existing_variant_ids = set(
        session.scalars(select(VehicleVariant.id).where(VehicleVariant.id.in_(requested_variant_ids))).all()
    )
    missing_variants = sorted(requested_variant_ids - existing_variant_ids)
    if missing_variants:
        raise ValueError(
            "lead seed references variants missing from the catalog: "
            f"{', '.join(missing_variants)}; load the catalog seed first"
        )
    now = datetime.now(UTC)
    today = date.today()
    # Real leads always belong to a signed-in customer; give each synthetic lead
    # its own customer that can never sign in (random, discarded password).
    unusable_hash = get_password_hash(secrets.token_urlsafe(32))

    created = 0
    updated = 0
    for item in document.leads:
        customer_id = seed_customer_id(item.lead_id)
        if session.get(User, customer_id) is None:
            session.add(User(id=customer_id, username=f"{item.lead_id}@seed.p088.local",
                             password_hash=unusable_hash, role=UserRole.CUSTOMER, active=True))
            session.flush()
        record = session.get(SessionStateRecord, item.session_id)
        if record is None:
            record = SessionStateRecord(session_id=item.session_id)
            session.add(record)
        record.user_id = customer_id
        session.flush()
        if item.profile is not None:
            profile = session.get(CustomerProfileRecord, customer_id)
            if profile is None:
                profile = CustomerProfileRecord(user_id=customer_id)
                session.add(profile)
            profile.data = item.profile.model_dump(mode="json", exclude_none=True)
        session.execute(delete(ConversationMessage).where(ConversationMessage.session_id == item.session_id))
        started = now - timedelta(days=item.days_ago or 0, minutes=len(item.conversation) + 5)
        for index, turn in enumerate(item.conversation):
            session.add(ConversationMessage(id=f"seed-{item.lead_id}-{index}"[:50], session_id=item.session_id,
                                            role=turn.role, content=turn.content,
                                            created_at=started + timedelta(minutes=index)))

        lead = session.get(Lead, item.lead_id)
        if lead is None:
            lead = Lead(lead_id=item.lead_id)
            session.add(lead)
            created += 1
        else:
            updated += 1
        lead.name = item.name
        lead.phone = item.phone
        lead.session_id = item.session_id
        lead.interested_vehicle_ids = item.interested_vehicle_ids
        lead.status = item.status.value
        lead.customer_id = customer_id
        if item.days_ago is not None:
            lead.created_at = now - timedelta(days=item.days_ago)
        session.flush()
        session.execute(delete(LeadVehicle).where(LeadVehicle.lead_id == item.lead_id))
        for vehicle_id in item.interested_vehicle_ids:
            session.add(LeadVehicle(lead_id=item.lead_id, vehicle_id=vehicle_id))
        if item.test_drive:
            drive_id = f"td-{item.lead_id}"
            drive = session.get(TestDriveRequest, drive_id)
            if drive is None:
                drive = TestDriveRequest(id=drive_id, lead_id=item.lead_id)
                session.add(drive)
            drive.variant_id = item.test_drive.variant_id
            drive.requested_date = today + timedelta(days=item.test_drive.in_days)
            drive.status = item.test_drive.status.value

    session.flush()
    if dry_run:
        session.rollback()
    else:
        session.commit()
    return {"created": created, "updated": updated, "total": len(document.leads)}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate and load synthetic lead demo data")
    parser.add_argument("--file", type=Path, default=Path("data/leads_seed.json"))
    parser.add_argument("--dry-run", action="store_true", help="validate and roll back all database writes")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    document = read_lead_seed(args.file)
    with get_session_factory()() as session:
        counts = load_lead_seed(session, document, dry_run=args.dry_run)
    print(json.dumps({"dry_run": args.dry_run, **counts}))


if __name__ == "__main__":
    main()
