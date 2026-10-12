"""Intent classification node - phân loại ý định của user với sự thấu hiểu ngữ cảnh."""

import json
import re

from langchain_core.messages import HumanMessage, SystemMessage

from src.agents.parser import normalize_text
from src.agents.state import AgentState
from src.agents.timing import invoke_llm
from src.agents.topic import detect_topics

# Pre-compiled feedback-summary fast-rule patterns. Single regex per group with
# alternation = one scan over the normalized query instead of N (was: 2×N scans
# on every message, including the expensive LLM-fallback path).
_FEEDBACK_AGGREGATE_RE = re.compile(
    r"\b(?:ty le hai long|satisfaction rate|feedback summary|moi nguoi|cua khach hang|cua khach)\b"
)
_FEEDBACK_OPINION_RE = re.compile(
    r"\b(?:danh gia|nhan xet|phan hoi|hai long|khong hai long)\b"
)

INTENT_SYSTEM_PROMPT = """Bạn là Chuyên viên AI phân loại ý định khách hàng cho VinFast Car Consultant.
Dựa vào tin nhắn hiện tại và lịch sử hội thoại (nếu có), phân loại vào MỘT trong các nhóm ý định sau:

1. **compare** - Khách hàng muốn so sánh các dòng xe, phiên bản, hoặc hỏi xe nào hơn:
   - Ví dụ: "so sánh VF6 và VF7", "VF5 với VF6 khác gì nhau", "nên lấy Eco hay Plus", "con nào đi xa hơn giữa VF 8 và VF 9"
   - Ưu tiên cao: Nếu có bất kỳ so sánh 2 xe trở lên thì LUÔN là compare.

2. **consultant_handoff** - Khách hàng muốn liên hệ trực tiếp với CON NGƯỜI / TƯ VẤN VIÊN SHOWROOM, lái thử xe, hoặc để lại số điện thoại:
   - Ví dụ: "gặp tư vấn viên", "chuyển người hỗ trợ", "gọi cho tôi", "đặt lịch lái thử", "showroom gần nhất", "gọi vào số 0912345678"
   - LƯU Ý ĐẶC BIỆT: Nếu khách nói "tư vấn xe", "cần tư vấn", "t cần m tư vấn", "mày tư vấn đi", "tư vấn cho tôi", "tư vấn giúp mình"... thì đây là NHỜ AI TƯ VẤN -> BẮT BUỘC phân loại là recommendation, TUYỆT ĐỐI KHÔNG phân loại là consultant_handoff!

3. **factual_qa** - Khách hàng hỏi thông tin kỹ thuật, pin, sạc, chi phí, giá bán, trả góp, chính sách bảo hành, độ bền xe, phản đối/lo lắng chất lượng (objection), phong thủy màu xe (lifestyle), tình huống sử dụng cụ thể (Grab, đường núi, chở hàng, mua xe tặng):
   - Ví dụ: "VF9 sạc bao lâu đầy", "Tôi sợ xe VinFast không bền như Toyota", "Tôi mệnh thủy nên chọn xe màu gì", "Tôi muốn mua xe chạy Grab", "Mua VF6 trả góp mỗi tháng bao nhiêu", "VF5 Plus có tiết kiệm hơn xăng thật không", "VF 8 giá bao nhiêu"

4. **profile_update** - Khách hàng chỉ cung cấp hoặc điều chỉnh ngân sách, số chỗ, nhu cầu cá nhân:
   - Ví dụ: "ngân sách mình 800 triệu", "nhà mình có 4 người", "mình cần xe 7 chỗ", "mình tăng ngân sách lên 1 tỷ"

5. **recommendation** - Khách hàng nhờ AI tư vấn dòng xe phù hợp, hỏi nên mua xe nào, hoặc mới bắt đầu cuộc trò chuyện tìm xe:
   - Ví dụ: "chào bạn, tôi cần tư vấn xe", "t cần m tư vấn", "tư vấn giúp tôi một xe đi làm", "mình đang tìm xe gia đình", "ngân sách 700tr nên mua xe gì", "gợi ý xe phù hợp", "tôi muốn mua xe VinFast"

6. **feedback_summary** - Khách hàng hỏi về mức độ hài lòng / đánh giá chung của người dùng với tư vấn viên AI:
   - Ví dụ: "mọi người đánh giá thế nào về tư vấn viên", "khách hàng có hài lòng không", "tỷ lệ hài lòng bao nhiêu"

7. **tco** - Khách hàng hỏi về chi phí nuôi xe, chi phí sử dụng, chi phí vận hành, tổng chi phí sở hữu (TCO) trong một khoảng thời gian:
   - Ví dụ: "Chi phí dùng VF 5 Plus trong 5 năm", "Chi phí nuôi VF 8 mỗi tháng", "Tính TCO của VF 6"

Trả về DUY NHẤT một chuỗi JSON hợp lệ:
{"intent": "compare|consultant_handoff|factual_qa|profile_update|recommendation|feedback_summary|tco", "confidence": 0.0-1.0}
"""


