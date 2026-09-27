"""Idempotent import of normalized evidence and knowledge into relational tables."""

import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import Feature, VariantFeature
from src.models.foundation import Color, ColorVariant, Document, DocumentChunk, Part, PartFeature, PartVehicle, Price, Warranty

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
    features = _rows("normalized/features.json", "features")
    variants = {row["variant_id"] for row in _rows("normalized/variants.json", "variants")}
    for row in features:
        key = "feature-" + row["feature_id"]
        _upsert(session, Feature, key, code=row["feature_id"], name=row["display_name"],
                category=row.get("category") or "unclassified")
    session.flush()
    session.query(VariantFeature).delete(synchronize_session=False)
    for row in features:
        for variant_id, state in row["availability"].items():
            if variant_id not in variants:
                raise ValueError(f"Unknown variant in feature availability: {variant_id}")
            session.add(VariantFeature(variant_id=variant_id, feature_id="feature-" + row["feature_id"],
                                       available=state.get("available"), source_id=state.get("source_id"),
                                       verification_status=state["verification_status"],
                                       source_locator=state.get("source_locator")))

    parts = _rows("processed/parts.json", "parts")
    for row in parts:
        _upsert(session, Part, row["part_id"], name=row["display_name"],
                category=row.get("category"), description=row.get("description"))
    session.flush()
    session.query(PartFeature).delete(synchronize_session=False)
    session.query(PartVehicle).delete(synchronize_session=False)
    for row in _rows("processed/part_feature_map.json", "mappings"):
        for feature_id in row["feature_ids"]:
            session.add(PartFeature(part_id=row["part_id"], feature_id="feature-" + feature_id))
    for row in parts:
        for vehicle_id in row.get("applicable_vehicles", []):
            session.add(PartVehicle(part_id=row["part_id"], vehicle_id=vehicle_id))

    colors = _rows("normalized/colors.json", "colors")
    for row in colors:
        _upsert(session, Color, row["color_id"], vehicle_id=row["vehicle_id"], name=row["display_name"],
                color_type=row["type"], source_id=row.get("source_id"),
                verification_status=row["verification_status"])
    session.flush()
    session.query(ColorVariant).delete(synchronize_session=False)
    for row in colors:
        for variant_id in row["available_variants"]:
            session.add(ColorVariant(color_id=row["color_id"], variant_id=variant_id))
    prices = _rows("normalized/prices.json", "prices")
    for row in prices:
        _upsert(session, Price, row["price_id"], variant_id=row["variant_id"], list_vnd=row["list_vnd"],
                current_vnd=row.get("current_vnd"), effective_from=row["effective_from"],
                source_id=row["source_id"], verification_status=row["verification_status"])

    warranties = _rows("normalized/warranties.json", "warranties")
    for row in warranties:
        for vehicle_id in row["vehicle_ids"]:
            _upsert(session, Warranty, f"{vehicle_id}:{row['usage_type']}", vehicle_id=vehicle_id,
                    usage_type=row["usage_type"], vehicle_years=row["vehicle_warranty"].get("years"),
                    vehicle_km=row["vehicle_warranty"].get("km"),
                    battery_years=row["battery_warranty"].get("years"),
                    battery_km=row["battery_warranty"].get("km"), source_id=row["source_id"],
                    verification_status=row["verification_status"])

    documents = _rows("knowledge/documents.json", "documents")
    for row in documents:
        _upsert(session, Document, row["document_id"], title=row["title"], source_id=row["source_id"],
                source_url=row.get("source_url"), raw_capture=row.get("raw_capture"), status=row["status"])
    chunks = _rows("knowledge/chunks.json", "chunks")
    for row in chunks:
        _upsert(session, DocumentChunk, row["chunk_id"], document_id=row["document_id"],
                source_id=row["source_id"], topic=row["topic"], section=row["section"],
                content=row["content"], source_url=row.get("source_url"),
                vehicle_ids=row.get("vehicle_ids", []))
    session.commit()
    return {"variant_features": sum(len(row["availability"]) for row in features),
            "parts": len(parts), "part_features": sum(len(row["feature_ids"]) for row in _rows("processed/part_feature_map.json", "mappings")),
            "part_vehicles": sum(len(row.get("applicable_vehicles", [])) for row in parts),
            "colors": len(colors), "color_variants": sum(len(row["available_variants"]) for row in colors),
            "prices": len(prices),
            "warranties": sum(len(row["vehicle_ids"]) for row in warranties),
            "documents": len(documents), "document_chunks": len(chunks)}
