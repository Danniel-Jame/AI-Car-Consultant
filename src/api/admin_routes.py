import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.api.lead_routes import build_lead_context
from src.api.showroom_routes import ShowroomItem
from src.api.showroom_routes import to_item as to_showroom_item
from src.database import get_db
from src.models.admin_schemas import (
    AdminAssetInput,
    AdminAssetItem,
    AdminAssetUpdate,
    AdminColorInput,
    AdminColorItem,
    AdminConsultantItem,
    AdminConsultantUpdate,
    AdminCustomerItem,
    AdminFactInput,
    AdminFactItem,
    AdminLeadAssign,
    AdminLeadItem,
    AdminShowroomUpdate,
    AdminStatsResponse,
    AdminVariantItem,
    AdminVariantUpdate,
    AdminVehicleItem,
    AdminVehicleUpdate,
)
from src.models.catalog import CatalogFact, Source, Vehicle, VehicleAsset, VehicleVariant
from src.models.foundation import Color
from src.models.lead import Lead, LeadHistory, TestDriveRequest
from src.models.lead_schemas import LeadStatusUpdate, TestDriveQueueItem, TestDriveStatus
from src.models.showroom import Showroom
from src.models.user import User, UserRole
from src.services.analytics import system_overview, vehicle_trends
from src.services.auth import require_admin
from src.services.lead import LeadNotFoundError, LeadService, LeadTransitionError, is_closed
from src.services.lead_routing import OPEN_STATUSES, apply_routing, route_lead
from src.services.staff_notifications import lead_areas, notify_assigned, offer_lead, publish_lead

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/stats", response_model=AdminStatsResponse)
def get_stats(db: Session = Depends(get_db)):
    total_vehicles = db.scalar(select(func.count(Vehicle.id))) or 0
    total_variants = db.scalar(select(func.count(VehicleVariant.id))) or 0
    total_assets = db.scalar(select(func.count(VehicleAsset.id))) or 0
    total_colors = db.scalar(select(func.count(Color.id))) or 0
    total_leads = db.scalar(select(func.count(Lead.lead_id))) or 0
    total_test_drives = db.scalar(select(func.count(TestDriveRequest.id))) or 0

    lead_status_counts = db.execute(
        select(Lead.status, func.count(Lead.lead_id)).group_by(Lead.status)
    ).all()
    leads_by_status = {row[0]: row[1] for row in lead_status_counts}

    return AdminStatsResponse(
        total_vehicles=total_vehicles,
        total_variants=total_variants,
        total_assets=total_assets,
        total_colors=total_colors,
        total_leads=total_leads,
        leads_by_status=leads_by_status,
        total_test_drives=total_test_drives,
    )


# === Catalog Management ===

@router.get("/catalog/vehicles", response_model=list[AdminVehicleItem])
def list_admin_vehicles(db: Session = Depends(get_db)):
    vehicles = db.scalars(select(Vehicle).order_by(Vehicle.name)).all()
    items = []
    for v in vehicles:
        variant_count = len(v.variants)
        asset_count = sum(len(var.assets) for var in v.variants)
        color_count = db.scalar(select(func.count(Color.id)).where(Color.vehicle_id == v.id)) or 0
        items.append(
            AdminVehicleItem(
                id=v.id,
                slug=v.slug,
                name=v.name,
                brand=v.brand,
                generation=v.generation,
                body_type=v.body_type,
                market=v.market,
                description=v.description,
                active=v.active,
                lifecycle_status=v.lifecycle_status,
                variant_count=variant_count,
                asset_count=asset_count,
                color_count=color_count,
            )
        )
    return items


