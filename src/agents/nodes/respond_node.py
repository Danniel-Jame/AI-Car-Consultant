"""Response node - tạo câu trả lời thân thiện bằng tiếng Việt."""

import json
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from src.agents.state import AgentState
from src.config import get_settings


RESPOND_SYSTEM_PROMPT = """Bạn là AI tư vấn xe VinFast. Tạo câu trả lời thân thiện bằng tiếng Việt.

## Nguyên tắc:
1. Trả lời tự nhiên, thân thiện như đang nói chuyện với khách hàng
2. Giải thích rõ lý do gợi ý từng xe
3. Nêu điểm đánh đổi (trade-offs) một cách trung thực
4. Nếu có conflict, thông báo rõ ràng và đề xuất giải pháp
5. Dùng ngôn ngữ của người Việt

## Context có thể có:
- recommendations: Danh sách xe gợi ý (có score, lý do, trade-offs)
- conflicts: Các mâu thuẫn ràng buộc
- extracted_profile: Thông tin vừa bóc tách
- intent: Loại intent ban đầu

Trả về JSON format:
{
  "response": "Câu trả lời hoàn chỉnh bằng tiếng Việt",
  "suggested_action": "Hành động tiếp theo (nếu có)"
}

Chỉ trả về JSON, không thêm giải thích."""


def _format_price(price_vnd: int) -> str:
    """Format price to readable Vietnamese format."""
    if price_vnd >= 1_000_000_000:
        billions = price_vnd / 1_000_000_000
        return f"{billions:.1f} tỷ VND"
    else:
        millions = price_vnd / 1_000_000
        return f"{millions:.0f} triệu VND"


def _format_range(range_km: float | None) -> str:
    """Format range to readable format."""
    if range_km is None:
        return "không có thông tin"
    return f"{range_km:.0f} km"


def _build_candidates_context(candidates: list[dict]) -> str:
    """Build context string from recommendation candidates."""
    if not candidates:
        return "Không có xe phù hợp."

    lines = []
    for i, c in enumerate(candidates, 1):
        price = _format_price(c.get("price_vnd", 0))
        range_val = _format_range(c.get("range_km"))
        seats = c.get("seat_count", "N/A")

        lines.append(f"{i}. Xe {c.get('vehicle_id', 'N/A')}")
        lines.append(f"   - Giá: {price}")
        lines.append(f"   - Số chỗ: {seats}")
        lines.append(f"   - Tầm hoạt động: {range_val}")

        if c.get("match_reasons"):
            reasons = "; ".join(c["match_reasons"][:3])
            lines.append(f"   - Lý do: {reasons}")

        if c.get("trade_offs"):
            tradeoffs = "; ".join(c["trade_offs"][:2])
            lines.append(f"   - Lưu ý: {tradeoffs}")

        lines.append("")

    return "\n".join(lines)


def _build_conflicts_context(conflicts: list[dict]) -> str:
    """Build context string from conflicts."""
    if not conflicts:
        return ""

    lines = ["⚠️ Một số ràng buộc không thỏa mãn:"]
    for conflict in conflicts:
        constraint = conflict.get("constraint", "unknown")
        message = conflict.get("message", "")
        lines.append(f"- {message}")

    return "\n".join(lines)


def _build_profile_context(extracted: dict | None) -> str:
    """Build context string from extracted profile."""
    if not extracted:
        return "Chưa có thông tin nhu cầu."

    parts = []
    if extracted.get("budget_max_vnd"):
        parts.append(f"Ngân sách: {_format_price(extracted['budget_max_vnd'])}")
    if extracted.get("seat_count"):
        parts.append(f"Số chỗ: {extracted['seat_count']} chỗ")
    if extracted.get("usage"):
        parts.append(f"Mục đích: {extracted['usage']}")

    return ", ".join(parts) if parts else "Chưa có thông tin nhu cầu."


async def respond_node(state: AgentState) -> dict:
    """Tạo câu trả lời tự nhiên cho user.

    Args:
        state: Current agent state

    Returns:
        Dict với 'response'
    """
    intent = state.get("intent", "factual_qa")
    needs_clarification = state.get("needs_clarification", False)
    clarification_question = state.get("clarification_question")
    recommendations = state.get("recommendations")
    conflicts = state.get("conflicts")
    extracted_profile = state.get("extracted_profile")
    error = state.get("error")
    guardrail_blocked = state.get("guardrail_blocked", False)

    # Handle guardrail block
    if guardrail_blocked:
        return {
            "response": "Xin lỗi, câu hỏi của bạn không phù hợp với mục đích tư vấn xe VinFast. Vui lòng đặt câu hỏi khác nhé!"
        }

    # Handle errors
    if error:
        return {
            "response": f"Xin lỗi, đã có lỗi xảy ra: {error}. Vui lòng thử lại sau."
        }

    # Handle clarification questions
    if needs_clarification and clarification_question:
        return {
            "response": clarification_question
        }

    # Handle factual QA (direct answers without recommendation)
    if intent == "factual_qa":
        return await _handle_factual_qa(state)

    # Handle comparison requests
    if intent == "compare":
        return {
            "response": "Bạn muốn so sánh những dòng xe nào? Hãy cho tôi biết tên các dòng xe bạn muốn so sánh nhé!"
        }

    # Handle consultant handoff
    if intent == "consultant_handoff":
        return {
            "response": "Cảm ơn bạn! Tôi sẽ chuyển yêu cầu đến đội ngũ tư vấn viên. Bạn có thể để lại số điện thoại hoặc email để chúng tôi liên hệ nhé!"
        }

    # Handle recommendations
    if recommendations or conflicts:
        return await _handle_recommendation(state)

    # Default fallback
    return {
        "response": "Cảm ơn bạn! Bạn có thể cho biết thêm về nhu cầu sử dụng xe để tôi tư vấn phù hợp hơn không?"
    }


