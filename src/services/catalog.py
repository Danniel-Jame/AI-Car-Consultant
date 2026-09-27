from decimal import Decimal

from sqlalchemy.orm import Session

from src.models.catalog import Vehicle, VehicleVariant
from src.models.catalog_schemas import (
    AssetResponse,
    CatalogFactResponse,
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
        return VehicleDetail(**self._vehicle_summary(vehicle).model_dump())

    def get_variant(self, identifier: str) -> VariantDetail:
        variant = self.repository.get_variant(identifier)
        if variant is None:
            raise CatalogNotFoundError(f"variant '{identifier}' was not found")
        return self._variant_detail(variant)

    def get_filters(self) -> FilterOptions:
        min_price, max_price, seats, markets, features = self.repository.filter_options()
        return FilterOptions(
            min_price_vnd=min_price,
            max_price_vnd=max_price,
            seat_counts=seats,
            markets=markets,
            features=[FeatureResponse(code=item.code, name=item.name, category=item.category) for item in features],
        )

    def compare(self, identifiers: list[str]) -> CompareResponse:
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
        specs: list[tuple[str, str, str | None, list[int | float | str | list[str] | None]]] = [
            ("price_vnd", "Giá niêm yết", "VND", [item.price_vnd for item in ordered]),
            ("seat_count", "Số chỗ", "seat", [item.seat_count for item in ordered]),
            ("range_km", "Quãng đường", "km", [item.range_km for item in ordered]),
            (
                "battery_kwh",
                "Dung lượng pin",
                "kWh",
                [
                    float(item.battery_kwh) if isinstance(item.battery_kwh, Decimal) else item.battery_kwh
                    for item in ordered
                ],
            ),
            (
                "features",
                "Tính năng",
                None,
                [sorted(item.feature.code for item in variant.features if item.available is True or item.value == "included") for variant in ordered],
            ),
        ]
        criteria = []
        for code, label, unit, values in specs:
            comparable_values = [tuple(value) if isinstance(value, list) else value for value in values]
            criteria.append(
                CompareCriterion(
                    code=code,
                    label=label,
                    unit=unit,
                    values={variant.id: value for variant, value in zip(ordered, values, strict=True)},
                    differs=len(set(comparable_values)) > 1,
                )
            )
        return CompareResponse(variants=[self._variant_summary(variant) for variant in ordered], criteria=criteria)

    def get_experience(self, identifier: str) -> ExperienceResponse:
        variant = self.repository.get_variant(identifier)
        if variant is None:
            raise CatalogNotFoundError(f"variant '{identifier}' was not found")
        assets = [AssetResponse.model_validate(asset) for asset in variant.assets]
        asset_types = {asset.asset_type for asset in variant.assets}
        fallback_mode = "3d" if "model_3d" in asset_types else "2d"
        return ExperienceResponse(variant=self._variant_summary(variant), assets=assets, fallback_mode=fallback_mode)
