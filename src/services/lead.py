from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import Vehicle, VehicleVariant
from src.models.foundation import Color, ColorVariant
from src.models.lead import Lead, LeadHistory, LeadRecommendationReview, LeadVehicle, TestDriveRequest
from src.models.lead_schemas import (
    LEAD_TRANSITIONS,
    LEGACY_STATUS_MAP,
    TEST_DRIVE_TRANSITIONS,
    LeadCreate,
    LeadStatus,
    ReviewStatus,
    ReviewUpdate,
    TestDriveCreate,
    TestDriveStatus,
    normalize_lead_status,
)
from src.models.session import SessionStateRecord
from src.models.showroom import CITY_LABELS, Showroom
from src.models.user import User, UserRole
from src.services.lead_routing import apply_routing, route_lead
from src.services.staff_notifications import offer_lead, publish_lead


class LeadNotFoundError(LookupError):
    pass


class LeadSessionNotFoundError(LookupError):
    pass


class LeadVehicleNotFoundError(LookupError):
    pass


class LeadReviewError(ValueError):
    pass


CLOSED_STAGES = ("completed", "lost")
# Drives that still need the consultant: a closed lead could never move them again.
OPEN_DRIVE_STATES = (TestDriveStatus.REQUESTED.value, TestDriveStatus.SCHEDULED.value)


def is_closed(lead: Lead) -> bool:
    return normalize_lead_status(lead.status) in CLOSED_STAGES


class LeadTransitionError(ValueError):
    pass


class LeadClosedError(LeadTransitionError):
    """The lead is completed or lost: nothing on it may change any more."""


class LeadShowroomNotFoundError(LookupError):
    pass


