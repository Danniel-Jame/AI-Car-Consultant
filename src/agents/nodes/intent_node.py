"""Intent classification node - phân loại ý định của user với sự thấu hiểu ngữ cảnh."""

import json
import re

from langchain_core.messages import HumanMessage, SystemMessage

from src.agents.parser import normalize_text
from src.agents.state import AgentState
from src.agents.timing import invoke_llm

INTENT_SYSTEM_PROMPT = """Bạn là Chuyên viên AI phân loại ý định khách hàng cho VinFast Car Consultant.
Dựa vào tin nhắn hiện tại và lịch sử hội thoại (nếu có), phân loại vào MỘT trong các nhóm ý định sau:

1. **compare** - Khách hàng muốn so sánh các dòng xe, phiên bản, hoặc hỏi xe nào hơn:
   - Ví dụ: "so sánh VF6 và VF7", "VF5 với VF6 khác gì nhau", "nên lấy Eco hay Plus", "con nào đi xa hơn giữa VF 8 và VF 9"
   - Ưu tiên cao: Nếu có bất kỳ so sánh 2 xe trở lên thì LUÔN là compare.

2. **consultant_handoff** - Khách hàng muốn liên hệ tư vấn viên, lái thử, báo giá lăn bánh tận nơi:
   - Ví dụ: "gặp tư vấn viên", "cần người hỗ trợ", "gọi cho tôi", "đặt lịch lái thử", "showroom gần nhất"

3. **factual_qa** - Khách hàng hỏi thông tin kỹ thuật, pin, sạc, chi phí, chính sách bảo hành:
   - Ví dụ: "VF9 sạc bao lâu đầy", "pin VF8 dùng loại gì", "trạm sạc V-GREEN ở đâu", "xe điện đi ngập nước được không", "chi phí sạc pin 1 tháng bao nhiêu"

4. **profile_update** - Khách hàng chỉ cung cấp hoặc điều chỉnh ngân sách, số chỗ, nhu cầu cá nhân:
   - Ví dụ: "ngân sách mình 800 triệu", "nhà mình có 4 người", "mình cần xe 7 chỗ", "mình tăng ngân sách lên 1 tỷ"

5. **recommendation** - Khách hàng nhờ tư vấn dòng xe phù hợp với nhu cầu tổng thể:
   - Ví dụ: "tư vấn giúp tôi một xe đi làm", "mình đang tìm xe gia đình", "ngân sách 700tr nên mua xe gì", "gợi ý xe phù hợp"

6. **feedback_summary** - Khách hàng hỏi về mức độ hài lòng / đánh giá chung của người dùng với tư vấn viên AI:
   - Ví dụ: "mọi người đánh giá thế nào về tư vấn viên", "khách hàng có hài lòng không", "tỷ lệ hài lòng bao nhiêu"

Trả về DUY NHẤT một chuỗi JSON hợp lệ:
{"intent": "compare|consultant_handoff|factual_qa|profile_update|recommendation|feedback_summary", "confidence": 0.0-1.0}
"""


