from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

from src.models.recommendation_schemas import CustomerProfile

VariantId = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class SessionStateInput(BaseModel):
    customer_profile: CustomerProfile | None = None
    selected_variant_ids: list[VariantId] = Field(default_factory=list)
    recommended_variant_ids: list[VariantId] = Field(default_factory=list, max_length=3)
    compare_variant_ids: list[VariantId] = Field(default_factory=list, max_length=3)


class SessionState(SessionStateInput):
    session_id: str
    updated_at: datetime
    agent_stage: str = "START"
