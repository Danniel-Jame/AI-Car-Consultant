"""Agent state schema cho LangGraph - mở rộng để hỗ trợ recommendation flow."""

from __future__ import annotations

from typing import TypedDict

from src.models.recommendation_schemas import (
    CustomerProfile,
    RecommendationCandidate,
    RecommendationConflict,
    UsageType,
)


from typing import Annotated
from typing_extensions import TypedDict
from langgraph.graph.message import add_messages
from langchain_core.messages import BaseMessage
from src.models.recommendation_schemas import CustomerProfile, RecommendationCandidate, RecommendationConflict, UsageType

class AgentState(TypedDict):
    """State schema cho LangGraph agent hỗ trợ Tool Calling và Message History."""
    messages: Annotated[list[BaseMessage], add_messages]
    session_id: str | None
    
    # Profile & State Machine
    customer_profile: CustomerProfile | None
    current_state: str | None # START, NEED_DISCOVERY, NEED_CONFIRMATION, RETRIEVAL, RECOMMENDATION, EXPLANATION, COMPARE, TCO, NEXT_ACTION, LEAD
    
    # Internal variables for processing
    missing_fields: list[str] | None
    recommendations: list[RecommendationCandidate] | None
    conflicts: list[RecommendationConflict] | None
    error: str | None
    guardrail_blocked: bool | None
