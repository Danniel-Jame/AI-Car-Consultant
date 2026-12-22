import json
from datetime import UTC, date, datetime, time
from pathlib import Path
from typing import Any

from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.models.catalog import (
    CatalogFact,
    Feature,
    Hotspot,
    Source,
    VariantFeature,
    Vehicle,
    VehicleAsset,
    VehicleVariant,
)
from src.models.catalog_schemas import CatalogDocument


def _as_datetime(value: str | None, fallback: str) -> str:
    raw = value or fallback
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00")).isoformat()
    except ValueError:
        return datetime.combine(date.fromisoformat(raw), time.min, tzinfo=UTC).isoformat()


def _official_seed_to_catalog(raw: dict[str, Any]) -> dict[str, Any]:
    """Adapt the handed-off Catalog seed to the existing loader contract."""
    verified_at = raw["verified_at"]
    market = raw.get("market", "VN")

    sources = [
        {
            "id": source["source_id"],
            "name": source["source_type"].replace("_", " ").title(),
            "priority": 10,
            "published_at": _as_datetime(source.get("verified_at"), verified_at),
        }
        for source in raw["sources"]
    ]

    vehicles = []
    for source_vehicle in raw["vehicles"]:
        vehicle_id = source_vehicle["vehicle_id"]
        description_parts = [source_vehicle.get("vehicle_type"), source_vehicle.get("fuel_type")]
        if source_vehicle.get("generation"):
            description_parts.append(source_vehicle["generation"])

        variants = []
        for source_variant in source_vehicle.get("variants", []):
            variant_id = source_variant["variant_id"]
            price = source_variant["price"]
            range_data = source_variant.get("range")
            battery = source_variant.get("battery")
            price_verified_at = _as_datetime(price.get("last_verified_at"), verified_at)
            facts = [
                {
                    "id": f"fact-{variant_id}-price-current",
                    "attribute": "price_vnd",
                    "value_numeric": price["current_vnd"],
                    "unit": "VND",
                    "source_id": price["source_id"],
                    "effective_from": price_verified_at,
                    "last_verified_at": price_verified_at,
                },
                {
                    "id": f"fact-{variant_id}-price-list",
                    "attribute": "list_price_vnd",
                    "value_numeric": price["list_vnd"],
                    "unit": "VND",
                    "source_id": price["source_id"],
                    "effective_from": price_verified_at,
                    "last_verified_at": price_verified_at,
                },
                {
                    "id": f"fact-{variant_id}-price-kind",
                    "attribute": "price_kind",
                    "value_text": price["price_kind"],
                    "source_id": price["source_id"],
                    "effective_from": price_verified_at,
                    "last_verified_at": price_verified_at,
                },
            ]
            if range_data:
                fact_verified_at = _as_datetime(range_data.get("last_verified_at"), verified_at)
                facts.extend(
                    [
                        {
                            "id": f"fact-{variant_id}-range",
                            "attribute": "range_km",
                            "value_numeric": range_data["value_km"],
                            "unit": "km",
                            "source_id": range_data["source_id"],
                            "effective_from": fact_verified_at,
                            "last_verified_at": fact_verified_at,
                        },
                        {
                            "id": f"fact-{variant_id}-range-standard",
                            "attribute": "range_standard",
                            "value_text": range_data["standard"],
                            "source_id": range_data["source_id"],
                            "effective_from": fact_verified_at,
                            "last_verified_at": fact_verified_at,
                        },
                    ]
                )
            if battery:
                fact_verified_at = _as_datetime(battery.get("last_verified_at"), verified_at)
                facts.append(
                    {
                        "id": f"fact-{variant_id}-battery",
                        "attribute": "battery_kwh",
                        "value_numeric": battery["usable_kwh"],
                        "unit": "kWh",
                        "source_id": battery["source_id"],
                        "effective_from": fact_verified_at,
                        "last_verified_at": fact_verified_at,
                    }
                )

            variants.append(
                {
                    "id": variant_id,
                    "slug": variant_id,
                    "name": source_variant["name"],
                    "price_vnd": price["current_vnd"],
                    "seat_count": source_vehicle["seat_count"],
                    "range_km": range_data["value_km"] if range_data else None,
                    "battery_kwh": battery["usable_kwh"] if battery else None,
                    "active": source_variant.get("active", True),
                    "features": [
                        {
                            "code": code,
                            "name": code.replace("_", " ").title(),
                            "category": "catalog",
                            "value": "included",
                        }
                        for code in source_variant.get("features", [])
                    ],
                    "facts": facts,
                    "assets": [],
                }
            )

        vehicles.append(
            {
                "id": vehicle_id,
                "slug": vehicle_id,
                "name": source_vehicle["model"],
                "brand": source_vehicle["make"],
                "body_type": source_vehicle.get("body_type") or (
                    "SUV" if "SUV" in source_vehicle.get("vehicle_type", "") else None
                ),
                "market": market,
                "description": " · ".join(item for item in description_parts if item),
                "active": any(variant["active"] for variant in variants),
                "variants": variants,
            }
        )

    return {"sources": sources, "vehicles": vehicles}


def read_catalog_document(path: Path) -> CatalogDocument:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"invalid JSON in {path}: {exc}") from exc
    if raw.get("schema_version") and raw.get("vehicles") and "vehicle_id" in raw["vehicles"][0]:
        try:
            raw = _official_seed_to_catalog(raw)
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError(f"invalid official catalog seed {path}: {exc}") from exc
    try:
        return CatalogDocument.model_validate(raw)
    except ValidationError as exc:
        raise ValueError(f"invalid catalog document {path}:\n{exc}") from exc