@router.patch("/catalog/vehicles/{vehicle_id}", response_model=AdminVehicleItem)
def update_vehicle(vehicle_id: str, payload: AdminVehicleUpdate, db: Session = Depends(get_db)):
    vehicle = db.get(Vehicle, vehicle_id)
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    if payload.name is not None:
        vehicle.name = payload.name
    if payload.body_type is not None:
        vehicle.body_type = payload.body_type
    if payload.generation is not None:
        vehicle.generation = payload.generation
    if payload.active is not None:
        vehicle.active = payload.active
    if payload.description is not None:
        vehicle.description = payload.description
    if payload.lifecycle_status is not None:
        vehicle.lifecycle_status = payload.lifecycle_status

    db.commit()
    db.refresh(vehicle)

    variant_count = len(vehicle.variants)
    asset_count = sum(len(var.assets) for var in vehicle.variants)
    color_count = db.scalar(select(func.count(Color.id)).where(Color.vehicle_id == vehicle.id)) or 0

    return AdminVehicleItem(
        id=vehicle.id,
        slug=vehicle.slug,
        name=vehicle.name,
        brand=vehicle.brand,
        generation=vehicle.generation,
        body_type=vehicle.body_type,
        market=vehicle.market,
        description=vehicle.description,
        active=vehicle.active,
        lifecycle_status=vehicle.lifecycle_status,
        variant_count=variant_count,
        asset_count=asset_count,
        color_count=color_count,
    )


@router.get("/catalog/vehicles/{vehicle_id}/variants", response_model=list[AdminVariantItem])
def list_vehicle_variants(vehicle_id: str, db: Session = Depends(get_db)):
    vehicle = db.get(Vehicle, vehicle_id)
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    items = []
    for var in vehicle.variants:
        items.append(
            AdminVariantItem(
                id=var.id,
                vehicle_id=var.vehicle_id,
                slug=var.slug,
                name=var.name,
                price_vnd=var.price_vnd,
                seat_count=var.seat_count,
                range_km=var.range_km,
                battery_kwh=float(var.battery_kwh) if var.battery_kwh is not None else None,
                active=var.active,
                spec_groups=var.spec_groups or [],
                asset_count=len(var.assets),
                fact_count=len(var.facts),
            )
        )
    return items


@router.patch("/catalog/variants/{variant_id}", response_model=AdminVariantItem)
def update_variant(variant_id: str, payload: AdminVariantUpdate, db: Session = Depends(get_db)):
    variant = db.get(VehicleVariant, variant_id)
    if not variant:
        raise HTTPException(status_code=404, detail="Variant not found")

    if payload.name is not None:
        variant.name = payload.name
    if payload.price_vnd is not None:
        variant.price_vnd = payload.price_vnd
    if payload.seat_count is not None:
        variant.seat_count = payload.seat_count
    if payload.range_km is not None:
        variant.range_km = payload.range_km
    if payload.battery_kwh is not None:
        variant.battery_kwh = payload.battery_kwh
    if payload.active is not None:
        variant.active = payload.active

    db.commit()
    db.refresh(variant)

    return AdminVariantItem(
        id=variant.id,
        vehicle_id=variant.vehicle_id,
        slug=variant.slug,
        name=variant.name,
        price_vnd=variant.price_vnd,
        seat_count=variant.seat_count,
        range_km=variant.range_km,
        battery_kwh=float(variant.battery_kwh) if variant.battery_kwh is not None else None,
        active=variant.active,
        spec_groups=variant.spec_groups or [],
        asset_count=len(variant.assets),
        fact_count=len(variant.facts),
    )


# === Technical Facts Management ===

@router.get("/catalog/variants/{variant_id}/facts", response_model=list[AdminFactItem])
def list_variant_facts(variant_id: str, db: Session = Depends(get_db)):
    variant = db.get(VehicleVariant, variant_id)
    if not variant:
        raise HTTPException(status_code=404, detail="Variant not found")
    return [
        AdminFactItem(
            id=f.id,
            vehicle_variant_id=f.vehicle_variant_id,
            attribute=f.attribute,
            value_text=f.value_text,
            value_numeric=float(f.value_numeric) if f.value_numeric is not None else None,
            unit=f.unit,
            verification_status=f.verification_status,
            last_verified_at=f.last_verified_at,
        )
        for f in variant.facts
    ]