async def intent_node(state: AgentState) -> dict:
    """Phân loại ý định của user với ngữ cảnh đa lượt hội thoại.

    Args:
        state: Current agent state

    Returns:
        Dict với key 'intent' và 'metadata'
    """
    query = state.get("query", "").strip()
    if not query:
        return {"intent": "factual_qa", "metadata": {"source": "empty_query"}}

    # Fast rule check for clear compare signals
    q_lower = query.lower()
    if any(k in q_lower for k in ["so sánh", "so sanh", "vs", "khác gì nhau", "khac gi nhau", "hơn hay", "compare"]):
        return {
            "intent": "compare",
            "metadata": {"source": "fast_rule_compare", "confidence": 1.0},
        }

    # Fast check for handoff
    if any(k in q_lower for k in ["gặp tư vấn", "gap tu van", "gọi điện", "goi dien", "lái thử", "lai thu", "showroom", "liên hệ", "lien he"]):
        return {
            "intent": "consultant_handoff",
            "metadata": {"source": "fast_rule_handoff", "confidence": 1.0},
        }

    # Fast check for feedback/satisfaction summary requests — agent-level
    # telemetry questions ("đánh giá của mọi người", "khách hàng nói gì").
    # Two-condition gate so phrases like "đánh giá của khách" in unrelated
    # contexts (e.g. resale value conversation) don't steal the request.
    _FEEDBACK_AGGREGATE_TERMS = (
        r"\bty le hai long\b", r"\bsatisfaction rate\b", r"\bfeedback summary\b",
        r"\bmoi nguoi\b", r"\bcua khach hang\b", r"\bcua khach\b",
    )
    # Opinion / metric / verdict terms — at least one must appear alongside
    # an aggregate term to qualify as feedback_summary.
    _FEEDBACK_OPINION_TERMS = (
        r"\bdanh gia\b", r"\bnhan xet\b", r"\bphan hoi\b", r"\bhai long\b",
        r"\bkhong hai long\b",
    )
    q_norm = normalize_text(query)
    has_aggregate = any(re.search(t, q_norm) for t in _FEEDBACK_AGGREGATE_TERMS)
    has_opinion = any(re.search(t, q_norm) for t in _FEEDBACK_OPINION_TERMS)
    if has_aggregate and has_opinion:
        return {
            "intent": "feedback_summary",
            "metadata": {"source": "fast_rule_feedback_summary", "confidence": 1.0},
        }

    # Fast check for concrete budget / seat / distance update using extractor regex
    from src.agents.parser import extract_budget, extract_distance, extract_seats
    extracted_budget = extract_budget(query)
    extracted_seats = extract_seats(query)
    extracted_distance = extract_distance(query)

    # If the user explicitly provides a budget amount, seat requirement, distance or profile preferences,
    # it MUST be treated as profile_update so the profile is captured in State,
    # even if keywords like 'sạc', 'pin', or 'an toàn' are also present.
    if (
        extracted_budget is not None
        or extracted_seats is not None
        or extracted_distance is not None
        or any(k in q_lower for k in ["ưu tiên", "uu tien", "camera 360", "mỗi ngày", "moi ngay", "km/ngày", "km/ngay"])
    ):
        return {
            "intent": "profile_update",
            "metadata": {"source": "fast_rule_profile_concrete", "confidence": 1.0},
        }

    # Fast check for factual QA (pin, trạm sạc, sạc nhanh, lội nước...)
    # A phrase like "co sac tai nha" describes the customer, not the car, so the
    # charging keyword must not drag it into factual_qa and skip profile capture.
    _PROFILE_STATEMENT_MARKERS = (
        "co sac tai nha", "sac tai nha", "sac o nha", "sac duoc o nha", "sac o cong ty",
        "sac tai cong ty", "sac o noi lam viec", "khong co sac", "chua co sac",
    )
    if any(m in normalize_text(query) for m in _PROFILE_STATEMENT_MARKERS):
        return {
            "intent": "profile_update",
            "metadata": {"source": "fast_rule_profile_charging", "confidence": 1.0},
        }

    # Normalize qa_keywords to ASCII-folded form so ASR/transliteration input
    # (e.g. "sac" without diacritics) still matches the "sạc" intent.
    _QA_KEYWORDS_RAW = ["sạc", "pin", "kwh", "thông số", "dung lượng", "bảo hành", "v-green", "lội nước", "ngập nước", "an toàn", "adas", "vivi"]
    qa_keywords = {normalize_text(k) for k in _QA_KEYWORDS_RAW}
    q_norm_for_qa = normalize_text(query)
    if any(k in q_norm_for_qa for k in qa_keywords):
        return {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_factual_qa", "confidence": 1.0},
        }

    # General budget / seat intention without concrete numbers
    budget_keywords = ["ngân sách", "tài chính", "khoảng tiền", "bao nhiêu tiền", "tiết kiệm"]
    seat_keywords = ["mấy chỗ", "bao nhiêu chỗ", "thành viên"]
    if any(k in q_lower for k in budget_keywords) or any(k in q_lower for k in seat_keywords):
        return {
            "intent": "profile_update",
            "metadata": {"source": "fast_rule_profile_intent", "confidence": 1.0},
        }

    # An explicit request for a suitable car has one unambiguous destination.
    # More specific comparison, handoff, profile and factual signals above retain precedence.
    if any(phrase in q_lower for phrase in (
        "tư vấn xe phù hợp", "tu van xe phu hop", "gợi ý xe phù hợp", "goi y xe phu hop"
    )):
        return {"intent": "recommendation", "metadata": {"source": "fast_rule_recommendation", "confidence": 1.0}}

    # Try LLM classification with history
    try:
        from src.agents.llm import extract_llm_text, get_llm
        llm = get_llm(temperature=0.1)

        history = state.get("history") or []
        history_context = ""
        if history:
            recent_turns = history[-4:]
            formatted = [f"- {m.get('role', 'user')}: {m.get('content', '')}" for m in recent_turns]
            history_context = "\nLịch sử gần đây:\n" + "\n".join(formatted) + "\n"

        prompt_input = f"{history_context}Tin nhắn mới của khách hàng: {query}"

        response = await invoke_llm(llm, [
            SystemMessage(content=INTENT_SYSTEM_PROMPT),
            HumanMessage(content=prompt_input),
        ], "llm_intent")

        content = extract_llm_text(response.content)
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        result = json.loads(content)
        intent = result.get("intent", "recommendation")
        confidence = float(result.get("confidence", 0.9))

        return {
            "intent": intent,
            "metadata": {
                "source": "llm_classification",
                "confidence": confidence,
            },
        }

    except Exception:
        # Fallback to rule-based classification
        intent = _rule_based_intent(query)
        return {
            "intent": intent,
            "metadata": {
                "source": "rule_based_fallback",
            },
        }


def _rule_based_intent(query: str) -> str:
    """Rule-based intent classification fallback."""
    query_lower = query.lower()

    # Resolve explicit catalog questions before broad budget/usage signals.
    if any(p in query_lower for p in ("so sánh", "so sanh", " vs ", "compare", "khác nhau", "khac nhau")):
        return "compare"
    if "bảo hành" in query_lower or "bao hanh" in query_lower:
        return "factual_qa"
    if re.search(r"\bvf\s*\d+\b", query_lower) and any(
        p in query_lower for p in ("giá", "gia", "pin", "kwh", "mã lực", "công suất", "mô men", "quãng đường", "tầm hoạt động", "sạc", "chiều dài", "chiều rộng", "chiều cao")
    ):
        return "factual_qa"

    if any(p in query_lower for p in ["gặp", "tư vấn viên", "gọi điện", "lái thử"]):
        return "consultant_handoff"

    if any(p in query_lower for p in ["sạc", "pin", "kwh", "thông số", "dung lượng", "bảo hành"]):
        return "factual_qa"

    budget_patterns = ["triệu", "tỷ", "budget", "ngân sách", "trieu", "ty"]
    seat_patterns = ["chỗ", "người", "cho", "nguoi"]
    if any(p in query_lower for p in budget_patterns + seat_patterns):
        return "profile_update"

    return "recommendation"
