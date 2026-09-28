import argparse
import json
from pathlib import Path

from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.database import get_session_factory
from src.models.catalog import Vehicle
from src.models.lead import Lead, LeadVehicle
from src.models.lead_schemas import LeadStatus, Name, Phone, SessionId, VehicleId
from src.models.session import SessionStateRecord


class LeadSeedItem(BaseModel):
    lead_id: str = Field(min_length=1, max_length=50)
    name: Name
    phone: Phone
    session_id: SessionId
    interested_vehicle_ids: list[VehicleId] = Field(min_length=1)
    status: LeadStatus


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

    created = 0
    updated = 0
    for item in document.leads:
        if session.get(SessionStateRecord, item.session_id) is None:
            session.add(SessionStateRecord(session_id=item.session_id))
            session.flush()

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
        session.flush()
        session.execute(delete(LeadVehicle).where(LeadVehicle.lead_id == item.lead_id))
        for vehicle_id in item.interested_vehicle_ids:
            session.add(LeadVehicle(lead_id=item.lead_id, vehicle_id=vehicle_id))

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
