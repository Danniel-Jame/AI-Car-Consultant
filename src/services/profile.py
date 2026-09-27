"""Durable profile shared by all sessions belonging to a customer."""

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from src.models.recommendation_schemas import CustomerProfile
from src.models.user import CustomerProfileRecord


def merge_profile(previous: CustomerProfile | None, changes: dict) -> CustomerProfile:
    data = previous.model_dump(mode="json") if previous else {}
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
        profile = merge_profile(self.get(user_id), changes)
        record = self.db.get(CustomerProfileRecord, user_id)
        if record is None:
            record = CustomerProfileRecord(user_id=user_id, data=profile.model_dump(mode="json"))
            self.db.add(record)
        else:
            record.data = profile.model_dump(mode="json")
            record.updated_at = datetime.now(UTC)
        self.db.commit()
        return profile
