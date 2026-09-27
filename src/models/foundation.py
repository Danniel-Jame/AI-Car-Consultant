"""Normalized catalog and knowledge records used by the runtime."""

from sqlalchemy import BigInteger, Boolean, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from src.database import Base


class Part(Base):
    __tablename__ = "parts"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    display_name_en: Mapped[str | None] = mapped_column(String(160))
    category: Mapped[str | None] = mapped_column(String(80))
    description: Mapped[str | None] = mapped_column(Text)
    customer_need_tags: Mapped[list] = mapped_column(JSON, default=list)
    benefit_tags: Mapped[list] = mapped_column(JSON, default=list)
    related_spec_fields: Mapped[list] = mapped_column(JSON, default=list)


class PartFeature(Base):
    __tablename__ = "part_features"
    part_id: Mapped[str] = mapped_column(ForeignKey("parts.id", ondelete="CASCADE"), primary_key=True)
    feature_id: Mapped[str] = mapped_column(ForeignKey("features.id", ondelete="CASCADE"), primary_key=True)


class PartVehicle(Base):
    __tablename__ = "part_vehicles"
    part_id: Mapped[str] = mapped_column(ForeignKey("parts.id", ondelete="CASCADE"), primary_key=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), primary_key=True)


class Color(Base):
    __tablename__ = "colors"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    color_type: Mapped[str] = mapped_column(String(30))
    source_id: Mapped[str | None] = mapped_column(ForeignKey("sources.id"))
    verification_status: Mapped[str] = mapped_column(String(30))


class ColorVariant(Base):
    __tablename__ = "color_variants"
    color_id: Mapped[str] = mapped_column(ForeignKey("colors.id", ondelete="CASCADE"), primary_key=True)
    variant_id: Mapped[str] = mapped_column(ForeignKey("variants.id", ondelete="CASCADE"), primary_key=True)


class Price(Base):
    __tablename__ = "prices"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    variant_id: Mapped[str] = mapped_column(ForeignKey("variants.id", ondelete="CASCADE"), index=True)
    list_vnd: Mapped[int] = mapped_column(BigInteger)
    current_vnd: Mapped[int | None] = mapped_column(BigInteger)
    effective_from: Mapped[str] = mapped_column(String(30))
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"), index=True)
    verification_status: Mapped[str] = mapped_column(String(30))


class Warranty(Base):
    __tablename__ = "warranties"
    __table_args__ = (UniqueConstraint("vehicle_id", "usage_type", name="uq_warranty_vehicle_usage"),)
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), index=True)
    usage_type: Mapped[str] = mapped_column(String(40))
    vehicle_years: Mapped[int | None] = mapped_column(Integer)
    vehicle_km: Mapped[int | None] = mapped_column(Integer)
    battery_years: Mapped[int | None] = mapped_column(Integer)
    battery_km: Mapped[int | None] = mapped_column(Integer)
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"))
    verification_status: Mapped[str] = mapped_column(String(30))


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    title: Mapped[str] = mapped_column(String(300))
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"), index=True)
    source_url: Mapped[str | None] = mapped_column(String(1000))
    raw_capture: Mapped[str | None] = mapped_column(String(1000))
    status: Mapped[str] = mapped_column(String(40))


class DocumentChunk(Base):
    __tablename__ = "document_chunks"
    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"))
    topic: Mapped[str] = mapped_column(String(80), index=True)
    section: Mapped[str] = mapped_column(String(300))
    content: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str | None] = mapped_column(String(1000))
    vehicle_ids: Mapped[list] = mapped_column(JSON, default=list)
