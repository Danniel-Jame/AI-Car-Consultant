"""Business logic for part queries — connects repository to API schemas."""

from sqlalchemy.orm import Session

from src.models.part_schemas import (
    PartFeatureResponse,
    PartListResponse,
    PartResponse,
    PartSpecResponse,
)
from src.repositories.part import PartRepository


class PartNotFoundError(LookupError):
    pass


class PartVehicleNotFoundError(LookupError):
    pass


class PartService:
    def __init__(self, session: Session):
        self.repository = PartRepository(session)

    def _build_part_response(
        self, part, *, variant_id: str | None = None
    ) -> PartResponse:
        features = self.repository.get_part_features(part.id, variant_id=variant_id)
        specs = (
            self.repository.get_part_specs(part, variant_id)
            if variant_id
            else []
        )
        return PartResponse(
            id=part.id,
            name=part.name,
            display_name_en=part.display_name_en,
            category=part.category,
            description=part.description,
            customer_need_tags=part.customer_need_tags or [],
            benefit_tags=part.benefit_tags or [],
            features=[PartFeatureResponse(**f) for f in features],
            specs=[PartSpecResponse(**s) for s in specs],
        )

    def list_parts(
        self, vehicle_id: str, *, variant_id: str | None = None
    ) -> PartListResponse:
        if not self.repository.vehicle_exists(vehicle_id):
            raise PartVehicleNotFoundError(f"vehicle '{vehicle_id}' was not found")

        effective_variant = variant_id or self.repository.get_default_variant_id(
            vehicle_id
        )
        parts = self.repository.list_parts_for_vehicle(vehicle_id)
        return PartListResponse(
            vehicle_id=vehicle_id,
            parts=[
                self._build_part_response(part, variant_id=effective_variant)
                for part in parts
            ],
        )

    def get_part(
        self, vehicle_id: str, part_id: str, *, variant_id: str | None = None
    ) -> PartResponse:
        if not self.repository.vehicle_exists(vehicle_id):
            raise PartVehicleNotFoundError(f"vehicle '{vehicle_id}' was not found")

        part = self.repository.get_part(part_id)
        if part is None:
            raise PartNotFoundError(f"part '{part_id}' was not found")

        effective_variant = variant_id or self.repository.get_default_variant_id(
            vehicle_id
        )
        return self._build_part_response(part, variant_id=effective_variant)
