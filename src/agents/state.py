"""The data passed between the consultation graph's nodes."""

from typing import Any, Literal, TypedDict

from src.models.recommendation_schemas import CustomerProfile, RecommendationCandidate, RecommendationConflict

AgentStage = Literal[
    "START", "NEED_DISCOVERY", "NEED_CONFIRMATION", "RETRIEVAL",
    "RECOMMENDATION", "EXPLANATION", "COMPARE", "TCO", "NEXT_ACTION",
    "LEAD", "TEST_DRIVE", "FEEDBACK_SUMMARY",
]

class ExtractedProfile(TypedDict, total=False):
    budget_max_vnd: int | None
    family_size: int | None
    seat_count: int | None
    usage: str | None
    usage_modes: list[str]
    daily_distance_km: float | None
    charging_availability: str | None
    priorities: list[str]
    required_features: list[str]
    range_min_km: float | None
    full_name: str | None
    phone: str | None
    email: str | None
    city: str | None

class Constraints(TypedDict, total=False):
    budget_max_vnd: int
    seats_min: int
    range_min_km: float
    required_features: list[str]

class AgentState(TypedDict, total=False):
    """State schema cho LangGraph agent.

    Mỗi node đọc và ghi vào state này.
    total=False cho phép tất cả fields là optional.
    """

    # === Input fields ===
    query: str  # Câu chat hiện tại của user
    history: list[dict] | None  # Lịch sử hội thoại trước đó
    session_id: str  # ID phiên trò chuyện
    current_profile: CustomerProfile | dict | None  # Profile từ UI hoặc DB
    ui_context: dict[str, Any]  # Ngữ cảnh UI (xe đang xem, page, etc.)

    # === Processing fields ===
    intent: str  # Phân loại ý định
    intent_topic: str  # NEW: Primary topic
    topics: list[str]  # NEW: All matching topics (multi-topic aware)
    # topic values: technical | financial | lifestyle | scenario | objection | competitor | aftersales | closing
    current_state: AgentStage  # Trạng thái trong state machine
    missing_fields: list[str]  # Các trường còn thiếu
    extracted_profile: ExtractedProfile | None  # Thông tin vừa bóc tách từ lượt này
    customer_profile: CustomerProfile | dict | None  # Profile tích lũy
    constraints: Constraints | None  # Ràng buộc cứng

    # === Recommendation fields ===
    recommendations: list[RecommendationCandidate] | None  # Từ RecommendationService
    conflicts: list[RecommendationConflict] | None  # Mâu thuẫn ràng buộc

    # === Retrieval fields (semantic search over catalog) ===
    retrieval_hits: list[dict] | None  # Top-k chunks từ semantic search
    retrieval_error: str | None

    # === Output fields ===
    response: str  # Câu trả lời tự nhiên cuối cùng cho user
    needs_clarification: bool  # Cần hỏi thêm thông tin
    clarification_question: str | None  # Câu hỏi làm rõ
    tco: dict[str, Any] | None  # Deterministic TCO result for tco intent
    sources: list[dict[str, Any]] | None  # Grounded sources for factual answers

    # === System fields ===
    error: str | None
    guardrail_blocked: bool
    metadata: dict[str, Any]
    db_session: Any

    # === Observability metrics (NEW từ Foundation PR) ===
    metrics: dict[str, Any]
    # metrics.keys:
    #   - intent_topic: str
    #   - knowledge_tokens: int
    #   - latency_ms: float
    #   - closing_level: int (1, 2, 3, 4a, 4b)
    #   - nba_action: str
    #   - disclaimer_shown: bool
