"""Intent classification node - phân loại ý định của user."""

import json
import re

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from src.agents.state import AgentState
from src.config import get_settings

INTENT_SYSTEM_PROMPT = """Bạn là AI tư vấn xe VinFast. Phân loại ý định của user vào MỘT trong các loại sau:

1. **profile_update** - User cung cấp hoặc thay đổi thông tin cá nhân/nhu cầu:
   - Ngân sách: "700 triệu", "1 tỷ 2", "budget 800tr"
   - Số chỗ: "nhà 4 người", "cần xe 7 chỗ"
   - Mục đích: "đi phố", "về quê", "đi làm hàng ngày"

2. **recommendation** - User hỏi gợi ý xe:
   - "tư vấn xe", "gợi ý xe", "nên mua xe nào"
   - "cho tôi xem xe phù hợp"

3. **compare** - User muốn so sánh xe:
   - "so sánh VF6 và VF7"
   - "xe nào tốt hơn", "VF5 vs VF6"

4. **factual_qa** - User hỏi thông số kỹ thuật:
   - "VF9 sạc bao lâu", "pin bao nhiêu kWh"
   - "tầm hoạt động", "dung lượng pin"

5. **consultant_handoff** - User cần tư vấn chuyên sâu:
   - "gặp tư vấn viên", "cần người tư vấn"
   - "gọi điện cho tôi"

Trả về JSON format:
{"intent": "profile_update|recommendation|compare|factual_qa|consultant_handoff", "confidence": 0.0-1.0}

Chỉ trả về JSON, không thêm giải thích."""


async def intent_node(state: AgentState) -> dict:
    """Phân loại ý định của user.

    Args:
        state: Current agent state

    Returns:
        Dict với key 'intent' và 'metadata'
    """
    query = state.get("query", "")
    if not query:
        return {"intent": "factual_qa", "metadata": {"source": "empty_query"}}

    # Check for profile update signals FIRST (rule-based, no LLM needed)
    rule_intent = _rule_based_intent(query)
    if rule_intent in ("profile_update", "recommendation", "compare", "factual_qa"):
        return {
            "intent": rule_intent,
            "metadata": {"source": "rule_based_intent", "confidence": 1.0}
        }

    # For other intents, try LLM
    try:
        settings = get_settings()
        llm = ChatOpenAI(
            model=settings.model_name,
            api_key=settings.openai_api_key,
            temperature=0.1,
        )

        response = await llm.ainvoke([
            SystemMessage(content=INTENT_SYSTEM_PROMPT),
            HumanMessage(content=f"Câu hỏi của user: {query}")
        ])

        content = response.content.strip()

        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        result = json.loads(content)
        intent = result.get("intent", "factual_qa")
        confidence = result.get("confidence", 0.5)

        return {
            "intent": intent,
            "metadata": {
                "source": "llm_classification",
                "confidence": confidence,
                "raw_response": content
            }
        }

    except Exception:
        # Fallback: rule-based classification
        intent = _rule_based_intent(query)
        return {
            "intent": intent,
            "metadata": {
                "source": "rule_based_fallback",
            }
        }


def _rule_based_intent(query: str) -> str:
    """Rule-based intent classification (works with/without diacritics)."""
    query_lower = query.lower()

    # Resolve explicit catalog questions before broad budget/usage signals.
    if any(p in query_lower for p in ("so sánh", "so sanh", " vs ", "compare")):
        return "compare"
    if "bảo hành" in query_lower or "bao hanh" in query_lower:
        return "factual_qa"
    if re.search(r"\bvf\s*\d+\b", query_lower) and any(
        p in query_lower for p in ("giá", "gia", "pin", "kwh", "mã lực", "công suất", "mô men", "quãng đường", "tầm hoạt động", "sạc", "chiều dài", "chiều rộng", "chiều cao")
    ):
        return "factual_qa"

    # Check for profile update signals
    budget_patterns = ["triệu", "tỷ", "budget", "ngân sách", "giá", "trieu", "ty", "ngan sach", "gia"]
    seat_patterns = ["chỗ", "chỗ", "người", "cho", "nguoi", "chỗ", "cho"]
    usage_patterns = ["đi phố", "về quê", "đi làm", "gia đình", "đường dài", "di pho", "ve que", "di lam", "gia dinh", "duong dai"]
    range_patterns = ["range", "tầm hoạt động", "tầm xa", "tam hoat dong"]
    profile_update_patterns = ["7 chỗ", "5 chỗ", "4 người", "700 triệu", "7 cho", "5 cho", "4 nguoi", "700 trieu", "7 cho", "5 cho", "4 nguoi", "it nhat", "range"]

    for p in budget_patterns + seat_patterns + usage_patterns + range_patterns + profile_update_patterns:
        if p in query_lower:
            return "profile_update"

    # Check for recommendation signals
    recommend_patterns = ["tư vấn", "gợi ý", "nên mua", "phù hợp", "recommend", "xe nào", "tu van", "goi y", "nen mua", "phu hop", "xe nao hop"]
    if any(p in query_lower for p in recommend_patterns):
        return "recommendation"

    # Check for compare signals
    compare_patterns = ["so sánh", "vs", "với", "nào tốt hơn", "compare", "so sanh", "voi", "nao tot hon"]
    if any(p in query_lower for p in compare_patterns):
        return "compare"

    # Check for factual QA
    factual_patterns = ["sạc", "pin", "kwh", "km", "thông số", "dung lượng", "sac", "thong so", "dung luong", "pin"]
    if any(p in query_lower for p in factual_patterns):
        return "factual_qa"

    # Check for consultant handoff
    handoff_patterns = ["gặp", "tư vấn viên", "gọi điện", "gap", "tu van vien", "goi dien"]
    if any(p in query_lower for p in handoff_patterns):
        return "consultant_handoff"

    # Default to recommendation for general queries
    return "recommendation"
