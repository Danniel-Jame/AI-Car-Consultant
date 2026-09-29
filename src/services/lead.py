from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import Vehicle, VehicleVariant
from src.models.lead import Lead, LeadRecommendationReview, LeadVehicle, TestDriveRequest
from src.models.lead_schemas import LeadCreate, LeadStatus, ReviewStatus, ReviewUpdate, TestDriveCreate
from src.models.session import SessionStateRecord
from src.models.user import User, UserRole


class LeadNotFoundError(LookupError):
    pass


class LeadSessionNotFoundError(LookupError):
    pass


class LeadVehicleNotFoundError(LookupError):
    pass


class LeadReviewError(ValueError):
    pass


class LeadService:
    def __init__(self, session: Session):
        self.session = session

    def create(self, payload: LeadCreate) -> Lead:
        conversation = self.session.get(SessionStateRecord, payload.session_id)
        if conversation is None:
            raise LeadSessionNotFoundError(f"session '{payload.session_id}' was not found")

        existing_vehicle_ids = set(
            self.session.scalars(select(Vehicle.id).where(Vehicle.id.in_(payload.interested_vehicle_ids))).all()
        )
        missing = [vehicle_id for vehicle_id in payload.interested_vehicle_ids if vehicle_id not in existing_vehicle_ids]
        if missing:
            raise LeadVehicleNotFoundError(f"vehicles not found: {', '.join(missing)}")

        existing = self.session.scalars(select(Lead).where(
            Lead.session_id == payload.session_id,
            Lead.name == payload.name,
            Lead.phone == payload.phone,
        )).all()
        for lead in existing:
            if set(lead.interested_vehicle_ids) == set(payload.interested_vehicle_ids):
                return lead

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
        self.session.add(LeadRecommendationReview(
            lead_id=lead.lead_id,
            ai_variant_ids=list(conversation.recommended_variant_ids or []),
            ai_recommendations=list(conversation.recommendation_snapshot or []),
            approved_variant_ids=[],
            status=ReviewStatus.PENDING.value,
        ))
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

    def get_review(self, lead_id: str, consultant_id: str) -> LeadRecommendationReview:
        self.get_assigned(lead_id, consultant_id)
        review = self.session.get(LeadRecommendationReview, lead_id)
        if review is None:
            raise LeadNotFoundError(f"review for lead '{lead_id}' was not found")
        return review

    def review(self, lead_id: str, consultant_id: str, payload: ReviewUpdate) -> LeadRecommendationReview:
        review = self.get_review(lead_id, consultant_id)
        if review.status != ReviewStatus.PENDING:
            raise LeadReviewError("Recommendation has already been reviewed")
        if payload.status == ReviewStatus.PENDING:
            raise LeadReviewError("A review decision is required")
        selected = payload.approved_variant_ids
        if payload.status == ReviewStatus.APPROVED:
            if selected and selected != review.ai_variant_ids:
                raise LeadReviewError("Approval must retain the AI recommendation")
            selected = review.ai_variant_ids
        elif payload.status == ReviewStatus.ADJUSTED:
            if not selected or selected == review.ai_variant_ids:
                raise LeadReviewError("Adjustment requires a changed shortlist")
        elif selected:
            raise LeadReviewError("Rejected recommendations cannot have approved variants")
        if payload.status != ReviewStatus.REJECTED and not selected:
            raise LeadReviewError("There is no recommendation to approve")
        if len(selected) > 3 or len(set(selected)) != len(selected):
            raise LeadReviewError("Review requires 1–3 unique variants")
        known = set(self.session.scalars(select(VehicleVariant.id).where(VehicleVariant.id.in_(selected))))
        if known != set(selected):
            raise LeadVehicleNotFoundError("Review contains an unknown variant")
        review.consultant_id = consultant_id
        review.approved_variant_ids = selected
        review.status = payload.status.value
        review.consultant_note = payload.consultant_note
        review.reviewed_at = datetime.now(UTC)
        self.session.commit()
        self.session.refresh(review)
        return review

    def test_drives_for_lead(self, lead_id: str, consultant_id: str) -> list[TestDriveRequest]:
        self.get_assigned(lead_id, consultant_id)
        return list(self.session.scalars(select(TestDriveRequest).where(TestDriveRequest.lead_id == lead_id)))

    def create_test_drive(self, payload: TestDriveCreate) -> TestDriveRequest:
        variant = self.session.get(VehicleVariant, payload.variant_id)
        if variant is None:
            raise LeadVehicleNotFoundError(f"variant '{payload.variant_id}' was not found")
        if payload.lead_id:
            lead = self.session.get(Lead, payload.lead_id)
            if lead is None or lead.session_id != payload.session_id:
                raise LeadNotFoundError("Lead not found for this session")
            if variant.vehicle_id not in lead.interested_vehicle_ids:
                raise LeadVehicleNotFoundError("Variant is not among the lead's vehicle interests")
        else:
            lead = self.create(LeadCreate(name=payload.name, phone=payload.phone,
                session_id=payload.session_id, interested_vehicle_ids=[variant.vehicle_id]))
        request = TestDriveRequest(id=f"drive-{uuid4()}", lead_id=lead.lead_id,
            variant_id=variant.id, requested_date=payload.requested_date)
        self.session.add(request)
        self.session.commit()
        self.session.refresh(request)
        return request
