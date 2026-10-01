
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import Vehicle, VehicleVariant
from src.models.catalog_schemas import (
    AssetResponse,
    CatalogFactResponse,
    ColorResponse,
    CompareCriterion,
    CompareResponse,
    ExperienceResponse,
    FeatureResponse,
    FilterOptions,
    VariantDetail,
    VariantSummary,
    VehicleDetail,
    VehicleListResponse,
    VehicleSummary,
)
from src.models.foundation import Color, ColorVariant
from src.models.recommendation_schemas import ChargingAvailability, CustomerProfile
from src.repositories.catalog import CatalogRepository


class CatalogNotFoundError(LookupError):
    pass


class CatalogValidationError(ValueError):
    pass


class CatalogService:
    def __init__(self, session: Session):
        self.repository = CatalogRepository(session)

    @staticmethod
    def _variant_summary(variant: VehicleVariant) -> VariantSummary:
        return VariantSummary.model_validate(variant)

    def _vehicle_summary(self, vehicle: Vehicle) -> VehicleSummary:
        active_variants = [variant for variant in vehicle.variants if variant.active]
        return VehicleSummary(
            id=vehicle.id,
            body_type=vehicle.body_type,
            slug=vehicle.slug,
            name=vehicle.name,
            brand=vehicle.brand,
            market=vehicle.market,
            description=vehicle.description,
            active=vehicle.active,
            variants=[self._variant_summary(variant) for variant in active_variants],
        )

    @staticmethod
    def _variant_detail(variant: VehicleVariant) -> VariantDetail:
        features = [
            FeatureResponse(
                code=item.feature.code,
                name=item.feature.name,
                category=item.feature.category,
                value=item.value,
            )
            for item in variant.features if item.available is True or item.value == "included"
        ]
        return VariantDetail(
            **VariantSummary.model_validate(variant).model_dump(),
            vehicle_id=variant.vehicle_id,
            features=features,
            facts=[CatalogFactResponse.model_validate(fact) for fact in variant.facts],
            assets=[AssetResponse.model_validate(asset) for asset in variant.assets],
            colors=[],
        )

    def list_vehicles(
        self,
        *,
        page: int,
        page_size: int,
        market: str | None,
        active: bool,
        min_seats: int | None,
        max_price: int | None,
        min_range_km: float | None,
        feature: str | None,
        sort: str,
        body_type: str | None = None,
    ) -> VehicleListResponse:
        if sort not in {"price_asc", "price_desc", "range_desc", "name_asc"}:
            raise CatalogValidationError(f"unsupported sort: {sort}")
        vehicles, total = self.repository.list_vehicles(
            page=page,
            page_size=page_size,
            market=market,
            active=active,
            min_seats=min_seats,
            max_price=max_price,
            min_range_km=min_range_km,
            feature=feature,
            sort=sort,
            body_type=body_type,
        )
        return VehicleListResponse(
            items=[self._vehicle_summary(vehicle) for vehicle in vehicles],
            page=page,
            page_size=page_size,
            total=total,
        )

    def get_vehicle(self, identifier: str) -> VehicleDetail:
        vehicle = self.repository.get_vehicle(identifier)
        if vehicle is None:
            raise CatalogNotFoundError(f"vehicle '{identifier}' was not found")
        detail = VehicleDetail(**self._vehicle_summary(vehicle).model_dump())
        detail.colors = self.verified_colors(vehicle.id)
        return detail

    def get_variant(self, identifier: str) -> VariantDetail:
        variant = self.repository.get_variant(identifier)
        if variant is None:
            raise CatalogNotFoundError(f"variant '{identifier}' was not found")
        detail = self._variant_detail(variant)
        detail.colors = [c for c in self.verified_colors(variant.vehicle_id)
                         if not c.variant_ids or variant.id in c.variant_ids]
        return detail

    def verified_colors(self, vehicle_id: str) -> list[ColorResponse]:
        """Only verified Color/ColorVariant rows. Unverified rows never surface."""
        from sqlalchemy import func as sa_func

        colors = list(self.repository.session.scalars(
            select(Color).where(Color.vehicle_id == vehicle_id,
                                sa_func.lower(Color.verification_status) == "verified")))
        out: list[ColorResponse] = []
        for color in colors:
            variant_ids = list(self.repository.session.scalars(
                select(ColorVariant.variant_id).where(ColorVariant.color_id == color.id)))
            out.append(ColorResponse(id=color.id, name=color.name, color_type=color.color_type,
                                     verification_status=color.verification_status,
                                     variant_ids=variant_ids))
        return out

    def get_filters(self) -> FilterOptions:
        min_price, max_price, seats, markets, features = self.repository.filter_options()
        return FilterOptions(
            body_types=self.repository.body_types(),
            min_price_vnd=min_price,
            max_price_vnd=max_price,
            seat_counts=seats,
            markets=markets,
            features=[FeatureResponse(code=item.code, name=item.name, category=item.category) for item in features],
        )

    def list_vehicle_variants(self, identifier: str) -> list[VariantDetail]:
        vehicle, variants = self.repository.list_vehicle_variants(identifier)
        if vehicle is None:
            raise CatalogNotFoundError(f"vehicle '{identifier}' was not found")
        return [self._variant_detail(variant) for variant in variants]

    # ---- Fact-based compare helpers ----

    # Attributes pulled from the facts table for each variant in a compare.
    COMPARE_FACT_ATTRS = [
        "length_mm", "width_mm", "height_mm", "wheelbase_mm", "ground_clearance_mm",
        "max_power_kw", "max_torque_nm",
        "ac_max_kw", "dc_max_kw", "fast_charge_10_70_min",
        "cargo_capacity_l", "curb_weight_kg",
        "range_km", "battery_capacity_kwh",
    ]

    COMPARE_LABELS = {
        "length_mm": ("Chiều dài", "mm"),
        "width_mm": ("Chiều rộng", "mm"),
        "height_mm": ("Chiều cao", "mm"),
        "wheelbase_mm": ("Chiều dài cơ sở", "mm"),
        "ground_clearance_mm": ("Khoảng sáng gầm", "mm"),
        "max_power_kw": ("Công suất tối đa", "kW"),
        "max_torque_nm": ("Mô-men xoắn tối đa", "Nm"),
        "ac_max_kw": ("Sạc AC tối đa", "kW"),
        "dc_max_kw": ("Sạc DC tối đa", "kW"),
        "fast_charge_10_70_min": ("Sạc nhanh 10→70%", "phút"),
        "cargo_capacity_l": ("Thể tích khoang hành lý", "L"),
        "curb_weight_kg": ("Khối lượng không tải", "kg"),
        "range_km": ("Quãng đường", "km"),
        "battery_capacity_kwh": ("Dung lượng pin", "kWh"),
    }

    @staticmethod
    def _fact_value(fact) -> float | str | None:
        if fact.value_numeric is not None:
            return float(fact.value_numeric)
        return fact.value_text

    def compare(self, identifiers: list[str], profile: CustomerProfile | None = None) -> CompareResponse:
        if len(identifiers) < 2 or len(identifiers) > 3:
            raise CatalogValidationError("compare requires between 2 and 3 variant_ids")
        if len(set(identifiers)) != len(identifiers):
            raise CatalogValidationError("variant_ids must be unique")

        variants = self.repository.get_variants(identifiers)
        found = {variant.id for variant in variants} | {variant.slug for variant in variants}
        missing = [identifier for identifier in identifiers if identifier not in found]
        if missing:
            raise CatalogNotFoundError(f"variants not found: {', '.join(missing)}")

        by_identifier = {variant.id: variant for variant in variants} | {variant.slug: variant for variant in variants}
        ordered = [by_identifier[identifier] for identifier in identifiers]

        # --- Core fields from the variants table ---
        criteria: list[CompareCriterion] = [
            CompareCriterion(
                code="price_vnd", label="Giá niêm yết", unit="VND",
                values={v.id: v.price_vnd for v in ordered},
                differs=len({v.price_vnd for v in ordered}) > 1,
            ),
            CompareCriterion(
                code="seat_count", label="Số chỗ", unit="seat",
                values={v.id: v.seat_count for v in ordered},
                differs=len({v.seat_count for v in ordered}) > 1,
            ),
            CompareCriterion(
                code="battery_kwh", label="Dung lượng pin", unit="kWh",
                values={v.id: float(v.battery_kwh) if v.battery_kwh is not None else None for v in ordered},
                differs=len({v.battery_kwh for v in ordered}) > 1,
            ),
            CompareCriterion(
                code="range_km", label="Quãng đường", unit="km",
                values={v.id: v.range_km for v in ordered},
                differs=len({v.range_km for v in ordered}) > 1,
            ),
        ]

        # --- Fact-based criteria (dimensions, power, charging, ...) ---
        facts_by_variant: dict[str, dict[str, object]] = {}
        standards_by_variant: dict[str, dict[str, str | None]] = {}
        provenance_by_variant: dict[str, dict[str, dict]] = {}
        for variant in ordered:
            variant_facts = self.repository.get_variant_facts(variant.id, self.COMPARE_FACT_ATTRS)
            attr_map = {}
            std_map = {}
            provenance_map = {}
            for fact in variant_facts:
                attr_map[fact.attribute] = self._fact_value(fact)
                std_map[fact.attribute] = fact.measurement_standard
                provenance_map[fact.attribute] = {
                    "source_id": fact.source_id,
                    "verification_status": fact.verification_status,
                    "measurement_standard": fact.measurement_standard,
                }
            facts_by_variant[variant.id] = attr_map
            standards_by_variant[variant.id] = std_map
            provenance_by_variant[variant.id] = provenance_map

        for attr in self.COMPARE_FACT_ATTRS:
            label, unit = self.COMPARE_LABELS[attr]
            values = {v.id: facts_by_variant.get(v.id, {}).get(attr) for v in ordered}
            non_null = [val for val in values.values() if val is not None]
            if not non_null:
                continue  # Skip attributes where no variant has data

            criterion = CompareCriterion(
                code=attr, label=label, unit=unit,
                values=values,
                differs=len(set(non_null)) > 1,
                sources={v.id: provenance_by_variant.get(v.id, {}).get(attr, {"verification_status": "MISSING"})
                         for v in ordered},
            )

            # NEDC vs WLTP guard for range_km
            if attr == "range_km":
                stds = {
                    v.id: standards_by_variant.get(v.id, {}).get("range_km")
                    for v in ordered
                }
                unique_stds = {s for s in stds.values() if s is not None}
                if len(unique_stds) > 1:
                    criterion.differs = True
                    criterion.label = (
                        "Quãng đường ⚠️ chuẩn đo khác nhau ("
                        + ", ".join(f"{v.id}: {stds[v.id]}" for v in ordered if stds.get(v.id))
                        + ")"
                    )

            criteria.append(criterion)

        # --- Feature comparison: common vs exclusive ---
        variant_feature_sets = {
            v.id: {item.feature.code for item in v.features if item.available is True or item.value == "included"}
            for v in ordered
        }
        common = set.intersection(*variant_feature_sets.values()) if variant_feature_sets else set()
        criteria.append(CompareCriterion(
            code="features_common", label="Tính năng chung", unit=None,
            values={"common": sorted(common)},
            differs=False,
        ))
        for variant in ordered:
            exclusive = variant_feature_sets[variant.id] - common
            if exclusive:
                criteria.append(CompareCriterion(
                    code=f"features_only_{variant.id}", label=f"Chỉ có ở {variant.name}", unit=None,
                    values={variant.id: sorted(exclusive)},
                    differs=True,
                ))

        insights = []
        if profile is not None:
            if profile.budget_max_vnd is not None:
                within = [v.name for v in ordered if v.price_vnd <= profile.budget_max_vnd]
                insights.append(f"Within your budget: {', '.join(within)}" if within else
                                "None of these variants is within your stated budget")
            if profile.required_seats is not None:
                seats = [v.name for v in ordered if v.seat_count >= profile.required_seats]
                insights.append(f"Meets your seat need: {', '.join(seats)}" if seats else
                                "None of these variants meets your seat need")
            if profile.charging_availability == ChargingAvailability.PUBLIC_ONLY:
                insights.append("Public-only charging: compare the verified charging facts and driving-range measurement standards")
        return CompareResponse(variants=[self._variant_summary(variant) for variant in ordered],
                               criteria=criteria, insights=insights)

    def get_experience(self, identifier: str) -> ExperienceResponse:
        variant = self.repository.get_variant(identifier)
        if variant is None:
            raise CatalogNotFoundError(f"variant '{identifier}' was not found")
        assets = [AssetResponse.model_validate(asset) for asset in variant.assets]
        asset_types = {asset.asset_type for asset in variant.assets}
        fallback_mode = "3d" if "model_3d" in asset_types else "2d"
        return ExperienceResponse(variant=self._variant_summary(variant), assets=assets, fallback_mode=fallback_mode)
