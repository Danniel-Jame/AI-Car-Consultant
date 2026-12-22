"""Repository for querying parts and their feature/spec relationships."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import CatalogFact, Feature, VariantFeature, Vehicle, VehicleVariant
from src.models.foundation import Part, PartFeature, PartVehicle


class PartRepository:
    def __init__(self, session: Session):
        self.session = session

    def list_parts_for_vehicle(self, vehicle_id: str) -> list[Part]:
        """Return all parts applicable to a vehicle, ordered by category."""
        query = (
            select(Part)
            .join(PartVehicle, PartVehicle.part_id == Part.id)
            .where(PartVehicle.vehicle_id == vehicle_id)
            .order_by(Part.category, Part.name)
        )
        return list(self.session.scalars(query))

    def get_part(self, part_id: str) -> Part | None:
        return self.session.get(Part, part_id)

    def get_part_features(
        self, part_id: str, variant_id: str | None = None
    ) -> list[dict]:
        """Return features linked to a part, optionally with per-variant availability."""
        query = (
            select(Feature, PartFeature)
            .join(PartFeature, PartFeature.feature_id == Feature.id)
            .where(PartFeature.part_id == part_id)
            .order_by(Feature.category, Feature.name)
        )
        rows = self.session.execute(query).all()

        results = []
        for feature, _link in rows:
            entry = {
                "code": feature.code,
                "name": feature.name,
                "category": feature.category,
                "available": None,
                "value": None,
                "verification_status": "MISSING",
            }
            if variant_id:
                vf = self.session.get(VariantFeature, (variant_id, feature.id))
                if vf:
                    entry["available"] = vf.available
                    entry["value"] = vf.value
                    entry["verification_status"] = vf.verification_status or "MISSING"
            results.append(entry)
        return results

    def get_part_specs(
        self, part: Part, variant_id: str
    ) -> list[dict]:
        """Return fact-table specs for fields referenced by a part's related_spec_fields."""
        spec_fields = part.related_spec_fields or []
        if not spec_fields:
            return []

        query = (
            select(CatalogFact)
            .where(
                CatalogFact.vehicle_variant_id == variant_id,
                CatalogFact.attribute.in_(spec_fields),
                CatalogFact.verification_status.in_(["verified", "VERIFIED"]),
            )
            .order_by(CatalogFact.attribute)
        )
        facts = list(self.session.scalars(query))

        return [
            {
                "field": fact.attribute,
                "value_numeric": float(fact.value_numeric) if fact.value_numeric is not None else None,
                "value_text": fact.value_text,
                "unit": fact.unit,
                "measurement_standard": fact.measurement_standard,
                "verification_status": fact.verification_status,
            }
            for fact in facts
        ]

    def vehicle_exists(self, vehicle_id: str) -> bool:
        return self.session.get(Vehicle, vehicle_id) is not None

    def get_default_variant_id(self, vehicle_id: str) -> str | None:
        """Return the first active variant for a vehicle (cheapest by price)."""
        query = (
            select(VehicleVariant.id)
            .where(
                VehicleVariant.vehicle_id == vehicle_id,
                VehicleVariant.active.is_(True),
            )
            .order_by(VehicleVariant.price_vnd)
            .limit(1)
        )
        return self.session.scalar(query)
