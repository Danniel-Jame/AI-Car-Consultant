from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class FeatureResponse(ORMModel):
    code: str
    name: str
    category: str
    value: str | None = None


class SourceResponse(ORMModel):
    id: str
    name: str
    url: str | None
    priority: int


class CatalogFactResponse(ORMModel):
    attribute: str
    value_text: str | None
    value_numeric: Decimal | None
    unit: str | None
    effective_from: datetime
    effective_to: datetime | None
    last_verified_at: datetime
    verification_status: str
    measurement_standard: str | None = None
    source: SourceResponse


class HotspotResponse(ORMModel):
    id: str
    code: str
    label: str
    component: str
    description: str | None
    position_x: float
    position_y: float
    position_z: float
    fact_attributes: list[str]
    suggested_questions: list[str]


class AssetResponse(ORMModel):
    metadata_json: dict = Field(default_factory=dict)
    id: str
    asset_type: str
    url: str
    format: str
    color_code: str | None
    version: str
    is_primary: bool
    sort_order: int
    hotspots: list[HotspotResponse] = Field(default_factory=list)


class ColorResponse(ORMModel):
    hex: str | None = None
    image_url: str | None = None
    source_id: str | None = None
    id: str
    name: str
    color_type: str | None = None
    verification_status: str | None = None
    variant_ids: list[str] = Field(default_factory=list)


class VariantSummary(ORMModel):
    id: str
    slug: str
    name: str
    price_vnd: int
    seat_count: int
    range_km: float | None
    battery_kwh: Decimal | None
    active: bool


class VehicleSummary(ORMModel):
    primary_image_url: str | None = None
    body_type: str | None = None
    id: str
    slug: str
    name: str
    brand: str
    generation: str | None = None
    market: str
    description: str | None
    active: bool
    lifecycle_status: str = "CURRENT"
    variants: list[VariantSummary]


class VehicleListResponse(BaseModel):
    items: list[VehicleSummary]
    page: int
    page_size: int
    total: int


class VehicleDetail(VehicleSummary):
    colors: list[ColorResponse] = Field(default_factory=list)


class VariantDetail(VariantSummary):
    spec_groups: list[dict] = Field(default_factory=list)
    vehicle_id: str
    features: list[FeatureResponse]
    facts: list[CatalogFactResponse]
    assets: list[AssetResponse]
    colors: list[ColorResponse] = Field(default_factory=list)


class FilterOptions(BaseModel):
    body_types: list[str] = Field(default_factory=list)
    min_price_vnd: int | None
    max_price_vnd: int | None
    seat_counts: list[int]
    markets: list[str]
    features: list[FeatureResponse]
    sort_options: list[str] = Field(default_factory=lambda: ["price_asc", "price_desc", "range_desc", "name_asc"])


class CompareCriterion(BaseModel):
    code: str
    label: str
    unit: str | None
    values: dict[str, str | int | float | bool | list[str] | None]
    differs: bool
    sources: dict[str, dict] = Field(default_factory=dict)


class CompareResponse(BaseModel):
    variants: list[VariantSummary]
    criteria: list[CompareCriterion]
    insights: list[str] = Field(default_factory=list)


class CompareRequest(BaseModel):
    variant_ids: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]] = Field(
        min_length=2,
        max_length=3,
    )


class ExperienceResponse(BaseModel):
    variant: VariantSummary
    assets: list[AssetResponse]
    fallback_mode: str


# Input contract used by the catalog loader.
class SourceInput(BaseModel):
    id: str
    name: str
    url: str | None = None
    priority: int = 100
    published_at: datetime | None = None


class FeatureInput(BaseModel):
    code: str
    name: str
    category: str
    value: str | None = None


class FactInput(BaseModel):
    id: str
    attribute: str
    value_text: str | None = None
    value_numeric: Decimal | None = None
    unit: str | None = None
    measurement_standard: str | None = None
    source_id: str
    observed_at: datetime | None = None
    effective_from: datetime
    effective_to: datetime | None = None
    last_verified_at: datetime
    verification_status: str = "verified"

    @model_validator(mode="after")
    def require_a_value(self):
        if self.value_text is None and self.value_numeric is None:
            raise ValueError("a catalog fact must define value_text or value_numeric")
        return self


class HotspotInput(BaseModel):
    id: str
    code: str
    label: str
    component: str
    description: str | None = None
    position_x: float
    position_y: float
    position_z: float = 0
    fact_attributes: list[str] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)
    sort_order: int = 0


class AssetInput(BaseModel):
    metadata_json: dict = Field(default_factory=dict)
    id: str
    asset_type: str
    url: str
    format: str
    color_code: str | None = None
    version: str = "1"
    is_primary: bool = False
    sort_order: int = 0
    hotspots: list[HotspotInput] = Field(default_factory=list)


class VariantInput(BaseModel):
    spec_groups: list[dict] = Field(default_factory=list)
    id: str
    slug: str
    name: str
    price_vnd: int = Field(gt=0)
    seat_count: int = Field(gt=0)
    range_km: float | None = Field(default=None, gt=0)
    battery_kwh: Decimal | None = Field(default=None, gt=0)
    active: bool = True
    features: list[FeatureInput] = Field(default_factory=list)
    facts: list[FactInput] = Field(default_factory=list)
    assets: list[AssetInput] = Field(default_factory=list)


class VehicleInput(BaseModel):
    body_type: str | None = None
    id: str
    slug: str
    name: str
    brand: str = "Xe X"
    market: str = "VN"
    description: str | None = None
    active: bool = True
    lifecycle_status: str = "CURRENT"
    variants: list[VariantInput] = Field(default_factory=list)


class CatalogDocument(BaseModel):
    sources: list[SourceInput]
    vehicles: list[VehicleInput]

    @model_validator(mode="after")
    def validate_references_and_ids(self):
        source_ids = {source.id for source in self.sources}
        if len(source_ids) != len(self.sources):
            raise ValueError("source ids must be unique")

        ids: list[str] = []
        slugs: list[str] = []
        for vehicle in self.vehicles:
            ids.append(vehicle.id)
            slugs.append(vehicle.slug)
            for variant in vehicle.variants:
                ids.append(variant.id)
                slugs.append(variant.slug)
                for fact in variant.facts:
                    ids.append(fact.id)
                    if fact.source_id not in source_ids:
                        raise ValueError(f"unknown source_id: {fact.source_id}")
                for asset in variant.assets:
                    ids.append(asset.id)
                    ids.extend(hotspot.id for hotspot in asset.hotspots)
                    owner = asset.metadata_json.get("vehicle_id")
                    if owner and owner != vehicle.id:
                        raise ValueError(f"wrong vehicle image: {asset.id}; preserve source vehicle ownership")
                    source = asset.metadata_json.get("source_id")
                    if source and source not in source_ids:
                        raise ValueError(f"unknown asset source_id: {source}")

        if len(ids) != len(set(ids)):
            raise ValueError("catalog entity ids must be unique")
        if len(slugs) != len(set(slugs)):
            raise ValueError("vehicle and variant slugs must be unique")
        return self
