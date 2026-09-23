from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.catalog_schemas import (
    CompareResponse,
    ExperienceResponse,
    FilterOptions,
    VariantDetail,
    VehicleDetail,
    VehicleListResponse,
)
from src.services.catalog import CatalogNotFoundError, CatalogService, CatalogValidationError

router = APIRouter(prefix="/catalog", tags=["catalog"])


def get_catalog_service(db: Session = Depends(get_db)) -> CatalogService:
    return CatalogService(db)


@router.get("/vehicles", response_model=VehicleListResponse)
def list_vehicles(
    service: Annotated[CatalogService, Depends(get_catalog_service)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    market: str | None = "VN",
    active: bool = True,
    min_seats: Annotated[int | None, Query(ge=1)] = None,
    max_price: Annotated[int | None, Query(gt=0)] = None,
    min_range_km: Annotated[int | None, Query(gt=0)] = None,
    feature: str | None = None,
    sort: str = "name_asc",
) -> VehicleListResponse:
    try:
        return service.list_vehicles(
            page=page,
            page_size=page_size,
            market=market,
            active=active,
            min_seats=min_seats,
            max_price=max_price,
            min_range_km=min_range_km,
            feature=feature,
            sort=sort,
        )
    except CatalogValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/filters", response_model=FilterOptions)
def filters(service: Annotated[CatalogService, Depends(get_catalog_service)]) -> FilterOptions:
    return service.get_filters()


@router.get("/vehicles/{identifier}", response_model=VehicleDetail)
def vehicle_detail(identifier: str, service: Annotated[CatalogService, Depends(get_catalog_service)]) -> VehicleDetail:
    try:
        return service.get_vehicle(identifier)
    except CatalogNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/variants/{identifier}", response_model=VariantDetail)
def variant_detail(identifier: str, service: Annotated[CatalogService, Depends(get_catalog_service)]) -> VariantDetail:
    try:
        return service.get_variant(identifier)
    except CatalogNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/compare", response_model=CompareResponse)
def compare(
    service: Annotated[CatalogService, Depends(get_catalog_service)],
    variant_ids: Annotated[list[str], Query()],
) -> CompareResponse:
    identifiers = [item for value in variant_ids for item in value.split(",") if item]
    try:
        return service.compare(identifiers)
    except CatalogNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except CatalogValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/variants/{identifier}/experience", response_model=ExperienceResponse)
def experience(identifier: str, service: Annotated[CatalogService, Depends(get_catalog_service)]) -> ExperienceResponse:
    try:
        return service.get_experience(identifier)
    except CatalogNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
