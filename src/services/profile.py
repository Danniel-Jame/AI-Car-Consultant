"""Durable profile shared by all sessions belonging to a customer."""

from datetime import UTC, datetime

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from src.models.recommendation_schemas import CustomerProfile
from src.models.session import SessionStateRecord, SessionVariant
from src.models.user import CustomerProfileRecord


def merge_profile(previous: CustomerProfile | None, changes: dict) -> CustomerProfile:
    data = previous.model_dump(mode="json") if previous else {}
    if "seat_count" in changes and changes["seat_count"] is not None:
        if "family_size" not in changes:
            data["family_size"] = changes["seat_count"]
    elif "family_size" in changes and changes["family_size"] is not None:
        if "seat_count" not in changes:
            data["seat_count"] = changes["family_size"]
    for key in CustomerProfile.model_fields:
        if key in changes and changes[key] is not None:
            data[key] = changes[key]
    return CustomerProfile.model_validate(data)


class ProfileService:
    def __init__(self, db: Session):
        self.db = db

    def get(self, user_id: str) -> CustomerProfile:
        record = self.db.get(CustomerProfileRecord, user_id)
        return CustomerProfile.model_validate(record.data if record else {})

    def update(self, user_id: str, changes: dict) -> CustomerProfile:
        previous = self.get(user_id)
        profile = merge_profile(previous, changes)
        record = self.db.get(CustomerProfileRecord, user_id)
        if record is None:
            record = CustomerProfileRecord(user_id=user_id, data=profile.model_dump(mode="json"))
            self.db.add(record)
        else:
            record.data = profile.model_dump(mode="json")
            record.updated_at = datetime.now(UTC)
        if profile != previous:
            session_ids = select(SessionStateRecord.session_id).where(SessionStateRecord.user_id == user_id)
            self.db.execute(delete(SessionVariant).where(SessionVariant.session_id.in_(session_ids),
                                                         SessionVariant.role == "recommended"))
            self.db.execute(update(SessionStateRecord).where(SessionStateRecord.user_id == user_id).values(
                customer_profile=profile.model_dump(mode="json"),
                recommended_variant_ids=[], recommendation_snapshot=[]))
        self.db.commit()
        return profile

    def reset(self, user_id: str) -> CustomerProfile:
        empty = CustomerProfile()
        record = self.db.get(CustomerProfileRecord, user_id)
        if record is not None:
            record.data = empty.model_dump(mode="json")
            record.updated_at = datetime.now(UTC)
        session_ids = select(SessionStateRecord.session_id).where(SessionStateRecord.user_id == user_id)
        self.db.execute(delete(SessionVariant).where(SessionVariant.session_id.in_(session_ids)))
        self.db.execute(update(SessionStateRecord).where(SessionStateRecord.user_id == user_id).values(
            customer_profile=empty.model_dump(mode="json"),
            recommended_variant_ids=[],
            recommendation_snapshot=[]
        ))
        self.db.commit()
        return empty
