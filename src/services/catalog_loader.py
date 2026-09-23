import json
from pathlib import Path

from pydantic import ValidationError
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


def read_catalog_document(path: Path) -> CatalogDocument:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"invalid JSON in {path}: {exc}") from exc
    try:
        return CatalogDocument.model_validate(raw)
    except ValidationError as exc:
        raise ValueError(f"invalid catalog document {path}:\n{exc}") from exc


def _assign(instance, values: dict) -> None:
    for key, value in values.items():
        setattr(instance, key, value)


def load_catalog_document(session: Session, document: CatalogDocument, *, dry_run: bool = False) -> dict[str, int]:
    counts = {"sources": 0, "vehicles": 0, "variants": 0, "features": 0, "facts": 0, "assets": 0, "hotspots": 0}
    try:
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
        else:
            session.commit()
    except Exception:
        session.rollback()
        raise
    return counts
