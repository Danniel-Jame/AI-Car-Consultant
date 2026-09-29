"""Chat API schemas - Request và Response models."""

from typing import Any

from pydantic import BaseModel, Field

from src.models.recommendation_schemas import CustomerProfile, RecommendationCandidate, RecommendationConflict


class ChatRequest(BaseModel):
    """Request model cho chat endpoint."""
    message: str = Field(..., min_length=1, max_length=5000, description="Tin nhắn từ user")
    history: list[dict[str, Any]] | None = Field(default=None, description="Lịch sử trò chuyện trước đó")
    current_profile: CustomerProfile | None = Field(default=None, description="Profile hiện tại từ UI")
    ui_context: dict[str, Any] | None = Field(default=None, description="Context từ UI (xe đang xem, etc.)")
    session_id: str | None = Field(default=None, description="Session ID để track conversation")


class ChatResponse(BaseModel):
    """Response model cho chat endpoint."""
    response: str = Field(..., description="Phản hồi từ agent")
    intent: str | None = Field(default=None, description="Intent đã phân loại")
    extracted_profile: dict | None = Field(default=None, description="Profile bóc tách từ query")
    recommendations: list[RecommendationCandidate] | None = Field(default=None, description="Danh sách xe gợi ý")
    conflicts: list[RecommendationConflict] | None = Field(default=None, description="Các mâu thuẫn ràng buộc")
    needs_clarification: bool = Field(default=False, description="Cần hỏi thêm thông tin")
    guardrail_blocked: bool = Field(default=False, description="Query bị guardrails chặn")
    session_id: str | None = None
    message_id: str | None = None
    customer_profile: CustomerProfile | None = None
    current_state: str = "START"
