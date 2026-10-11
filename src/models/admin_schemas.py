from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AdminStatsResponse(BaseModel):
    total_vehicles: int
    total_variants: int
    total_assets: int
    total_colors: int
    total_leads: int
    leads_by_status: dict[str, int]
    total_test_drives: int


class AdminVehicleItem(BaseModel):
    id: str
    slug: str
    name: str
    brand: str
    generation: str | None = None
    body_type: str | None = None
    market: str
    description: str | None = None
    active: bool
    lifecycle_status: str
    variant_count: int
    asset_count: int
    color_count: int

    model_config = ConfigDict(from_attributes=True)


class AdminVehicleUpdate(BaseModel):
    name: str | None = None
    body_type: str | None = None
    generation: str | None = None
    active: bool | None = None
    description: str | None = None
    lifecycle_status: str | None = None


class AdminVariantItem(BaseModel):
    id: str
    vehicle_id: str
    slug: str
    name: str
    price_vnd: int
    seat_count: int
    range_km: float | None = None
    battery_kwh: float | None = None
    active: bool
    spec_groups: list = Field(default_factory=list)
    asset_count: int = 0
    fact_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class AdminVariantUpdate(BaseModel):
    name: str | None = None
    price_vnd: int | None = None
    seat_count: int | None = None
    range_km: float | None = None
    battery_kwh: float | None = None
    active: bool | None = None


class AdminFactItem(BaseModel):
    id: str
    vehicle_variant_id: str
    attribute: str
    value_text: str | None = None
    value_numeric: float | None = None
    unit: str | None = None
    verification_status: str
    last_verified_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class AdminFactInput(BaseModel):
    attribute: str
    value_text: str | None = None
    value_numeric: float | None = None
    unit: str | None = None
    verification_status: str = "verified"


class AdminColorItem(BaseModel):
    id: str
    vehicle_id: str
    name: str
    color_type: str
    verification_status: str

    model_config = ConfigDict(from_attributes=True)


class AdminColorInput(BaseModel):
    id: str
    name: str
    color_type: str = "EXTERIOR"
    verification_status: str = "verified"


class AdminAssetItem(BaseModel):
    id: str
    vehicle_variant_id: str
    asset_type: str
    url: str
    format: str
    color_code: str | None = None
    is_primary: bool = False
    sort_order: int = 0
    metadata_json: dict = Field(default_factory=dict)

    model_config = ConfigDict(from_attributes=True)


class AdminAssetInput(BaseModel):
    asset_type: str
    url: str
    format: str = "webp"
    color_code: str | None = None
    is_primary: bool = False
    sort_order: int = 0
    metadata_json: dict = Field(default_factory=dict)


class AdminAssetUpdate(BaseModel):
    asset_type: str | None = None
    color_code: str | None = None
    is_primary: bool | None = None
    sort_order: int | None = None
    metadata_json: dict | None = None


class AdminLeadItem(BaseModel):
    lead_id: str
    name: str
    phone: str
    email: str | None = None
    status: str
    consultant_id: str | None = None
    consultant_name: str | None = None
    interested_vehicle_ids: list[str] = Field(default_factory=list)
    preferred_contact_time: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AdminLeadAssign(BaseModel):
    consultant_id: str | None


class AdminConsultantItem(BaseModel):
    id: str
    username: str
    active: bool
    assigned_lead_count: int = 0