@router.post("/catalog/variants/{variant_id}/facts", response_model=AdminFactItem)
def save_variant_fact(variant_id: str, payload: AdminFactInput, db: Session = Depends(get_db)):
    variant = db.get(VehicleVariant, variant_id)
    if not variant:
        raise HTTPException(status_code=404, detail="Variant not found")

    now = datetime.now(UTC)
    # Check if a fact for this attribute already exists
    existing = db.scalar(
        select(CatalogFact).where(
            CatalogFact.vehicle_variant_id == variant_id,
            CatalogFact.attribute == payload.attribute,
        )
    )

    if existing:
        existing.value_text = payload.value_text
        existing.value_numeric = payload.value_numeric
        existing.unit = payload.unit
        existing.verification_status = payload.verification_status
        existing.last_verified_at = now
        db.commit()
        db.refresh(existing)
        fact = existing
    else:
        # Ensure a default source exists
        source = db.scalar(select(Source).limit(1))
        source_id = source.id if source else "admin_manual"
        if not source:
            db.add(Source(id=source_id, name="Admin Manual", priority=1))
            db.flush()

        fact = CatalogFact(
            id=f"fact_{variant_id}_{payload.attribute}_{int(now.timestamp())}",
            vehicle_variant_id=variant_id,
            attribute=payload.attribute,
            value_text=payload.value_text,
            value_numeric=payload.value_numeric,
            unit=payload.unit,
            source_id=source_id,
            effective_from=now,
            last_verified_at=now,
            verification_status=payload.verification_status,
        )
        db.add(fact)
        db.commit()
        db.refresh(fact)

    return AdminFactItem(
        id=fact.id,
        vehicle_variant_id=fact.vehicle_variant_id,
        attribute=fact.attribute,
        value_text=fact.value_text,
        value_numeric=float(fact.value_numeric) if fact.value_numeric is not None else None,
        unit=fact.unit,
        verification_status=fact.verification_status,
        last_verified_at=fact.last_verified_at,
    )


