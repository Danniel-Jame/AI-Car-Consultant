from datetime import datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.database import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Vehicle(TimestampMixin, Base):
    __tablename__ = "vehicles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    brand: Mapped[str] = mapped_column(String(120), default="Xe X")
    generation: Mapped[str | None] = mapped_column(String(80))
    body_type: Mapped[str | None] = mapped_column(String(30), nullable=True)
    market: Mapped[str] = mapped_column(String(8), default="VN", index=True)
    description: Mapped[str | None] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    lifecycle_status: Mapped[str] = mapped_column(String(32), default="CURRENT", index=True)

    variants: Mapped[list["VehicleVariant"]] = relationship(
        back_populates="vehicle", cascade="all, delete-orphan", order_by="VehicleVariant.price_vnd"
    )


class VehicleVariant(TimestampMixin, Base):
    __tablename__ = "variants"
    __table_args__ = (UniqueConstraint("vehicle_id", "slug", name="uq_variant_vehicle_slug"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), index=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    price_vnd: Mapped[int] = mapped_column(BigInteger, index=True)
    seat_count: Mapped[int] = mapped_column(Integer, index=True)
    range_km: Mapped[float | None] = mapped_column(Float, index=True)
    battery_kwh: Mapped[float | None] = mapped_column(Numeric(8, 2))
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)

    vehicle: Mapped[Vehicle] = relationship(back_populates="variants")
    spec_groups: Mapped[list] = mapped_column(JSON, default=list)
    features: Mapped[list["VariantFeature"]] = relationship(back_populates="variant", cascade="all, delete-orphan")
    facts: Mapped[list["CatalogFact"]] = relationship(back_populates="variant", cascade="all, delete-orphan")
    assets: Mapped[list["VehicleAsset"]] = relationship(
        back_populates="variant", cascade="all, delete-orphan", order_by="VehicleAsset.sort_order"
    )


class Feature(Base):
    __tablename__ = "features"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(80), index=True)

    variants: Mapped[list["VariantFeature"]] = relationship(back_populates="feature")


class VariantFeature(Base):
    __tablename__ = "variant_features"

    variant_id: Mapped[str] = mapped_column(ForeignKey("variants.id", ondelete="CASCADE"), primary_key=True)
    feature_id: Mapped[str] = mapped_column(ForeignKey("features.id", ondelete="CASCADE"), primary_key=True)
    value: Mapped[str | None] = mapped_column(String(160))
    available: Mapped[bool | None] = mapped_column(Boolean)
    source_id: Mapped[str | None] = mapped_column(ForeignKey("sources.id", name="fk_variant_features_source"))
    verification_status: Mapped[str] = mapped_column(String(30), default="MISSING")
    source_locator: Mapped[dict | None] = mapped_column(JSON)

    variant: Mapped[VehicleVariant] = relationship(back_populates="features")
    feature: Mapped[Feature] = relationship(back_populates="variants")


class Source(Base):
    __tablename__ = "sources"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    url: Mapped[str | None] = mapped_column(String(1000))
    priority: Mapped[int] = mapped_column(Integer, default=100)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    facts: Mapped[list["CatalogFact"]] = relationship(back_populates="source")


class CatalogFact(Base):
    __tablename__ = "facts"
    __table_args__ = (
        UniqueConstraint("vehicle_variant_id", "attribute", "source_id", "effective_from", name="uq_fact_version"),
    )

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    vehicle_variant_id: Mapped[str] = mapped_column(ForeignKey("variants.id", ondelete="CASCADE"), index=True)
    attribute: Mapped[str] = mapped_column(String(120), index=True)
    value_text: Mapped[str | None] = mapped_column(Text)
    value_numeric: Mapped[float | None] = mapped_column(Numeric(18, 4))
    unit: Mapped[str | None] = mapped_column(String(40))
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"), index=True)
    observed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    effective_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", index=True)
    measurement_standard: Mapped[str | None] = mapped_column(String(20))

    variant: Mapped[VehicleVariant] = relationship(back_populates="facts")
    source: Mapped[Source] = relationship(back_populates="facts")


class VehicleAsset(Base):
    __tablename__ = "vehicle_assets"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    vehicle_variant_id: Mapped[str] = mapped_column(ForeignKey("variants.id", ondelete="CASCADE"), index=True)
    asset_type: Mapped[str] = mapped_column(String(30), index=True)
    url: Mapped[str] = mapped_column(String(1000))
    format: Mapped[str] = mapped_column(String(20))
    color_code: Mapped[str | None] = mapped_column(String(100))
    version: Mapped[str] = mapped_column(String(30), default="1")
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    variant: Mapped[VehicleVariant] = relationship(back_populates="assets")
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
    hotspots: Mapped[list["Hotspot"]] = relationship(
        back_populates="asset", cascade="all, delete-orphan", order_by="Hotspot.sort_order"
    )


class Hotspot(Base):
    __tablename__ = "hotspots"
    __table_args__ = (UniqueConstraint("asset_id", "code", name="uq_hotspot_asset_code"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    asset_id: Mapped[str] = mapped_column(ForeignKey("vehicle_assets.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(100))
    label: Mapped[str] = mapped_column(String(160))
    component: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str | None] = mapped_column(Text)
    position_x: Mapped[float] = mapped_column(Float)
    position_y: Mapped[float] = mapped_column(Float)
    position_z: Mapped[float] = mapped_column(Float, default=0)
    fact_attributes: Mapped[list[str]] = mapped_column(JSON, default=list)
    suggested_questions: Mapped[list[str]] = mapped_column(JSON, default=list)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    asset: Mapped[VehicleAsset] = relationship(back_populates="hotspots")
