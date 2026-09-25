"""Agent state schema cho LangGraph - mở rộng để hỗ trợ recommendation flow."""

from __future__ import annotations

from typing import TypedDict

from src.models.recommendation_schemas import (
    CustomerProfile,
    RecommendationCandidate,
    RecommendationConflict,
    UsageType,
)


class IntentType(TypedDict):
    """Enum values for user intent classification."""
    PROFILE_UPDATE: str
    RECOMMENDATION: str
    COMPARE: str
    FACTUAL_QA: str
    CONSULTANT_HANDOFF: str


class ExtractedProfile(TypedDict, total=False):
    """Profile được bóc tách từ câu hỏi hiện tại của user."""
    budget_max_vnd: int | None
    seat_count: int | None
    usage: UsageType | None
    usage_modes: list[str]
    daily_distance_km: float | None
    required_features: list[str]


class Constraints(TypedDict, total=False):
    """Hard constraints cho recommendation."""
    budget_max_vnd: int | None
    seats_min: int | None
    range_min_km: float | None
    required_features: list[str]


class AgentState(TypedDict, total=False):
    """State schema cho LangGraph agent.

    Mỗi node đọc và ghi vào state này.
    total=False cho phép tất cả fields là optional.
    """

    # === Input fields ===
    query: str  # Câu chat hiện tại của user
    history: list[dict] | None  # Lịch sử hội thoại trước đó
    current_profile: CustomerProfile | None  # Profile từ UI

    # === Processing fields ===
    intent: str | None  # Phân loại ý định: profile_update, recommendation, compare, factual_qa, consultant_handoff
    extracted_profile: ExtractedProfile | None  # Thông tin vừa bóc tách từ lượt này
    customer_profile: CustomerProfile | None  # Profile tích lũy (sau khi merge extracted + current)
    constraints: Constraints | None  # Ràng buộc cứng

    # === Recommendation fields ===
    recommendations: list[RecommendationCandidate] | None  # Từ RecommendationService
    conflicts: list[RecommendationConflict] | None  # Mâu thuẫn ràng buộc

    # === Output fields ===
    response: str  # Câu trả lời tự nhiên cuối cùng cho user
    needs_clarification: bool  # Cần hỏi thêm thông tin
    clarification_question: str | None  # Câu hỏi làm rõ

    # === System fields ===
    error: str | None
    metadata: dict | None
    guardrail_blocked: bool | None  # True nếu bị guardrails chặn