@router.delete("/catalog/facts/{fact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_fact(fact_id: str, db: Session = Depends(get_db)):
    fact = db.get(CatalogFact, fact_id)
    if not fact:
        raise HTTPException(status_code=404, detail="Fact not found")
    db.delete(fact)
    db.commit()


# === Colors Management ===

@router.get("/catalog/vehicles/{vehicle_id}/colors", response_model=list[AdminColorItem])
def list_vehicle_colors(vehicle_id: str, db: Session = Depends(get_db)):
    vehicle = db.get(Vehicle, vehicle_id)
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    colors = db.scalars(select(Color).where(Color.vehicle_id == vehicle_id).order_by(Color.name)).all()
    return colors


@router.post("/catalog/vehicles/{vehicle_id}/colors", response_model=AdminColorItem)
def save_vehicle_color(vehicle_id: str, payload: AdminColorInput, db: Session = Depends(get_db)):
    vehicle = db.get(Vehicle, vehicle_id)
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    existing = db.get(Color, payload.id)
    if existing:
        existing.name = payload.name
        existing.color_type = payload.color_type
        existing.verification_status = payload.verification_status
        db.commit()
        db.refresh(existing)
        return existing
    else:
        new_color = Color(
            id=payload.id,
            vehicle_id=vehicle_id,
            name=payload.name,
            color_type=payload.color_type,
            verification_status=payload.verification_status,
        )
        db.add(new_color)
        db.commit()
        db.refresh(new_color)
        return new_color


@router.delete("/catalog/colors/{color_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_color(color_id: str, db: Session = Depends(get_db)):
    color = db.get(Color, color_id)
    if not color:
        raise HTTPException(status_code=404, detail="Color not found")
    db.delete(color)
    db.commit()


# === Visual Media Management ===

@router.get("/catalog/variants/{variant_id}/assets", response_model=list[AdminAssetItem])
def list_variant_assets(variant_id: str, db: Session = Depends(get_db)):
    variant = db.get(VehicleVariant, variant_id)
    if not variant:
        raise HTTPException(status_code=404, detail="Variant not found")
    assets = db.scalars(
        select(VehicleAsset)
        .where(VehicleAsset.vehicle_variant_id == variant_id)
        .order_by(VehicleAsset.sort_order, VehicleAsset.id)
    ).all()
    return assets


@router.post("/catalog/variants/{variant_id}/assets", response_model=AdminAssetItem)
def add_variant_asset(variant_id: str, payload: AdminAssetInput, db: Session = Depends(get_db)):
    variant = db.get(VehicleVariant, variant_id)
    if not variant:
        raise HTTPException(status_code=404, detail="Variant not found")

    # If is_primary, clear other primary assets of same variant
    if payload.is_primary:
        for a in variant.assets:
            if a.is_primary and a.asset_type == payload.asset_type:
                a.is_primary = False

    asset = VehicleAsset(
        id=f"asset_{variant_id}_{int(datetime.now(UTC).timestamp())}_{uuid.uuid4().hex[:6]}",
        vehicle_variant_id=variant_id,
        asset_type=payload.asset_type,
        url=payload.url,
        format=payload.format,
        color_code=payload.color_code,
        is_primary=payload.is_primary,
        sort_order=payload.sort_order,
        metadata_json=payload.metadata_json,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


@router.patch("/catalog/assets/{asset_id}", response_model=AdminAssetItem)
def update_asset(asset_id: str, payload: AdminAssetUpdate, db: Session = Depends(get_db)):
    asset = db.get(VehicleAsset, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    if payload.asset_type is not None:
        asset.asset_type = payload.asset_type
    if payload.color_code is not None:
        asset.color_code = payload.color_code if payload.color_code != "" else None
    if payload.sort_order is not None:
        asset.sort_order = payload.sort_order
    if payload.metadata_json is not None:
        asset.metadata_json = payload.metadata_json
    if payload.is_primary is not None:
        if payload.is_primary:
            # Unset other primary of same variant and type
            other_primaries = db.scalars(
                select(VehicleAsset).where(
                    VehicleAsset.vehicle_variant_id == asset.vehicle_variant_id,
                    VehicleAsset.asset_type == asset.asset_type,
                    VehicleAsset.id != asset.id,
                )
            ).all()
            for op in other_primaries:
                op.is_primary = False
        asset.is_primary = payload.is_primary

    db.commit()
    db.refresh(asset)
    return asset


@router.delete("/catalog/assets/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(asset_id: str, db: Session = Depends(get_db)):
    asset = db.get(VehicleAsset, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    db.delete(asset)
    db.commit()


# === Leads & Staff Management ===

def _lead_item(lead: Lead, consultants: dict[str, str], showrooms: dict[str, str],
               area: str | None = None) -> AdminLeadItem:
    return AdminLeadItem(
        lead_id=lead.lead_id,
        name=lead.name,
        phone=lead.phone,
        email=lead.email,
        status=lead.status,
        consultant_id=lead.consultant_id,
        consultant_name=consultants.get(lead.consultant_id) if lead.consultant_id else None,
        interested_vehicle_ids=lead.interested_vehicle_ids or [],
        preferred_contact_time=lead.preferred_contact_time,
        showroom_id=lead.showroom_id,
        showroom_name=showrooms.get(lead.showroom_id) if lead.showroom_id else None,
        area=area,
        assignment_reason=lead.assignment_reason,
        source=lead.source,
        classification=lead.classification,
        test_drive_confirmed=lead.test_drive_confirmed,
        created_at=lead.created_at,
        updated_at=lead.updated_at,
    )


def _name_maps(db: Session) -> tuple[dict[str, str], dict[str, str]]:
    consultants = {u.id: (u.full_name or u.username) for u in db.scalars(
        select(User).where(User.role == UserRole.CONSULTANT))}
    showrooms = {item.id: item.name for item in db.scalars(select(Showroom))}
    return consultants, showrooms


@router.get("/leads", response_model=list[AdminLeadItem])
def list_admin_leads(
    db: Session = Depends(get_db),
    status_filter: Annotated[str | None, Query(alias="status")] = None,
    consultant_filter: Annotated[str | None, Query(alias="consultant_id")] = None,
    showroom_filter: Annotated[str | None, Query(alias="showroom_id")] = None,
):
    query = select(Lead).order_by(Lead.created_at.desc())
    if status_filter:
        query = query.where(Lead.status == status_filter)
    if consultant_filter:
        query = query.where(Lead.consultant_id == consultant_filter)
    if showroom_filter:
        query = query.where(Lead.showroom_id == showroom_filter)
    consultants, showrooms = _name_maps(db)
    leads = list(db.scalars(query))
    areas = lead_areas(db, leads, showrooms)
    return [_lead_item(lead, consultants, showrooms, areas.get(lead.lead_id)) for lead in leads]


@router.get("/leads/{lead_id}/context")
def admin_lead_context(lead_id: str, db: Session = Depends(get_db)):
    """Read-only lead dossier for admins (any consultant's lead)."""
    return build_lead_context(db, LeadService(db), lead_id, None)


@router.patch("/leads/{lead_id}/assign", response_model=AdminLeadItem)
def assign_lead(
    lead_id: str,
    payload: AdminLeadAssign,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    lead = db.get(Lead, lead_id)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if is_closed(lead):
        raise HTTPException(status_code=409, detail="Lead đã đóng, không thể phân công lại.")

    if payload.consultant_id:
        consultant = db.get(User, payload.consultant_id)
        if not consultant or consultant.role != UserRole.CONSULTANT or not consultant.active:
            raise HTTPException(status_code=422, detail="Invalid consultant ID")
        if lead.showroom_id is None and consultant.showroom_id:
            lead.showroom_id = consultant.showroom_id

    previous_status = lead.status
    lead.consultant_id = payload.consultant_id
    lead.assignment_reason = "manual" if payload.consultant_id else None
    lead.assigned_at = datetime.now(UTC) if payload.consultant_id else None
    # Having an owner is what "Đã nhận" means; taking the owner away returns a claimed lead to "Mới".
    if payload.consultant_id and lead.status == "new":
        lead.status = "claimed"
    elif not payload.consultant_id and lead.status == "claimed":
        lead.status = "new"
    if payload.consultant_id:
        notify_assigned(db, lead, payload.consultant_id)

    # Record lead history
    history = LeadHistory(
        id=str(uuid.uuid4()),
        lead_id=lead_id,
        from_status=previous_status,
        to_status=lead.status,
        actor_id=admin_user.id,
    )
    db.add(history)
    db.commit()
    db.refresh(lead)
    publish_lead(db, lead_id)
    consultants, showrooms = _name_maps(db)
    return _lead_item(lead, consultants, showrooms)


@router.post("/leads/{lead_id}/reroute", response_model=AdminLeadItem)
def reroute_lead(lead_id: str, db: Session = Depends(get_db), admin_user: User = Depends(require_admin)):
    """Release the lead and offer it again to its pool (showroom -> city -> global)."""
    lead = db.get(Lead, lead_id)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if is_closed(lead):
        raise HTTPException(status_code=409, detail="Lead đã đóng, không thể phân công lại.")
    city = db.scalar(select(User.city).where(User.id == lead.customer_id)) if lead.customer_id else None
    decision = route_lead(db, showroom_id=lead.showroom_id, city=city)
    apply_routing(lead, decision)
    withdrawn = offer_lead(db, lead, decision)
    db.add(LeadHistory(id=str(uuid.uuid4()), lead_id=lead_id, from_status=lead.status,
                       to_status=lead.status, actor_id=admin_user.id))
    db.commit()
    db.refresh(lead)
    publish_lead(db, lead_id, withdrawn)
    consultants, showrooms = _name_maps(db)
    return _lead_item(lead, consultants, showrooms)


@router.patch("/leads/{lead_id}/status", response_model=AdminLeadItem)
def update_admin_lead_status(lead_id: str, payload: LeadStatusUpdate, db: Session = Depends(get_db),
                             admin_user: User = Depends(require_admin)):
    """Admins may move any lead along the same transitions consultants use."""
    try:
        lead = LeadService(db).update_status(
            lead_id, payload.status, consultant_id=None, actor_id=admin_user.id, classification=payload.classification,
            consultation_note=payload.consultation_note, test_drive_confirmed=payload.test_drive_confirmed)
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lead not found") from exc
    except LeadTransitionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    consultants, showrooms = _name_maps(db)
    return _lead_item(lead, consultants, showrooms)


def _consultant_item(db: Session, user: User, showrooms: dict[str, str]) -> AdminConsultantItem:
    counts = dict(db.execute(select(Lead.status, func.count(Lead.lead_id))
                             .where(Lead.consultant_id == user.id).group_by(Lead.status)).all())
    return AdminConsultantItem(
        id=user.id,
        username=user.username,
        active=user.active,
        assigned_lead_count=sum(counts.values()),
        full_name=user.full_name,
        phone=user.phone,
        email=user.email,
        showroom_id=user.showroom_id,
        showroom_name=showrooms.get(user.showroom_id) if user.showroom_id else None,
        city=user.city,
        open_lead_count=sum(counts.get(key, 0) for key in OPEN_STATUSES),
        completed_lead_count=counts.get("completed", 0) + counts.get("converted", 0),
        last_login_at=user.last_login_at,
    )


@router.get("/consultants", response_model=list[AdminConsultantItem])
def list_admin_consultants(db: Session = Depends(get_db)):
    consultants = db.scalars(
        select(User).where(User.role == UserRole.CONSULTANT).order_by(User.active.desc(), User.username)
    ).all()
    _, showrooms = _name_maps(db)
    return [_consultant_item(db, c, showrooms) for c in consultants]


@router.patch("/consultants/{consultant_id}", response_model=AdminConsultantItem)
def update_admin_consultant(consultant_id: str, payload: AdminConsultantUpdate, db: Session = Depends(get_db)):
    user = db.get(User, consultant_id)
    if user is None or user.role != UserRole.CONSULTANT:
        raise HTTPException(status_code=404, detail="Consultant not found")
    data = payload.model_dump(exclude_unset=True)
    if data.get("showroom_id"):
        showroom = db.get(Showroom, data["showroom_id"])
        if showroom is None:
            raise HTTPException(status_code=422, detail="Unknown showroom")
        user.city = showroom.city
    for key, value in data.items():
        setattr(user, key, value)
    db.commit()
    db.refresh(user)
    _, showrooms = _name_maps(db)
    return _consultant_item(db, user, showrooms)


@router.get("/customers", response_model=list[AdminCustomerItem])
def list_admin_customers(db: Session = Depends(get_db)):
    lead_counts = dict(db.execute(select(Lead.customer_id, func.count(Lead.lead_id))
                                  .where(Lead.customer_id.is_not(None)).group_by(Lead.customer_id)).all())
    customers = db.scalars(select(User).where(User.role == UserRole.CUSTOMER).order_by(User.created_at.desc()))
    return [AdminCustomerItem(id=u.id, username=u.username, full_name=u.full_name, phone=u.phone, email=u.email,
                              city=u.city, active=u.active, lead_count=lead_counts.get(u.id, 0),
                              created_at=u.created_at, last_login_at=u.last_login_at) for u in customers]


@router.get("/showrooms", response_model=list[ShowroomItem])
def list_admin_showrooms(db: Session = Depends(get_db)):
    return [to_showroom_item(item) for item in db.scalars(select(Showroom).order_by(Showroom.city, Showroom.name))]


@router.patch("/showrooms/{showroom_id}", response_model=ShowroomItem)
def update_admin_showroom(showroom_id: str, payload: AdminShowroomUpdate, db: Session = Depends(get_db)):
    showroom = db.get(Showroom, showroom_id)
    if showroom is None:
        raise HTTPException(status_code=404, detail="Showroom not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(showroom, key, value)
    db.commit()
    db.refresh(showroom)
    return to_showroom_item(showroom)


@router.get("/test-drives", response_model=list[TestDriveQueueItem])
def list_admin_test_drives(db: Session = Depends(get_db),
                           drive_status: Annotated[TestDriveStatus | None, Query(alias="status")] = None):
    statuses = [drive_status.value] if drive_status else [s.value for s in TestDriveStatus]
    return [TestDriveQueueItem.model_validate(item) for item in LeadService(db).pending_test_drives(None, statuses)]


@router.get("/analytics/overview")
def admin_analytics(db: Session = Depends(get_db), days: int = Query(30, ge=7, le=90)) -> dict:
    """System-wide funnel, per-showroom and per-consultant performance, daily trend."""
    return system_overview(db, days=days)


@router.get("/analytics/vehicles")
def admin_vehicle_trends(db: Session = Depends(get_db), days: int = Query(30, ge=7, le=90)) -> dict:
    """Per-model leads, test drives and conversions: this period against the previous one."""
    return vehicle_trends(db, days=days)