def _assign(instance, values: dict) -> None:
    for key, value in values.items():
        setattr(instance, key, value)


def _remove_stale_catalog_records(session: Session, document: CatalogDocument) -> None:
    """Treat a catalog document as a complete snapshot without relying on legacy IDs."""
    vehicle_ids = {vehicle.id for vehicle in document.vehicles}
    variant_ids = {variant.id for vehicle in document.vehicles for variant in vehicle.variants}
    _feature_ids = {
        f"feature-{feature.code}"
        for vehicle in document.vehicles
        for variant in vehicle.variants
        for feature in variant.features
    }
    _source_ids = {source.id for source in document.sources}

    for variant in session.scalars(select(VehicleVariant).where(VehicleVariant.id.not_in(variant_ids))).all():
        session.delete(variant)
    for vehicle in session.scalars(select(Vehicle).where(Vehicle.id.not_in(vehicle_ids))).all():
        session.delete(vehicle)
    session.flush()

    # Facts form a snapshot too: drop superseded rows for served variants
    # (e.g. legacy unprefixed ids) so grounded answers and compare read the
    # current sourced fact instead of a stale duplicate.
    doc_fact_ids = {fact.id for vehicle in document.vehicles for variant in vehicle.variants for fact in variant.facts}
    for fact in session.scalars(select(CatalogFact).where(CatalogFact.id.not_in(doc_fact_ids))).all():
        if fact.vehicle_variant_id in variant_ids:
            session.delete(fact)
    session.flush()

    # Assets form a snapshot too: drop images no longer in the serving
    # snapshot for served variants (hotspots cascade via the relationship).
    doc_asset_ids = {asset.id for vehicle in document.vehicles for variant in vehicle.variants for asset in variant.assets}
    for asset in session.scalars(select(VehicleAsset).where(VehicleAsset.id.not_in(doc_asset_ids))).all():
        if asset.vehicle_variant_id in variant_ids:
            session.delete(asset)
    session.flush()

    # Variant-feature links form a snapshot too. Clear them before dropping a
    # feature; otherwise SQLAlchemy tries to null a composite primary key.
    session.execute(delete(VariantFeature))
    session.flush()

    # Evidence tables may still reference a feature or source even when the
    # serving snapshot has no verified availability for it. Keep those rows;
    # the normalized foundation loader updates them by stable ID.


def load_catalog_document(session: Session, document: CatalogDocument, *, dry_run: bool = False,
                          commit: bool = True) -> dict[str, int]:
    counts = {"sources": 0, "vehicles": 0, "variants": 0, "features": 0, "facts": 0, "assets": 0, "hotspots": 0}
    try:
        _remove_stale_catalog_records(session, document)

        for item in document.sources:
            source = session.get(Source, item.id) or Source(id=item.id)
            _assign(source, item.model_dump(exclude={"id"}))
            session.add(source)
            counts["sources"] += 1

        for vehicle_input in document.vehicles:
            vehicle = session.get(Vehicle, vehicle_input.id) or Vehicle(id=vehicle_input.id)
            _assign(vehicle, vehicle_input.model_dump(exclude={"id", "variants"}))
            session.add(vehicle)
            counts["vehicles"] += 1

            for variant_input in vehicle_input.variants:
                variant = session.get(VehicleVariant, variant_input.id) or VehicleVariant(id=variant_input.id)
                values = variant_input.model_dump(exclude={"id", "features", "facts", "assets"})
                _assign(variant, {**values, "vehicle_id": vehicle.id})
                session.add(variant)
                counts["variants"] += 1

                for feature_input in variant_input.features:
                    feature_id = f"feature-{feature_input.code}"
                    feature = session.get(Feature, feature_id) or Feature(id=feature_id)
                    _assign(feature, feature_input.model_dump(exclude={"value"}))
                    session.add(feature)
                    session.flush()
                    link = session.get(VariantFeature, (variant.id, feature.id)) or VariantFeature(
                        variant_id=variant.id, feature_id=feature.id
                    )
                    link.value = feature_input.value
                    link.available = True
                    link.verification_status = "VERIFIED"
                    session.add(link)
                    counts["features"] += 1

                for fact_input in variant_input.facts:
                    fact = session.get(CatalogFact, fact_input.id) or CatalogFact(id=fact_input.id)
                    _assign(
                        fact,
                        {**fact_input.model_dump(exclude={"id"}), "vehicle_variant_id": variant.id},
                    )
                    session.add(fact)
                    counts["facts"] += 1

                for asset_input in variant_input.assets:
                    asset = session.get(VehicleAsset, asset_input.id) or VehicleAsset(id=asset_input.id)
                    _assign(
                        asset,
                        {
                            **asset_input.model_dump(exclude={"id", "hotspots"}),
                            "vehicle_variant_id": variant.id,
                        },
                    )
                    session.add(asset)
                    counts["assets"] += 1

                    for hotspot_input in asset_input.hotspots:
                        hotspot = session.get(Hotspot, hotspot_input.id) or Hotspot(id=hotspot_input.id)
                        _assign(
                            hotspot,
                            {**hotspot_input.model_dump(exclude={"id"}), "asset_id": asset.id},
                        )
                        session.add(hotspot)
                        counts["hotspots"] += 1

        session.flush()
        if dry_run:
            session.rollback()
        elif commit:
            session.commit()
    except Exception:
        session.rollback()
        raise
    return counts