class LeadService:
    def __init__(self, session: Session):
        self.session = session

    def _history(self, lead_id: str, from_status: str | None, to_status: str, actor_id: str | None) -> None:
        self.session.add(LeadHistory(id=f"hist-{uuid4()}", lead_id=lead_id,
                                     from_status=from_status, to_status=to_status, actor_id=actor_id))

    def _showroom(self, showroom_id: str | None) -> Showroom | None:
        if not showroom_id:
            return None
        showroom = self.session.get(Showroom, showroom_id)
        if showroom is None or not showroom.active:
            raise LeadShowroomNotFoundError(f"showroom '{showroom_id}' was not found")
        return showroom

    def create(self, payload: LeadCreate, customer_id: str | None = None) -> Lead:
        self._showroom(payload.showroom_id)
        conversation = self.session.get(SessionStateRecord, payload.session_id)
        if conversation is None:
            raise LeadSessionNotFoundError(f"session '{payload.session_id}' was not found")

        existing_vehicle_ids = set(
            self.session.scalars(select(Vehicle.id).where(Vehicle.id.in_(payload.interested_vehicle_ids))).all()
        )
        missing = [vehicle_id for vehicle_id in payload.interested_vehicle_ids if vehicle_id not in existing_vehicle_ids]
        if missing:
            raise LeadVehicleNotFoundError(f"vehicles not found: {', '.join(missing)}")

        owner_id = customer_id or conversation.user_id
        # Idempotency: explicit client key wins (scoped to customer).
        if payload.idempotency_key and owner_id:
            keyed = self.session.scalar(select(Lead).where(
                Lead.customer_id == owner_id, Lead.idempotency_key == payload.idempotency_key))
            if keyed is not None:
                return keyed
        # Legacy dedup: same session + contact + vehicle set returns the lead,
        # unless that lead is closed: a closed lead is final, so this is a new request.
        existing = self.session.scalars(select(Lead).where(
            Lead.session_id == payload.session_id,
            Lead.name == payload.name,
            Lead.phone == payload.phone,
        )).all()
        for lead in existing:
            if is_closed(lead):
                continue
            if set(lead.interested_vehicle_ids) == set(payload.interested_vehicle_ids):
                # Attach idempotency key on first reuse so retries converge.
                if payload.idempotency_key and not lead.idempotency_key:
                    lead.idempotency_key = payload.idempotency_key
                    if owner_id and not lead.customer_id:
                        lead.customer_id = owner_id
                    self.session.commit()
                    self.session.refresh(lead)
                return lead

        data = payload.model_dump()
        data.pop("idempotency_key", None)
        variant_id = data.pop("variant_id", None)
        note = (data.pop("note", None) or "").strip() or None
        if variant_id:
            variant = self.session.get(VehicleVariant, variant_id)
            if variant is None or variant.vehicle_id not in payload.interested_vehicle_ids:
                raise LeadVehicleNotFoundError(f"variant '{variant_id}' does not belong to the selected vehicle")
        city = data.pop("city", None)
        if city is None and owner_id:
            city = self.session.scalar(select(User.city).where(User.id == owner_id))
        data["source"] = data.get("source") or "contact"
        lead = Lead(
            lead_id=f"lead-{uuid4()}",
            status=LeadStatus.NEW.value,
            customer_id=owner_id,
            idempotency_key=payload.idempotency_key,
            handoff_context={
                "recommended_variant_ids": list(conversation.recommended_variant_ids or []),
                "compare_variant_ids": list(conversation.compare_variant_ids or []),
                "tco_context": conversation.tco_context,
                "agent_stage": conversation.agent_stage,
                **({"customer_variant_id": variant_id} if variant_id else {}),
                **({"customer_note": note} if note else {}),
            },
            **data,
        )
        decision = route_lead(self.session, showroom_id=payload.showroom_id, city=city)
        apply_routing(lead, decision)
        self._remember_city(owner_id, city, lead.showroom_id)
        self.session.add(lead)
        self.session.flush()
        offer_lead(self.session, lead, decision)
        for vehicle_id in set(payload.interested_vehicle_ids):
            self.session.add(LeadVehicle(lead_id=lead.lead_id, vehicle_id=vehicle_id))
        self.session.add(LeadRecommendationReview(
            lead_id=lead.lead_id,
            ai_variant_ids=list(conversation.recommended_variant_ids or []),
            ai_recommendations=list(conversation.recommendation_snapshot or []),
            approved_variant_ids=[],
            status=ReviewStatus.PENDING.value,
        ))
        self._history(lead.lead_id, None, LeadStatus.NEW.value, owner_id)
        try:
            self.session.commit()
        except Exception:
            self.session.rollback()
            # Concurrent double-submit: converge on the existing row.
            if payload.idempotency_key and owner_id:
                keyed = self.session.scalar(select(Lead).where(
                    Lead.customer_id == owner_id, Lead.idempotency_key == payload.idempotency_key))
                if keyed is not None:
                    return keyed
            raise
        self.session.refresh(lead)
        publish_lead(self.session, lead.lead_id)
        return lead

    def _remember_city(self, owner_id: str | None, city: str | None, showroom_id: str | None) -> None:
        """A customer without a saved area keeps the one picked on the form (or its showroom's city).

        The contact data on "Hồ sơ tư vấn" then matches what the customer chose; an area
        already on the account is never overwritten.
        """
        owner = self.session.get(User, owner_id) if owner_id else None
        if owner is None or owner.role != UserRole.CUSTOMER or owner.city:
            return
        if not city and showroom_id:
            showroom = self.session.get(Showroom, showroom_id)
            city = showroom.city if showroom else None
        if city in CITY_LABELS:
            owner.city = city

    def list(self, status: LeadStatus | None = None, consultant_id: str | None = None) -> list[Lead]:
        query = select(Lead)
        if consultant_id is not None:
            query = query.where(Lead.consultant_id == consultant_id)
        if status is not None:
            stage = normalize_lead_status(status.value)
            query = query.where(Lead.status.in_([stage, *(old for old, new in LEGACY_STATUS_MAP.items() if new == stage)]))
        query = query.order_by(Lead.created_at.desc(), Lead.lead_id.desc())
        return list(self.session.scalars(query))

    def update_status(self, lead_id: str, status: LeadStatus, consultant_id: str | None = None,
                      actor_id: str | None = None, *, classification: str | None = None,
                      consultation_note: str | None = None, test_drive_confirmed: bool | None = None) -> Lead:
        """``consultant_id`` scopes the change to that consultant's lead; ``None`` is admin scope.

        Consultation lifecycle: "consulted" needs a classification. Closing
        ("completed" or "lost") is the last step (customer request 2026-10-14): every
        test drive must be completed or cancelled first, "test drive arranged" is read
        from those drives, and a closed lead accepts no further change.
        """
        lead = self.session.get(Lead, lead_id)
        if lead is None or (consultant_id is not None and lead.consultant_id != consultant_id):
            raise LeadNotFoundError(f"lead '{lead_id}' was not found")
        target = normalize_lead_status(status.value)
        current = normalize_lead_status(lead.status)
        if current in CLOSED_STAGES:
            raise LeadClosedError("Lead đã đóng, không thể thay đổi.")
        now = datetime.now(UTC)
        if classification is not None:
            lead.classification = str(classification)
        if consultation_note is not None:
            lead.consultation_note = consultation_note.strip() or None
        if test_drive_confirmed is not None and target not in CLOSED_STAGES:
            lead.test_drive_confirmed = test_drive_confirmed
        if target != current:
            allowed = LEAD_TRANSITIONS.get(current, set())
            if target not in allowed:
                self.session.rollback()
                raise LeadTransitionError(f"Cannot transition lead from {current} to {target}")
            if target in ("claimed", "consulted", "completed") and lead.consultant_id is None:
                self.session.rollback()
                raise LeadTransitionError("Lead must have a consultant before it is worked")
            if target in ("consulted", "completed") and not lead.classification:
                self.session.rollback()
                raise LeadTransitionError("Classify the customer before marking the lead consulted")
            if target in CLOSED_STAGES:
                drives = list(self.session.scalars(select(TestDriveRequest).where(TestDriveRequest.lead_id == lead_id)))
                if any((d.status or TestDriveStatus.REQUESTED.value) in OPEN_DRIVE_STATES for d in drives):
                    self.session.rollback()
                    raise LeadTransitionError(
                        "Còn lịch lái thử chưa xong: đánh dấu hoàn thành hoặc hủy lịch trước khi đóng lead.")
                # Arranged = a drive was confirmed (scheduling sets the flag) or took place.
                lead.test_drive_confirmed = bool(lead.test_drive_confirmed) or any(
                    d.status == TestDriveStatus.COMPLETED.value for d in drives)
            previous = lead.status
            lead.status = target
            if target == "consulted":
                lead.consulted_at = now
            if target in ("completed", "lost"):
                lead.closed_at = now
            self._history(lead_id, previous, target, actor_id or consultant_id)
        lead.updated_at = now
        self.session.commit()
        self.session.refresh(lead)
        # Staff views (admin board, the team's notices) follow status changes live.
        publish_lead(self.session, lead_id)
        return lead

    def get_assigned(self, lead_id: str, consultant_id: str | None) -> Lead:
        """A consultant sees only their leads; ``None`` (admin scope) sees all."""
        lead = self.session.get(Lead, lead_id)
        if lead is None or (consultant_id is not None and lead.consultant_id != consultant_id):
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
        if is_closed(self.session.get(Lead, lead_id)):
            raise LeadReviewError("Lead đã đóng, không thể duyệt đề xuất.")
        if review.status != ReviewStatus.PENDING:
            raise LeadReviewError("Recommendation has already been reviewed")
        if payload.status == ReviewStatus.PENDING:
            raise LeadReviewError("A review decision is required")
        if payload.status == ReviewStatus.REJECTED and not (payload.consultant_note or "").strip():
            raise LeadReviewError("Rejected recommendations require a reason")
        if payload.status == ReviewStatus.ADJUSTED and not (payload.consultant_note or "").strip():
            raise LeadReviewError("Adjusted recommendations require a rationale")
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
        publish_lead(self.session, lead_id)
        return review

    def test_drives_for_lead(self, lead_id: str, consultant_id: str | None) -> list[TestDriveRequest]:
        self.get_assigned(lead_id, consultant_id)
        return list(self.session.scalars(select(TestDriveRequest).where(TestDriveRequest.lead_id == lead_id)))

    def pending_test_drives(self, consultant_id: str | None, statuses: list[str] | None = None) -> list[dict]:
        """Actionable test-drive queue across the consultant's assigned leads.

        Only non-terminal states surface — completed/cancelled are never
        actionable. No state is mutated here.
        """
        wanted = statuses or [TestDriveStatus.REQUESTED.value]
        query = (
            select(TestDriveRequest, Lead, VehicleVariant, Vehicle, Showroom)
            .join(Lead, Lead.lead_id == TestDriveRequest.lead_id)
            .join(VehicleVariant, VehicleVariant.id == TestDriveRequest.variant_id)
            .join(Vehicle, Vehicle.id == VehicleVariant.vehicle_id)
            .outerjoin(Showroom, Showroom.id == TestDriveRequest.showroom_id)
            .where(TestDriveRequest.status.in_(wanted))
            .order_by(TestDriveRequest.requested_date.asc(), TestDriveRequest.created_at.asc())
        )
        if consultant_id is not None:
            query = query.where(Lead.consultant_id == consultant_id)
        rows = self.session.execute(query).all()
        items = []
        for drive, lead, variant, vehicle, showroom in rows:
            prefs = drive.preferences or {}
            items.append({
                "id": drive.id,
                "lead_id": lead.lead_id,
                "customer_name": lead.name,
                "customer_phone": lead.phone,
                "vehicle_id": vehicle.id,
                "vehicle_name": vehicle.name,
                "variant_id": variant.id,
                "variant_name": variant.name,
                "requested_date": drive.requested_date,
                "preferred_location": prefs.get("preferred_location"),
                "preferred_time": prefs.get("preferred_time"),
                "status": drive.status,
                "showroom_id": drive.showroom_id,
                "showroom_name": showroom.name if showroom else None,
            })
        return items

    def list_mine(self, customer_id: str) -> list[Lead]:
        query = select(Lead).where(Lead.customer_id == customer_id).order_by(
            Lead.created_at.desc(), Lead.lead_id.desc())
        owned = list(self.session.scalars(query))
        if owned:
            return owned
        # Fallback for pre-0013 rows whose customer_id was never backfilled:
        # match via sessions owned by this customer.
        session_ids = list(self.session.scalars(
            select(SessionStateRecord.session_id).where(SessionStateRecord.user_id == customer_id)))
        if not session_ids:
            return []
        return list(self.session.scalars(select(Lead).where(Lead.session_id.in_(session_ids)).order_by(
            Lead.created_at.desc(), Lead.lead_id.desc())))

    def lead_history(self, lead_id: str, consultant_id: str | None) -> list[LeadHistory]:
        self.get_assigned(lead_id, consultant_id)
        return list(self.session.scalars(select(LeadHistory).where(LeadHistory.lead_id == lead_id).order_by(
            LeadHistory.created_at, LeadHistory.id)))

    def create_test_drive(self, payload: TestDriveCreate, customer_id: str | None = None) -> TestDriveRequest:
        showroom = self._showroom(payload.showroom_id)
        variant = self.session.get(VehicleVariant, payload.variant_id)
        if variant is None:
            raise LeadVehicleNotFoundError(f"variant '{payload.variant_id}' was not found")
        if payload.exterior_color_id:
            color = self.session.get(Color, payload.exterior_color_id)
            available = self.session.scalar(select(ColorVariant).where(
                ColorVariant.color_id == payload.exterior_color_id,
                ColorVariant.variant_id == variant.id))
            if color is None or color.vehicle_id != variant.vehicle_id or color.color_type != "exterior" or available is None:
                raise LeadVehicleNotFoundError("Exterior color is not available for this variant")
        rerouted: list[tuple[str, str]] | None = None
        lead = self.session.get(Lead, payload.lead_id) if payload.lead_id else None
        if payload.lead_id and (lead is None or lead.session_id != payload.session_id):
            raise LeadNotFoundError("Lead not found for this session")
        # A closed lead is final: a new booking starts a new lead for the team.
        if lead is not None and is_closed(lead):
            lead = None
        if lead is not None:
            if variant.vehicle_id not in lead.interested_vehicle_ids:
                raise LeadVehicleNotFoundError("Variant is not among the lead's vehicle interests")
            if payload.idempotency_key:
                dup = self.session.scalar(select(TestDriveRequest).where(
                    TestDriveRequest.lead_id == lead.lead_id,
                    TestDriveRequest.idempotency_key == payload.idempotency_key))
                if dup is not None:
                    return dup
            # A showroom picked later re-offers a still-unclaimed lead to that showroom's team.
            if (showroom is not None and lead.showroom_id != showroom.id
                    and lead.status == LeadStatus.NEW.value and lead.consultant_id is None):
                lead.showroom_id = showroom.id
                decision = route_lead(self.session, showroom_id=showroom.id)
                apply_routing(lead, decision)
                rerouted = offer_lead(self.session, lead, decision)
        else:
            if payload.idempotency_key:
                dup = self.session.scalar(select(TestDriveRequest).where(
                    TestDriveRequest.idempotency_key == payload.idempotency_key))
                if dup is not None:
                    return dup
            lead = self.create(LeadCreate(name=payload.name, phone=payload.phone,
                session_id=payload.session_id, interested_vehicle_ids=[variant.vehicle_id],
                email=payload.email, showroom_id=payload.showroom_id, source="test_drive",
                preferred_contact_time=payload.preferred_time,
                idempotency_key=payload.idempotency_key), customer_id=customer_id)
        request = TestDriveRequest(id=f"drive-{uuid4()}", lead_id=lead.lead_id,
            variant_id=variant.id, requested_date=payload.requested_date,
            showroom_id=showroom.id if showroom else lead.showroom_id,
            preferences={key: value for key, value in {
                "preferred_location": payload.preferred_location,
                "preferred_time": payload.preferred_time, "note": payload.note,
                "exterior_color_id": payload.exterior_color_id,
            }.items() if value},
            status=TestDriveStatus.REQUESTED.value, idempotency_key=payload.idempotency_key)
        self.session.add(request)
        try:
            self.session.commit()
        except Exception:
            self.session.rollback()
            if payload.idempotency_key:
                dup = self.session.scalar(select(TestDriveRequest).where(
                    TestDriveRequest.idempotency_key == payload.idempotency_key))
                if dup is not None:
                    return dup
            raise
        self.session.refresh(request)
        if rerouted is not None:
            publish_lead(self.session, lead.lead_id, rerouted)
        return request

    def update_test_drive_status(self, drive_id: str, status: TestDriveStatus,
                                 consultant_id: str) -> TestDriveRequest:
        drive = self.session.get(TestDriveRequest, drive_id)
        if drive is None:
            raise LeadNotFoundError(f"test drive '{drive_id}' was not found")
        if is_closed(self.get_assigned(drive.lead_id, consultant_id)):
            raise LeadClosedError("Lead đã đóng, không thể thay đổi lịch lái thử.")
        current = drive.status or TestDriveStatus.REQUESTED.value
        target = status.value
        if target != current:
            allowed = TEST_DRIVE_TRANSITIONS.get(current, set())
            if target not in allowed:
                raise LeadTransitionError(f"Cannot transition test drive from {current} to {target}")
            drive.status = target
        self.session.commit()
        self.session.refresh(drive)
        publish_lead(self.session, drive.lead_id)
        return drive

    def schedule_test_drive(self, drive_id: str, consultant_id: str) -> TestDriveRequest:
        """Confirming a drive records "test drive arranged" on the lead; it never moves the stage."""
        drive = self.update_test_drive_status(drive_id, TestDriveStatus.SCHEDULED, consultant_id)
        lead = self.session.get(Lead, drive.lead_id)
        if lead is not None and lead.test_drive_confirmed is not True:
            lead.test_drive_confirmed = True
            lead.updated_at = datetime.now(UTC)
            self.session.commit()
            self.session.refresh(lead)
            publish_lead(self.session, lead.lead_id)
        return drive