async def _handle_factual_qa(state: AgentState) -> dict:
    """Handle factual question answering."""
    query = state.get("query", "")

    try:
        settings = get_settings()
        llm = ChatOpenAI(
            model=settings.model_name,
            api_key=settings.openai_api_key,
            temperature=0.3,
        )

        response = await llm.ainvoke([
            SystemMessage(content="""Bạn là AI tư vấn xe VinFast. Trả lời câu hỏi thông số kỹ thuật dựa trên thông tin chính thức.

            Nếu bạn không biết thông tin cụ thể, hãy nói rõ và gợi ý user kiểm tra website chính thức VinFast.
            Trả lời ngắn gọn, thân thiện, bằng tiếng Việt."""),
            HumanMessage(content=f"Câu hỏi: {query}")
        ])

        return {
            "response": response.content.strip()
        }

    except Exception as e:
        return {
            "response": "Xin lỗi, tôi không thể trả lời câu hỏi này lúc này. Bạn có thể kiểm tra website VinFast để biết thêm chi tiết."
        }


async def _handle_recommendation(state: AgentState) -> dict:
    """Handle recommendation response generation."""
    recommendations = state.get("recommendations", [])
    conflicts = state.get("conflicts", [])
    extracted_profile = state.get("extracted_profile")

    # Convert to dict if Pydantic models
    rec_list = []
    for r in recommendations:
        if hasattr(r, "model_dump"):
            rec_list.append(r.model_dump())
        elif hasattr(r, "dict"):
            rec_list.append(r.dict())
        else:
            rec_list.append(r)

    conf_list = []
    for c in conflicts:
        if hasattr(c, "model_dump"):
            conf_list.append(c.model_dump())
        elif hasattr(c, "dict"):
            conf_list.append(c.dict())
        else:
            conf_list.append(c)

    try:
        settings = get_settings()
        llm = ChatOpenAI(
            model=settings.model_name,
            api_key=settings.openai_api_key,
            temperature=0.3,
        )

        candidates_context = _build_candidates_context(rec_list)
        conflicts_context = _build_conflicts_context(conf_list)
        profile_context = _build_profile_context(extracted_profile)

        response = await llm.ainvoke([
            SystemMessage(content=RESPOND_SYSTEM_PROMPT),
            HumanMessage(content=f"""Nhu cầu của khách: {profile_context}

Xe gợi ý:
{candidates_context}

{conflicts_context}

Hãy tạo câu trả lời tự nhiên, thân thiện.""")
        ])

        content = response.content.strip()

        # Extract JSON
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        result = json.loads(content)
        return {
            "response": result.get("response", content)
        }

    except Exception:
        # Fallback: simple response
        return _build_simple_response(rec_list, conf_list)


def _build_simple_response(candidates: list[dict], conflicts: list[dict]) -> dict:
    """Build simple response without LLM."""
    if conflicts and not candidates:
        conflict_msgs = [c.get("message", "Không có xe phù hợp") for c in conflicts]
        return {
            "response": f"Xin lỗi, không có xe nào trong VinFast Catalog phù hợp với yêu cầu của bạn. {'. '.join(conflict_msgs)}"
        }

    if not candidates:
        return {
            "response": "Cảm ơn bạn! Để tư vấn xe phù hợp, bạn có thể cho biết ngân sách và số người thường đi cùng không?"
        }

    lines = ["Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau:"]

    for i, c in enumerate(candidates[:3], 1):
        price = _format_price(c.get("price_vnd", 0))
        vehicle_id = c.get("vehicle_id", "N/A")
        reasons = c.get("match_reasons", [])
        reason_text = reasons[0] if reasons else "Phù hợp với nhu cầu"
        lines.append(f"{i}. **{vehicle_id}** - {price}")
        lines.append(f"   {reason_text}")

    lines.append("")
    lines.append("Bạn muốn tìm hiểu thêm về dòng xe nào không?")

    return {
        "response": "\n".join(lines)
    }