def _inject_topic(result: dict, query: str) -> dict:
    """Ensure every return dict carries intent_topic + topics fields."""
    topics = detect_topics(query)
    primary_topic = topics[0]
    result["intent_topic"] = primary_topic
    result["topics"] = topics
    metadata = result.setdefault("metadata", {})
    if isinstance(metadata, dict):
        metadata["topic"] = primary_topic
        metadata["topics"] = topics
    return result


async def intent_node(state: AgentState) -> dict:
    """Phân loại ý định của user với ngữ cảnh đa lượt hội thoại.

    Args:
        state: Current agent state

    Returns:
        Dict với key 'intent' và 'metadata'
    """
    query = state.get("query", "").strip()
    if not query:
        result = {"intent": "factual_qa", "metadata": {"source": "empty_query"}}
        return _inject_topic(result, query)

    # Fast rule check for clear compare signals
    q_lower = query.lower()
    history = state.get("history") or []
    last_assistant_msg = next((m.get("content", "").lower() for m in reversed(history) if m.get("role") == "assistant"), "")
    prev_asked_compare = any(k in last_assistant_msg for k in ["so sánh chi tiết giữa 2 dòng xe nào", "muốn so sánh", "so sánh giữa"])

    from src.agents.nodes.respond_node import _mentioned_models
    named_models = _mentioned_models(query)
    has_multi_models = len(named_models) >= 2
    has_and_connector = any(f" {c} " in f" {q_lower} " for c in ["và", "va", "với", "voi", "vs", "hay", "hoặc", "hoac"])

    if any(k in q_lower for k in [
        "so sánh", "so sanh", "vs", "khác gì nhau", "khac gi nhau", "hơn hay", "compare",
        "cùng phân khúc", "cung phan khuc", "đối thủ", "doi thu", "cạnh tranh", "canh tranh",
        "xe xăng cùng phân khúc", "so với xe xăng"
    ]) or (
        (has_multi_models and has_and_connector) or (prev_asked_compare and len(named_models) >= 1)
    ):
        result = {
            "intent": "compare",
            "metadata": {"source": "fast_rule_compare", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for TCO (Total Cost of Ownership) continuation / follow-up queries
    # e.g.: "3 năm thì sao", "vậy 3 năm", "thế còn 3 năm", "nếu 2 năm", "1000km/tháng thì sao", "mỗi ngày 50km thì sao"
    is_prev_tco = any(k in last_assistant_msg for k in [
        "chi phí sở hữu", "chi phi so huu", "chi phí nuôi xe", "chi phi nuoi xe",
        "tiền sạc điện", "tien sac dien", "kwh/100 km", "ước tính chi phí sở hữu", "bảng ước tính chi phí sở hữu"
    ])
    q_norm = normalize_text(query)
    has_continuation_phrase = any(k in q_norm for k in [
        "thi sao", "the con", "con neu", "neu nhu", "con trong", "vay con", "ra sao", "nhu the nao"
    ])
    has_years = bool(re.search(r"\b\d+\s*(?:n[aăâ]m|nam)\b", q_lower))
    has_km = bool(re.search(r"\d+\s*km", q_lower))
    has_charging_source = any(k in q_norm for k in ["sac o nha", "sac tai nha", "gia dien", "o nha", "tram sac"])

    if is_prev_tco and (has_years or has_km or has_charging_source or (has_continuation_phrase and not named_models)):
        result = {
            "intent": "tco",
            "metadata": {"source": "fast_rule_tco_followup", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for On-the-road cost (Lăn bánh - bao gồm cả câu hỏi trực tiếp và tiếp nối)
    # e.g.: "chi phí lăn bánh của chiếc vf3", "giá lăn bánh vf6", "ở tỉnh thì sao", "thế còn ở tỉnh"
    is_prev_lan_banh = any(k in last_assistant_msg for k in [
        "chi phí lăn bánh", "chi phi lan banh", "giá lăn bánh", "gia lan banh", "lệ phí trước bạ", "dự toán lăn bánh"
    ])
    is_lan_banh = any(k in q_norm for k in [
        "lan banh", "gia lan banh", "chi phi lan banh", "lan banh bao nhieu",
        "lan banh het bao nhieu", "du toan lan banh", "tong chi phi mua xe",
        "ra bien", "phi ra bien", "chi phi ra bien", "phi dang ky", "dang ky bien so",
        "tinh lan banh", "tinh gia lan banh", "bang gia lan banh"
    ]) or (
        is_prev_lan_banh and (any(k in q_norm for k in ["o tinh", "ngoai thanh", "ha noi", "tphcm", "sai gon", "hcm", "tinh thi sao", "bien tinh"]) or has_continuation_phrase)
    )
    if is_lan_banh:
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_lan_banh", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for feedback/satisfaction summary requests — agent-level
    # telemetry questions ("đánh giá của mọi người", "khách hàng nói gì").
    # Two-condition gate so phrases like "đánh giá của khách" in unrelated
    # contexts (e.g. resale value conversation) don't steal the request.
    # Runs before the handoff check: "mọi người đánh giá tư vấn viên thế nào"
    # mentions "tư vấn viên" but asks for aggregate satisfaction, not a human.
    q_norm = normalize_text(query)
    if _FEEDBACK_AGGREGATE_RE.search(q_norm) and _FEEDBACK_OPINION_RE.search(q_norm):
        result = {
            "intent": "feedback_summary",
            "metadata": {"source": "fast_rule_feedback_summary", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for profile reset / clear preferences / start from scratch
    reset_keywords = [
        "reset ho so", "reset thong tin", "reset tri nho", "lam moi ho so", "lam moi thong tin",
        "xoa ngan sach", "xoa thong tin", "xoa ho so", "xoa tri nho", "bat dau lai tu dau",
        "tu van lai tu dau", "xoa tieu chi", "lam moi tieu chi", "reset profile", "reset nhu cau",
        "xoa nhu cau", "xoa tieu chi cu", "xoa thong tin cu", "lam lai tu dau", "xoa bo nho", "reset bo nho"
    ]
    if any(k in q_norm for k in reset_keywords):
        result = {
            "intent": "profile_reset",
            "metadata": {"source": "fast_rule_profile_reset", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for Feng Shui / Mệnh / Ngũ Hành (e.g. "tao mệnh Thủy, hãy tư vấn xe cho t")
    # Must be handled by factual_qa with dedicated Feng Shui color and compatibility logic,
    # never hijacked by raw algorithmic recommendation.
    has_fengshui = any(k in q_norm for k in [
        "menh", "phong thuy", "ngu hanh", "mang kim", "mang moc", "mang thuy", "mang hoa", "mang tho", "sinh nam"
    ])
    if has_fengshui:
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_fengshui", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for inquiries about a specific named vehicle (e.g. "vậy chiếc vf7 thì sao", "thế còn vf8", "vf7 thế nào", "tư vấn cho t chiếc xe vf8")
    is_inquiry_on_named_car = len(named_models) == 1 and any(k in q_norm for k in [
        "thi sao", "the nao", "ra sao", "nhu the nao", "co gi", "the con", "con chiec", "con xe", "chiec nay", "co hop", "co duoc",
        "tu van", "gioi thieu", "thong tin", "tim hieu", "xem xe"
    ])
    if is_inquiry_on_named_car:
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_named_car_inquiry", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Check if recent turn in history was answering Feng Shui and current turn is an elliptical continuation
    prev_was_fengshui = False
    if history:
        for msg in reversed(history[-2:]):
            c_norm = normalize_text(msg.get("content", ""))
            if any(k in c_norm for k in ["menh thuy", "menh kim", "menh moc", "menh hoa", "menh tho", "phong thuy", "tuong sinh", "tuong hop", "tuong khac"]):
                prev_was_fengshui = True
                break
    if prev_was_fengshui and any(k in q_norm for k in ["thi sao", "the nao", "con", "the con", "mau gi", "hop khong"]):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_fengshui_continuation", "confidence": 1.0},
        }
        return _inject_topic(result, query)


    # Fast check: user explicitly asks AI to consult / advise on vehicles
    # (Must precede handoff check so queries like "t cần m tư vấn" never enter consultant_handoff)
    wants_ai_or_cancel_handoff = any(k in q_lower for k in [
        "m tư vấn", "may tu van", "mày tư vấn", "bot tư vấn", "em tư vấn", "bạn tư vấn",
        "t cần m", "toi can may", "tự tư vấn", "tu tu van",
        "không cần gọi", "khong can goi", "không cần tư vấn viên", "khong can tu van vien",
        "không cần người", "khong can nguoi", "không để lại số", "khong de lai so",
    ])
    ai_consult_signals = [
        "cần tư vấn xe", "can tu van xe", "tư vấn xe", "tu van xe",
        "cần tư vấn", "can tu van", "tư vấn giúp", "tu van giup",
        "tư vấn giùm", "tu van gium", "tư vấn cho", "tu van cho",
        "hỗ trợ chọn xe", "ho tro chon xe", "tìm xe", "tim xe",
        "mua xe gì", "mua xe gi", "nên mua xe nào", "nen mua xe nao",
    ]
    is_explicit_human_request = any(k in q_lower for k in [
        "tư vấn viên", "tu van vien", "người thật", "nguoi that", "nhân viên", "nhan vien",
        "gặp người", "gap nguoi", "gọi điện", "goi dien", "gọi lại", "goi lai", "lái thử", "lai thu",
        "đặt lịch", "dat lich", "showroom"
    ])
    if wants_ai_or_cancel_handoff or (not is_explicit_human_request and any(k in q_lower for k in ai_consult_signals)):
        # But if the customer is asking to consult on a SPECIFIC vehicle model (e.g. "tư vấn cho t chiếc xe vf8", "tư vấn xe vf9"),
        # it is targeted factual consultation for THAT model, not a broad search recommendation.
        if len(named_models) == 1:
            result = {
                "intent": "factual_qa",
                "metadata": {"source": "fast_rule_named_car_consult", "confidence": 1.0},
            }
            return _inject_topic(result, query)
        result = {
            "intent": "recommendation",
            "metadata": {"source": "fast_rule_recommendation", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for handoff / lead submission
    has_phone = bool(re.search(r"(?:0|\+84)(?:3|5|7|8|9)\d{8}", q_lower))
    handoff_keywords = [
        "gặp tư vấn", "gap tu van", "tư vấn viên", "tu van vien", "chuyên viên", "chuyen vien",
        "gọi điện", "goi dien", "gọi lại", "goi lai", "lái thử", "lai thu", "đặt lịch", "dat lich",
        "showroom", "liên hệ", "lien he", "kết nối", "ket noi", "nói chuyện với tư vấn",
        "bao gia tan noi", "báo giá tận nơi",
    ]
    if (has_phone or any(k in q_lower for k in handoff_keywords)) and not wants_ai_or_cancel_handoff:
        result = {
            "intent": "consultant_handoff",
            "metadata": {"source": "fast_rule_handoff", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for sales questions: objection, lifestyle, aftersales, specific financial/scenario questions
    detected_topics = detect_topics(query)
    has_seats_or_car_seeking = (
        bool(re.search(r"\b\d+\s*(?:cho|nguoi|lon|tre|be|con)\b", q_lower))
        or any(k in q_lower for k in ["thi sao", "nen mua", "chon xe", "xe gi", "xe nao", "tu van", "di duoc khong", "ngoi duoc khong"])
    )
    if any(t in detected_topics for t in ("objection", "aftersales")) or (
        "lifestyle" in detected_topics and not has_seats_or_car_seeking
    ):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_sales_topic", "confidence": 1.0},
        }
        return _inject_topic(result, query)


    if "scenario" in detected_topics and any(s in q_lower for s in (
        "grab", "xanh sm", "dịch vụ", "dich vu", "đường núi", "duong nui", "đèo", "deo",
        "ngõ hẹp", "ngo hep", "ngõ nhỏ", "ngo nho", "quay đầu", "quay dau", "phố cổ", "pho co",
        "công ty", "cong ty", "doanh nghiệp", "doanh nghiep", "đội kinh doanh", "doi kinh doanh",
        "fleet", "du lịch", "du lich", "đường dài", "duong dai", "xuyên việt", "xuyen viet",
    )):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_sales_scenario", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    if "financial" in detected_topics and any(f in q_lower for f in ("trả góp", "tra gop", "lãi suất", "lai suat", "giá bao nhiêu", "gia bao nhieu", "bao nhiêu tiền", "tiết kiệm hơn", "tiet kiem hon", "thuê pin", "thue pin")):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_sales_financial", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Deictic question about the car on screen ("xe này ... không?").
    # With page context it is a factual question, not a profile statement —
    # but a bare need ("cần camera 360") without deixis stays a preference.
    page_ctx = state.get("ui_context") or {}
    deictic_car = any(k in q_lower for k in ["xe này", "chiếc này"]) or any(
        k in q_norm for k in ["xe nay", "chiec nay"])
    context_car = bool(page_ctx.get("vehicle_id") or page_ctx.get("variant_id"))
    not_shopping_advice = not any(k in q_lower for k in [
        "phù hợp", "phu hop", "nên mua", "nen mua", "tư vấn", "tu van",
        "gợi ý", "goi y", "đặt lịch", "dat lich", "lái thử", "lai thu"])
    if deictic_car and context_car and q_lower.rstrip().endswith("?") and not_shopping_advice:
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_deictic_context", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for TCO (Total Cost of Ownership) / Running & Usage Cost queries
    tco_keywords = [
        "chi phí dùng", "chi phi dung", "chi phí nuôi", "chi phi nuoi",
        "chi phí sử dụng", "chi phi su dung", "chi phí vận hành", "chi phi van hanh",
        "chi phí sở hữu", "chi phi so huu", "tco", "tổng chi phí", "tong chi phi",
        "nuôi xe", "nuoi xe", "tiền điện mỗi tháng", "tien dien moi thang",
        "tiền sạc mỗi tháng", "tien sac moi thang"
    ]
    if any(k in q_lower for k in tco_keywords) or any(k in q_norm for k in ["chi phi dung", "chi phi nuoi", "tco", "chi phi su dung"]):
        result = {
            "intent": "tco",
            "metadata": {"source": "fast_rule_tco", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for vehicle price verification (e.g. "VF 8 giá 300 triệu đúng không?", "VF 3 giá 100tr à?")
    # This is a factual verification question about the car's price, NOT a budget statement for profile_update.
    is_price_verification = any(m in q_norm for m in ["dung khong", "dung ko", "phai khong", "phai ko", "that khong", "that ko", "a", "ha"]) or q_lower.rstrip().endswith("?")
    has_car_name = any(k in q_norm for k in ["vf", "vinfast", "herio", "minio", "nerio", "limo", "ecvan", "lac hong"])
    has_price_word = any(k in q_norm for k in ["gia", "trieu", "ty", "vnd", "dong", "tr"])
    has_user_budget_marker = any(k in q_norm for k in ["ngan sach", "tai chinh", "toi co", "minh co", "em co", "muon mua"])
    if has_car_name and has_price_word and is_price_verification and not has_user_budget_marker:
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_price_verification", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for vehicle spec / feature verification (e.g. "VF 8 Eco có camera 360 không?", "VF 2 có cảm biến lùi không?")
    is_spec_question = any(m in q_norm for m in [
        "co khong", "co ko", "phai khong", "phai ko", "that khong", "bao nhieu",
        "may cho", "may km", "bao xa", "loi nuoc", "sac nhanh", "cam bien", "camera 360",
        "tran kinh", "cua so troi", "dan dong", "cau truoc", "2 cau", "awd", "fwd"
    ]) or q_lower.rstrip().endswith("?")
    is_recommend_phrase = any(k in q_norm for k in ["tu van", "nen mua", "chon xe", "duoi", "toi da", "ngan sach", "tai chinh"])
    if has_car_name and is_spec_question and not has_user_budget_marker and not is_recommend_phrase:
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_car_spec_question", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for concrete budget / seat / distance update using extractor regex
    from src.agents.parser import extract_budget, extract_distance, extract_seats
    extracted_budget = extract_budget(query)
    extracted_seats = extract_seats(query)
    extracted_distance = extract_distance(query)

    # If the user explicitly provides a budget amount, seat requirement, distance or profile preferences,
    # it MUST be treated as profile_update so the profile is captured in State,
    # even if keywords like 'sạc', 'pin', or 'an toàn' are also present.
    # (Deictic car questions already returned above and never reach here.)
    has_feature_preference = any(k in q_lower for k in ["ưu tiên", "uu tien", "cần camera 360", "bắt buộc có camera 360", "phải có camera 360", "thích camera 360", "mỗi ngày", "moi ngay", "km/ngày", "km/ngay"])
    if (
        extracted_budget is not None
        or extracted_seats is not None
        or extracted_distance is not None
        or has_feature_preference
    ):
        result = {
            "intent": "profile_update",
            "metadata": {"source": "fast_rule_profile_concrete", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for factual QA (pin, trạm sạc, sạc nhanh, lội nước...)
    # A phrase like "co sac tai nha" describes the customer, not the car, so the
    # charging keyword must not drag it into factual_qa and skip profile capture.
    profile_statement_markers = (
        "co sac tai nha", "sac tai nha", "sac o nha", "sac duoc o nha", "sac o cong ty",
        "sac tai cong ty", "sac o noi lam viec", "khong co sac", "chua co sac",
    )
    if any(m in normalize_text(query) for m in profile_statement_markers):
        result = {
            "intent": "profile_update",
            "metadata": {"source": "fast_rule_profile_charging", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for catalog overview (e.g. "hiện tại có tất cả bao nhiêu mẫu xe đang mở bán", "các dòng xe đang mở bán")
    catalog_overview_markers = [
        "bao nhieu mau xe", "bao nhieu dong xe", "co bao nhieu xe",
        "cac mau xe dang mo ban", "nhung mau xe dang mo ban", "cac dong xe dang mo ban",
        "xe dang mo ban", "dang mo ban", "mo ban chinh thuc", "he sinh thai xe"
    ]
    if any(k in q_norm for k in catalog_overview_markers) and not any(k in q_norm for k in ["phu hop", "tu van cho toi", "tu van cho minh", "nen mua"]):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_catalog_overview", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for upcoming vehicles / concept / VF Wild
    upcoming_markers = [
        "sap mo ban", "sap ra mat", "sap ban", "sap ra", "chua mo ban", "concept", "vf wild", "ban tai dien"
    ]
    if any(k in q_norm for k in upcoming_markers):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_upcoming_vehicles", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check for factual questions about vehicle specs, colors, seats, dimensions
    # e.g.: "những dòng nào có màu vàng đất", "xe nào có camera 360", "xe có mấy màu, mấy chỗ"
    # e.g.: "xe có mấy màu, mấy chỗ", "có mấy màu", "mấy chỗ", "VF 7 mấy chỗ", "màu gì", "kích thước bao nhiêu"
    factual_spec_patterns = [
        r"(?:co\s*)?(?:may|nhung)\s*mau",
        r"mau\s*(?:gi|sac|nao)",
        r"(?:nhung\s+)?(?:dong|xe|mau\s+xe)\s+(?:nao|gi)\s+co\s+",
        r"(?:dong|xe)\s+nao\s+(?:chay|di|sac|rong|lon|be)\s+",
        r"(?:dong|xe|mau)\s+nao\s+\d+\s*cho\b",
        r"mau\s+[\w\s]+\s+co\s+tren\s+",
        r"co\s+mau\s+[\w\s]+",
        r"\bmau\s+(?:vang|trang|den|do|xanh|bac|xam|ghi|cam|hong|tim|sand|brown|be|champagne)\b",
        r"(?:camera\s*360|tran\s*kinh|cua\s*so\s*troi|awd|2\s*cau|dan\s*dong)",
        r"(?:xa\s*nhat|nhanh\s*nhat|re\s*nhat|dat\s*nhat|manh\s*nhat|tiet\s*kiem\s*nhat|cop\s*rong|nho\s*nhat|gon\s*nhat)",
        r"(?:dong|xe)\s+nao\s+.*(?:xa|nhanh|re|dat|manh|dep)",
        r"(?:co\s*)?(?:may|bao\s*nhieu)\s*cho\b",
        r"(?:co\s*)?(?:may|bao\s*nhieu)\s*ghe\b",
        r"kich\s*thuoc",
        r"(?:dai|rong|cao)\s*bao\s*nhieu",
        r"(?:co\s*)?(?:may|nhung|cac)\s*(?:phien\s*ban|ban\b)",
        r"phien\s*ban\s*(?:nao|gi)",
        r"(?:cac|nhung)\s*phien\s*ban",
        r"\b(?:ban|phien\s*ban)\s*(?:eco|plus|tieu\s*chuan|cao\s*cap|base)\b",
    ]
    is_profile_requirement = any(k in q_lower for k in [
        "tôi cần", "toi can", "mình cần", "minh can", "cần xe", "can xe", "tìm xe", "tim xe",
        "tôi muốn", "toi muon", "mình muốn", "minh muon", "nhà tôi", "nha toi", "gia đình", "gia dinh"
    ])
    if not is_profile_requirement and any(re.search(pat, q_norm) for pat in factual_spec_patterns):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_factual_specs", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Normalize qa_keywords to ASCII-folded form so ASR/transliteration input
    # (e.g. "sac" without diacritics) still matches the "sạc" intent.
    qa_keywords_raw = [
        "sạc", "pin", "kwh", "thông số", "dung lượng", "bảo hành", "v-green", "lội nước",
        "ngập nước", "an toàn", "adas", "vivi", "màu sắc", "kích thước", "chiều dài",
        "chiều rộng", "chiều cao", "cốp xe", "động cơ", "phiên bản"
    ]
    qa_keywords = {normalize_text(k) for k in qa_keywords_raw}
    q_norm_for_qa = normalize_text(query)
    if any(k in q_norm_for_qa for k in qa_keywords):
        result = {
            "intent": "factual_qa",
            "metadata": {"source": "fast_rule_factual_qa", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # Fast check: user requests different / alternative vehicles
    if any(phrase in q_norm for phrase in (
        "xe khac", "mau khac", "doi xe", "doi mau", "con khac", "khong thich",
        "lua chon khac", "option khac", "xem xe khac", "xem mau khac", "mau nao khac"
    )):
        result = {
            "intent": "recommendation",
            "metadata": {"source": "fast_rule_alternative_recommendation", "wants_alternatives": True, "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # General budget / seat intention without concrete numbers
    budget_keywords = ["ngân sách", "tài chính", "khoảng tiền"]
    seat_keywords = ["số chỗ", "thành viên"]
    if any(k in q_lower for k in budget_keywords) or any(k in q_lower for k in seat_keywords):
        result = {
            "intent": "profile_update",
            "metadata": {"source": "fast_rule_profile_intent", "confidence": 1.0},
        }
        return _inject_topic(result, query)

    # An explicit request for a suitable car has one unambiguous destination.
    # More specific comparison, handoff, profile and factual signals above retain precedence.
    if any(phrase in q_lower for phrase in (
        "tư vấn xe phù hợp", "tu van xe phu hop", "gợi ý xe phù hợp", "goi y xe phu hop"
    )):
        result = {"intent": "recommendation", "metadata": {"source": "fast_rule_recommendation", "confidence": 1.0}}
        return _inject_topic(result, query)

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

        result = {
            "intent": intent,
            "metadata": {
                "source": "llm_classification",
                "confidence": confidence,
            },
        }

    except Exception:
        # Fallback to rule-based classification
        intent = _rule_based_intent(query)
        result = {
            "intent": intent,
            "metadata": {
                "source": "rule_based_fallback",
            },
        }

    return _inject_topic(result, query)


def _rule_based_intent(query: str) -> str:
    """Rule-based intent classification fallback."""
    query_lower = query.lower()

    # Resolve explicit catalog questions before broad budget/usage signals.
    if any(p in query_lower for p in ("so sánh", "so sanh", " vs ", "compare", "khác nhau", "khac nhau")):
        return "compare"
    if "bảo hành" in query_lower or "bao hanh" in query_lower:
        return "factual_qa"
    q_norm_check = normalize_text(query)
    if any(k in q_norm_check for k in [
        "co mau", "mau sac", "mau gi", "mau nao", "nhung dong nao co", "xe nao co", "dong nao co",
        "mau vang", "mau trang", "mau den", "mau do", "mau xanh", "mau xam", "mau bac", "mau cam", "sand brown",
        "camera 360", "tran kinh", "cua so troi", "awd", "2 cau", "xa nhat", "di xa", "di duoc xa",
        "re nhat", "dat nhat", "manh nhat", "nhanh nhat", "nho nhat", "gon nhat"
    ]):
        return "factual_qa"
    if any(p in query_lower for p in ["thi sao", "the nao", "ra sao", "co gi", "the con", "con chiec", "con xe"]) and any(
        m in query_lower for m in ["vf", "vinfast", "limo", "herio", "minio", "nerio", "e34"]
    ):
        return "factual_qa"

    if re.search(r"\bvf\s*\d+\b", query_lower) and any(
        p in query_lower for p in ("giá", "gia", "pin", "kwh", "mã lực", "công suất", "mô men", "quãng đường", "tầm hoạt động", "sạc", "chiều dài", "chiều rộng", "chiều cao", "phiên bản", "phien ban", "bản nào", "ban nao")
    ):
        return "factual_qa"

    if any(p in query_lower for p in ["m tư vấn", "may tu van", "mày tư vấn", "bot tư vấn", "cần tư vấn xe", "can tu van xe", "tư vấn xe", "tu van xe", "cần tư vấn", "can tu van"]):
        return "recommendation"

    if any(p in query_lower for p in ["gặp", "tư vấn viên", "gọi điện", "lái thử"]):
        if not any(k in query_lower for k in ["m tư vấn", "may tu van", "bot tư vấn", "không cần"]):
            return "consultant_handoff"

    if any(p in query_lower for p in ["sạc", "pin", "kwh", "thông số", "dung lượng", "bảo hành"]):
        return "factual_qa"

    budget_patterns = ["triệu", "tỷ", "budget", "ngân sách", "trieu", "ty"]
    seat_patterns = ["chỗ", "người", "cho", "nguoi"]
    if any(p in query_lower for p in budget_patterns + seat_patterns):
        return "profile_update"

    return "recommendation"
