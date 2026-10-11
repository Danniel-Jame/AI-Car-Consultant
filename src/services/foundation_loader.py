"""Idempotent import of normalized evidence and knowledge into relational tables."""

import json
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import CatalogFact, Feature, Source, VariantFeature, Vehicle, VehicleVariant
from src.models.foundation import (
    Color,
    ColorVariant,
    Document,
    DocumentChunk,
    Part,
    PartFeature,
    PartVehicle,
    Price,
    Warranty,
)

DATA = Path(__file__).resolve().parents[2] / "data"


def _rows(relative: str, key: str):
    return json.loads((DATA / relative).read_text(encoding="utf-8"))[key]


def _upsert(session: Session, model, key: str, **values):
    row = session.get(model, key)
    if row is None:
        row = model(id=key)
    for field, value in values.items():
        setattr(row, field, value)
    session.add(row)


def load_foundation(session: Session) -> dict[str, int]:
    served_vehicles = set(session.scalars(select(Vehicle.id)))
    served_variants = set(session.scalars(select(VehicleVariant.id)))
    # --- Vehicle generation ---
    vehicles = _rows("normalized/vehicles.json", "vehicles")
    for row in vehicles:
        vehicle = session.get(Vehicle, row["vehicle_id"])
        if vehicle is not None:
            vehicle.generation = row.get("generation")
            session.add(vehicle)
    session.flush()

    # --- Sources ---
    sources = _rows("normalized/sources.json", "sources")
    for row in sources:
        _upsert(session, Source, row["source_id"], name=row.get("name") or row["source_id"].replace("_", " ").title(),
                url=row.get("url"), priority=row.get("priority", 50))
    session.flush()

    # --- Normalized facts (dimensions, power, charging, etc.) ---
    facts = _rows("normalized/facts.json", "facts")
    now = datetime.now(UTC)
    def parse_datetime(value):
        return datetime.fromisoformat(value.replace("Z", "+00:00")) if value else now
    for row in facts:
        if row["variant_id"] not in served_variants:
            continue
        value = row.get("value")
        value_numeric = float(value) if isinstance(value, (int, float)) and value is not None else None
        value_text = str(value) if value is not None and not isinstance(value, (int, float)) else None

        _upsert(session, CatalogFact, "fact-" + row["fact_id"],
                vehicle_variant_id=row["variant_id"],
                attribute=row["field"],
                value_text=value_text,
                value_numeric=value_numeric,
                unit=row.get("unit"),
                source_id=row["source_id"],
                effective_from=parse_datetime(row.get("effective_from")),
                last_verified_at=parse_datetime(row.get("retrieved_at")),
                verification_status=row.get("verification_status", "unverified").lower(),
                measurement_standard=row.get("measurement_standard"))

        # Ensure the source exists (some facts reference sources not in the catalog)
        if not session.get(Source, row["source_id"]):
            _upsert(session, Source, row["source_id"], name=row["source_id"].replace("_", " ").title(), priority=50)
    session.flush()

    # --- Features ---
    features = _rows("normalized/features.json", "features")
    variants = {row["variant_id"] for row in _rows("normalized/variants.json", "variants")}
    for row in features:
        key = "feature-" + row["feature_id"]
        _upsert(session, Feature, key, code=row["feature_id"], name=row["display_name"],
                category=row.get("category") or "unclassified")
    session.flush()
    # Snapshot reconciliation: clear links before dropping features absent from the canonical set
    session.query(VariantFeature).delete(synchronize_session=False)
    session.flush()
    canonical_feature_ids = {"feature-" + row["feature_id"] for row in features}
    for feature in session.scalars(select(Feature).where(Feature.id.not_in(canonical_feature_ids))).all():
        session.delete(feature)
    session.flush()
    for row in features:
        for variant_id, state in row["availability"].items():
            if variant_id not in variants:
                raise ValueError(f"Unknown variant in feature availability: {variant_id}")
            if variant_id not in served_variants:
                continue
            session.add(VariantFeature(variant_id=variant_id, feature_id="feature-" + row["feature_id"],
                                       available=state.get("available"), source_id=state.get("source_id"),
                                       verification_status=state["verification_status"],
                                       source_locator=state.get("source_locator")))

    # --- Parts (with enriched tags) ---
    parts = _rows("processed/parts.json", "parts")
    for row in parts:
        _upsert(session, Part, row["part_id"], name=row["display_name"],
                display_name_en=row.get("display_name_en"),
                category=row.get("category"), description=row.get("description"),
                customer_need_tags=row.get("customer_need_tags", []),
                benefit_tags=row.get("benefit_tags", []),
                related_spec_fields=row.get("related_spec_fields", []))
    session.flush()
    session.query(PartFeature).delete(synchronize_session=False)
    session.query(PartVehicle).delete(synchronize_session=False)
    for row in _rows("processed/part_feature_map.json", "mappings"):
        for feature_id in row["feature_ids"]:
            session.add(PartFeature(part_id=row["part_id"], feature_id="feature-" + feature_id))
    for row in parts:
        for vehicle_id in row.get("applicable_vehicles", []):
            if vehicle_id not in served_vehicles:
                continue
            session.add(PartVehicle(part_id=row["part_id"], vehicle_id=vehicle_id))

    # --- Colors ---
    colors = [c for c in _rows("normalized/colors.json", "colors") if c["vehicle_id"] in served_vehicles]
    for row in colors:
        _upsert(session, Color, row["color_id"], vehicle_id=row["vehicle_id"], name=row["display_name"],
                color_type=row["type"], source_id=row.get("source_id"),
                verification_status=row["verification_status"])
    session.flush()
    # Snapshot reconciliation: drop colors absent from the canonical set or
    # attached to vehicles outside the serving snapshot (links cascade).
    canonical_color_ids = {row["color_id"] for row in colors}
    for color in session.scalars(select(Color)).all():
        if color.id not in canonical_color_ids or color.vehicle_id not in served_vehicles:
            session.delete(color)
    session.flush()
    session.query(ColorVariant).delete(synchronize_session=False)
    for row in colors:
        for variant_id in row["available_variants"]:
            if variant_id not in served_variants:
                continue
            session.add(ColorVariant(color_id=row["color_id"], variant_id=variant_id))

    # --- Prices ---
    prices = _rows("normalized/prices.json", "prices")
    for row in prices:
        if row["variant_id"] not in served_variants:
            continue
        _upsert(session, Price, row["price_id"], variant_id=row["variant_id"], list_vnd=row["list_vnd"],
                current_vnd=row.get("current_vnd"),
                effective_from=row.get("effective_from") or row.get("retrieved_at"),
                source_id=row["source_id"], verification_status=row["verification_status"])
    session.flush()
    # Snapshot reconciliation: drop prices for variants outside the serving
    # snapshot or absent from the canonical set.
    canonical_price_ids = {row["price_id"] for row in prices}
    for price in session.scalars(select(Price)).all():
        if price.id not in canonical_price_ids or price.variant_id not in served_variants:
            session.delete(price)
    session.flush()

    # --- Warranties ---
    warranties = _rows("normalized/warranties.json", "warranties")
    for row in warranties:
        for vehicle_id in row["vehicle_ids"]:
            _upsert(session, Warranty, f"{vehicle_id}:{row['usage_type']}", vehicle_id=vehicle_id,
                    usage_type=row["usage_type"], vehicle_years=row["vehicle_warranty"].get("years"),
                    vehicle_km=row["vehicle_warranty"].get("km"),
                    battery_years=row["battery_warranty"].get("years"),
                    battery_km=row["battery_warranty"].get("km"), source_id=row["source_id"],
                    verification_status=row["verification_status"])

    # --- Documents & Chunks ---
    documents = _rows("knowledge/documents.json", "documents")
    for row in documents:
        _upsert(session, Document, row["document_id"], title=row["title"], source_id=row["source_id"],
                source_url=row.get("source_url"), raw_capture=row.get("raw_capture"), status=row["status"])
    chunks = _rows("knowledge/chunks.json", "chunks")
    for row in chunks:
        _upsert(session, DocumentChunk, row["chunk_id"], document_id=row["document_id"],
                source_id=row["source_id"], topic=row["topic"], section=row.get("section") or (f"Page {row['page']}" if row.get("page") else ""),
                content=row["content"], source_url=row.get("source_url"),
                vehicle_ids=row.get("vehicle_ids", []))
    canonical_chunk_ids = {row["chunk_id"] for row in chunks}
    for chunk in session.scalars(select(DocumentChunk)).all():
        if chunk.id not in canonical_chunk_ids:
            session.delete(chunk)
    session.flush()
    canonical_document_ids = {row["document_id"] for row in documents}
    for document in session.scalars(select(Document)).all():
        if document.id not in canonical_document_ids:
            session.delete(document)
    session.flush()

    canonical_source_ids = {row["source_id"] for row in _rows("normalized/sources.json", "sources")}
    for source in session.scalars(select(Source)).all():
        if source.id not in canonical_source_ids:
            session.delete(source)
    session.flush()
    session.commit()
    return {"facts": len(facts), "vehicle_generations": sum(1 for v in vehicles if v.get("generation")),
            "variant_features": sum(len(row["availability"]) for row in features),
            "parts": len(parts), "part_features": sum(len(row["feature_ids"]) for row in _rows("processed/part_feature_map.json", "mappings")),
            "part_vehicles": sum(len(row.get("applicable_vehicles", [])) for row in parts),
            "colors": len(colors), "color_variants": sum(len(row["available_variants"]) for row in colors),
            "prices": len(prices),
            "warranties": sum(len(row["vehicle_ids"]) for row in warranties),
            "documents": len(documents), "document_chunks": len(chunks)}
