"""Questioner node - adaptive questioning để làm rõ nhu cầu."""

from typing import Literal

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from src.agents.state import AgentState
from src.config import get_settings


QUESTIONER_SYSTEM_PROMPT = """Bạn là AI tư vấn xe VinFast. Nếu thiếu thông tin quan trọng, đặt tối đa 1 câu hỏi để làm rõ.

## Thông tin bắt buộc cho recommendation:
1. **Ngân sách** - Cần biết budget_max_vnd
2. **Số chỗ ngồi** - Cần biết seat_count (hoặc suy ra từ số người)

## Quy tắc QUAN TRỌNG:
- Nếu user chỉ cung cấp ngân sách mà KHÔNG có số chỗ -> HỎI về số người đi cùng
- Nếu user chỉ cung cấp số chỗ mà KHÔNG có ngân sách -> HỎI về ngân sách
- Nếu thiếu cả hai -> HỎI về ngân sách trước (ưu tiên)
- Nếu đã có đủ thông tin cần thiết -> needs_clarification = false
- Đặt TỐI ĐA 1 câu hỏi mỗi lượt
- Câu hỏi phải tự nhiên, thân thiện bằng tiếng Việt
- KHÔNG bao giờ recommend xe khi thiếu thông tin bắt buộc

Trả về JSON:
{
  "needs_clarification": true/false,
  "question": "Câu hỏi làm rõ (nếu cần)",
  "priority_field": "budget|seats" (trường cần hỏi)
}

Chỉ trả về JSON, không thêm giải thích."""


# Mapping từ extracted_profile fields -> field labels
FIELD_LABELS = {
    "budget_max_vnd": "ngân sách",
    "seat_count": "số chỗ ngồi",
    "usage": "mục đích sử dụng",
}


def _build_profile_summary(extracted_profile: dict | None, current_profile: dict | None) -> str:
    """Build a summary string of what we know."""
    summary = []

    if current_profile:
        if current_profile.get("budget_max_vnd"):
            budget = current_profile["budget_max_vnd"]
            if budget >= 1_000_000_000:
                summary.append(f"Ngân sách: {budget / 1_000_000_000:.1f} tỷ VND")
            else:
                summary.append(f"Ngân sách: {budget / 1_000_000:.0f} triệu VND")

        if current_profile.get("seat_count"):
            summary.append(f"Số chỗ: {current_profile['seat_count']} chỗ")

        if current_profile.get("usage"):
            summary.append(f"Mục đích: {current_profile['usage']}")

    if extracted_profile:
        if extracted_profile.get("budget_max_vnd"):
            budget = extracted_profile["budget_max_vnd"]
            if budget >= 1_000_000_000:
                summary.append(f"Ngân sách mới: {budget / 1_000_000_000:.1f} tỷ VND")
            else:
                summary.append(f"Ngân sách mới: {budget / 1_000_000:.0f} triệu VND")

        if extracted_profile.get("seat_count"):
            summary.append(f"Số chỗ mới: {extracted_profile['seat_count']} chỗ")

    return "\n".join(summary) if summary else "Chưa có thông tin"


async def questioner_node(state: AgentState) -> dict:
    """Xác định xem cần hỏi thêm thông tin không.

    Args:
        state: Current agent state

    Returns:
        Dict với 'needs_clarification', 'clarification_question'
    """
    intent = state.get("intent")

    # Skip questioning for these intents
    if intent in ["factual_qa", "compare", "consultant_handoff"]:
        return {
            "needs_clarification": False,
            "clarification_question": None
        }

    # For recommendation intent, check if we have enough info
    extracted = state.get("extracted_profile")
    current = state.get("current_profile")

    # Convert to dict if Pydantic models
    extracted_dict = _model_to_dict(extracted) if extracted else None
    current_dict = _model_to_dict(current) if current else None

    # Also check passenger_count (alias for seat_count)
    def _get_seats(d: dict | None) -> int | None:
        if not d:
            return None
        return d.get("seat_count") or d.get("passenger_count")

    # Check if we have essential info
    has_budget = (extracted_dict and extracted_dict.get("budget_max_vnd")) or \
                 (current_dict and current_dict.get("budget_max_vnd"))
    has_seats = _get_seats(extracted_dict) or _get_seats(current_dict)

    # If we have BOTH budget and seats, no clarification needed
    if has_budget and has_seats:
        return {
            "needs_clarification": False,
            "clarification_question": None
        }

    # If missing critical info, ALWAYS ask via rule-based (don't rely on LLM)
    if not has_budget and not has_seats:
        return {
            "needs_clarification": True,
            "clarification_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?"
        }
    elif not has_seats:
        return {
            "needs_clarification": True,
            "clarification_question": "Thường có bao nhiêu người đi cùng xe ạ?"
        }
    elif not has_budget:
        return {
            "needs_clarification": True,
            "clarification_question": "Bạn dự kiến ngân sách khoảng bao nhiêu ạ?"
        }

    # Try LLM-based question generation
    try:
        settings = get_settings()
        llm = ChatOpenAI(
            model=settings.model_name,
            api_key=settings.openai_api_key,
            temperature=0.3,
        )

        profile_summary = _build_profile_summary(extracted_dict, current_dict)

        response = await llm.ainvoke([
            SystemMessage(content=QUESTIONER_SYSTEM_PROMPT),
            HumanMessage(content=f"""Thông tin hiện có:
{profile_summary}

Câu hỏi gốc của user: {state.get('query', '')}
Intent: {intent}""")
        ])

        content = response.content.strip()

        # Extract JSON
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        import json
        result = json.loads(content)

        return {
            "needs_clarification": result.get("needs_clarification", False),
            "clarification_question": result.get("question"),
        }

    except Exception:
        # Fallback: simple rule-based questioning
        return _rule_based_question(has_budget, has_seats)


def _model_to_dict(model) -> dict | None:
    """Convert Pydantic model to dict."""
    if model is None:
        return None
    if hasattr(model, "model_dump"):
        return model.model_dump()
    if hasattr(model, "dict"):
        return model.dict()
    return dict(model) if hasattr(model, "__iter__") else None


def _rule_based_question(has_budget: bool, has_seats: bool) -> dict:
    """Simple rule-based questioning fallback."""
    if not has_budget and not has_seats:
        return {
            "needs_clarification": True,
            "clarification_question": "Bạn có thể cho biết ngân sách dự kiến và số người thường đi cùng không ạ?"
        }
    elif not has_budget:
        return {
            "needs_clarification": True,
            "clarification_question": "Bạn dự kiến ngân sách khoảng bao nhiêu ạ?"
        }
    elif not has_seats:
        return {
            "needs_clarification": True,
            "clarification_question": "Thường có bao nhiêu người đi cùng xe ạ?"
        }

    return {
        "needs_clarification": False,
        "clarification_question": None
    }
