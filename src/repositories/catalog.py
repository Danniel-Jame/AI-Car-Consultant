from sqlalchemy import Select, false, func, or_, select
from sqlalchemy.orm import Session, selectinload

from src.models.catalog import CatalogFact, Feature, VariantFeature, Vehicle, VehicleAsset, VehicleVariant


class CatalogRepository:
    def __init__(self, session: Session):
        self.session = session

    def _vehicle_filter_query(
        self,
        *,
        market: str | None,
        active: bool | None,
        min_seats: int | None,
        max_price: int | None,
        min_range_km: float | None,
        feature: str | None,
        body_type: str | None = None,
        seat_count: int | None = None,
        features: list[str] | None = None,
    ) -> Select:
        variant_conditions = [VehicleVariant.active.is_(active)] if active is not None else []
        if min_seats is not None:
            variant_conditions.append(VehicleVariant.seat_count >= min_seats)
        if seat_count is not None:
            # Exact match: only variants with exactly this seat count qualify.
            # NULL seat counts never match an exact filter.
            variant_conditions.append(VehicleVariant.seat_count == seat_count)
        if max_price is not None:
            variant_conditions.append(VehicleVariant.price_vnd <= max_price)
        if min_range_km is not None:
            variant_conditions.append(VehicleVariant.range_km >= min_range_km)

        query = select(Vehicle).outerjoin(Vehicle.variants).where(*variant_conditions)
        if active is not None:
            query = query.where(Vehicle.active.is_(active))
        if body_type:
            # A comma-separated list ("MPV,Pickup,Van") matches any listed body type.
            body_types = [item.strip() for item in body_type.split(",") if item.strip()]
            query = query.where(Vehicle.body_type.in_(body_types))
        if market:
            query = query.where(Vehicle.market == market)
        codes = list(dict.fromkeys([*(features or []), *([feature] if feature else [])]))
        if codes:
            # AND across every selected feature, on the same variant: each
            # extra filter can only narrow the result set. Unknown codes
            # match nothing.
            known = set(self.session.scalars(select(Feature.code).where(Feature.code.in_(codes))))
            if known != set(codes):
                query = query.where(false())
            for code in codes:
                subquery = (
                    select(1)
                    .select_from(VariantFeature)
                    .join(Feature, Feature.id == VariantFeature.feature_id)
                    .where(
                        VariantFeature.variant_id == VehicleVariant.id,
                        Feature.code == code,
                        VariantFeature.available.is_(True),
                    )
                )
                query = query.where(subquery.exists())
        # No DISTINCT here: list_vehicles() groups by Vehicle.id, which
        # deduplicates for every sort. DISTINCT + GROUP BY + ORDER BY an
        # aggregate is rejected by PostgreSQL ("ORDER BY expressions must
        # appear in select list") and broke price/range sorts (HTTP 500).
        return query

    def list_vehicles(self, *, page: int, page_size: int, sort: str, **filters) -> tuple[list[Vehicle], int]:
        base = self._vehicle_filter_query(**filters)
        # Group first: total must count vehicles, not joined variant rows.
        base = base.group_by(Vehicle.id)
        total = self.session.scalar(select(func.count()).select_from(base.subquery())) or 0

        order = Vehicle.name.asc()
        if sort in {"price_asc", "price_desc", "range_desc"}:
            aggregate = {
                "price_asc": func.min(VehicleVariant.price_vnd).asc(),
                "price_desc": func.max(VehicleVariant.price_vnd).desc(),
                "range_desc": func.max(VehicleVariant.range_km).desc(),
            }[sort]
            base = base.order_by(aggregate)
        else:
            base = base.order_by(order)

        query = base.options(selectinload(Vehicle.variants)).offset((page - 1) * page_size).limit(page_size)
        return list(self.session.scalars(query).unique()), total

    def get_vehicle(self, identifier: str) -> Vehicle | None:
        query = (
            select(Vehicle)
            .where(or_(Vehicle.id == identifier, Vehicle.slug == identifier))
            .options(selectinload(Vehicle.variants))
        )
        return self.session.scalar(query)

    def get_variant(self, identifier: str) -> VehicleVariant | None:
        query = select(VehicleVariant).where(or_(VehicleVariant.id == identifier, VehicleVariant.slug == identifier))
        # Explicit option construction keeps type checkers and SQLAlchemy happy.
        query = query.options(
            selectinload(VehicleVariant.features).selectinload(VariantFeature.feature),
            selectinload(VehicleVariant.facts).selectinload(CatalogFact.source),
            selectinload(VehicleVariant.assets).selectinload(VehicleAsset.hotspots),
        )
        return self.session.scalar(query)

    def get_variants(self, identifiers: list[str]) -> list[VehicleVariant]:
        variants = [self.get_variant(identifier) for identifier in identifiers]
        return [variant for variant in variants if variant is not None]

    def list_active_variants(self) -> list[VehicleVariant]:
        query = (
            select(VehicleVariant)
            .join(VehicleVariant.vehicle)
            .where(VehicleVariant.active.is_(True), Vehicle.active.is_(True))
            .options(
                selectinload(VehicleVariant.vehicle),
                selectinload(VehicleVariant.features).selectinload(VariantFeature.feature),
            )
            .order_by(VehicleVariant.id)
        )
        return list(self.session.scalars(query).unique())

    def body_types(self) -> list[str]:
        return list(self.session.scalars(select(Vehicle.body_type).where(
            Vehicle.active.is_(True), Vehicle.body_type.is_not(None),
            Vehicle.variants.any(VehicleVariant.active.is_(True)),
        ).distinct().order_by(Vehicle.body_type)))

    def filter_options(self) -> tuple[int | None, int | None, list[int], list[str], list[Feature]]:
        min_price, max_price = self.session.execute(
            select(func.min(VehicleVariant.price_vnd), func.max(VehicleVariant.price_vnd)).where(
                VehicleVariant.active.is_(True)
            )
        ).one()
        seats = list(
            self.session.scalars(
                select(VehicleVariant.seat_count)
                .where(VehicleVariant.active.is_(True))
                .distinct()
                .order_by(VehicleVariant.seat_count)
            )
        )
        markets = list(self.session.scalars(select(Vehicle.market).distinct().order_by(Vehicle.market)))
        features = list(self.session.scalars(
            select(Feature).join(VariantFeature, VariantFeature.feature_id == Feature.id)
            .where(VariantFeature.available.is_(True)).distinct()
            .order_by(Feature.category, Feature.name)
        ))
        return min_price, max_price, seats, markets, features

    def list_vehicle_variants(self, vehicle_identifier: str) -> tuple[Vehicle | None, list[VehicleVariant]]:
        """Return priced variants for a vehicle detail page, including upcoming ones."""
        vehicle = self.get_vehicle(vehicle_identifier)
        if vehicle is None:
            return None, []
        query = (
            select(VehicleVariant)
            .where(VehicleVariant.vehicle_id == vehicle.id)
            .options(
                selectinload(VehicleVariant.features).selectinload(VariantFeature.feature),
            )
            .order_by(VehicleVariant.price_vnd)
        )
        return vehicle, list(self.session.scalars(query).unique())

    def get_variant_facts(self, variant_id: str, attributes: list[str] | None = None) -> list[CatalogFact]:
        """Return verified facts for a variant, optionally filtered by attribute names."""
        query = select(CatalogFact).where(CatalogFact.vehicle_variant_id == variant_id,
                                         func.lower(CatalogFact.verification_status) == "verified")
        if attributes:
            query = query.where(CatalogFact.attribute.in_(attributes))
        query = query.order_by(CatalogFact.attribute)
        return list(self.session.scalars(query))
