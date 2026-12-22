"""Public showroom directory (test-drive and consultation forms pick from it)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.showroom import CITY_LABELS, Showroom

router = APIRouter(tags=["showrooms"])


class ShowroomItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    city: str
    city_name: str | None = None
    address: str
    phone: str | None = None
    opening_hours: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    active: bool = True


def to_item(showroom: Showroom) -> ShowroomItem:
    item = ShowroomItem.model_validate(showroom)
    item.city_name = CITY_LABELS.get(showroom.city, showroom.city)
    return item


@router.get("/showrooms", response_model=list[ShowroomItem])
def list_showrooms(db: Session = Depends(get_db),
                   city: Annotated[str | None, Query(max_length=20)] = None) -> list[ShowroomItem]:
    query = select(Showroom).where(Showroom.active.is_(True)).order_by(Showroom.city, Showroom.name)
    if city:
        query = query.where(Showroom.city == city)
    return [to_item(item) for item in db.scalars(query)]
