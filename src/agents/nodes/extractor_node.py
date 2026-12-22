"""Profile extractor node - bóc tách thông tin nhu cầu từ câu hỏi user."""

import re

from src.agents.parser import (
    extract_budget as _extract_budget,
)
from src.agents.parser import (
    extract_city as _extract_city,
)
from src.agents.parser import (
    extract_distance as _extract_distance,
)
from src.agents.parser import (
    extract_phone as _extract_phone,
)
from src.agents.parser import (
    extract_range as _extract_range,
)
from src.agents.parser import (
    extract_seats as _extract_seats,
)
from src.agents.parser import (
    extract_usage as _extract_usage,
)
from src.agents.parser import (
    normalize_text as _normalize,
)
from src.agents.state import AgentState, ExtractedProfile

EXTRACTOR_SYSTEM_PROMPT = """Bạn là AI tư vấn xe VinFast. Bóc tách thông tin nhu cầu từ câu hỏi của user.

## Thông tin cần bóc tách:

1. **budget_max_vnd**: Ngân sách tối đa (VND)
   - "700 triệu" -> 700,000,000
   - "1 tỷ 2" -> 1,200,000,000
   - "dưới 800tr" -> 800,000,000

2. **seat_count**: Số chỗ ngồi cần thiết
   - "nhà 4 người" -> 4
   - "cần xe 7 chỗ" -> 7

3. **usage**: Mục đích sử dụng CHÍNH
   - "đi phố", "đi làm", "nội đô" -> city
   - "về quê", "đường dài" -> long_distance
   - "gia đình", "cả nhà" -> family

4. **usage_modes**: Danh sách TẤT CẢ mục đích sử dụng
   - "đi trong thành phố và cuối tuần về quê" -> ["city", "weekend_trip", "family"]
   - GIÁ TRỊ: "family", "city", "long_distance", "mixed", "weekend_trip"

5. **daily_distance_km**: Quãng đường hàng ngày (km)
6. **range_min_km**: Range tối thiểu (km)
   - "range ít nhất 500 km" -> 500

## QUY TẮC VÀNG:
- "nhà riêng" -> KHÔNG suy diễn home_charging
- Chỉ extract thông tin user THỰC SỰ nói ra

Trả về JSON format:
{
  "budget_max_vnd": number | null,
  "seat_count": number | null,
  "usage": "family" | "city" | "long_distance" | "mixed" | null,
  "usage_modes": ["family", "city", "long_distance", "mixed", "weekend_trip"],
  "daily_distance_km": number | null,
  "range_min_km": number | null,
  "required_features": [],
  "confidence": 0.0-1.0
}

Chỉ trả về JSON, không thêm giải thích."""





def _rule_based_extraction(query: str) -> ExtractedProfile:
    """Rule-based extraction for profile fields."""
    budget = _extract_budget(query)
    seats = _extract_seats(query)
    usage = _extract_usage(query)
    distance = _extract_distance(query)
    range_min = _extract_range(query)

    q = _normalize(query)
    charging = None
    if re.search(r"(?:sac|tram sac)\s*(?:tai nha|o nha)|co sac nha", q):
        charging = "home"
    elif re.search(r"sac\s*(?:tai cong ty|o cong ty|noi lam viec)", q):
        charging = "workplace"
    elif re.search(r"chi\s*(?:sac|dung)\s*tram\s*cong cong", q):
        charging = "public_only"
    priorities = [value for phrase, value in (("an toan", "safety"), ("tiet kiem", "budget"),
                  ("rong rai", "comfort"), ("quang duong", "range")) if phrase in q]
    family_match = re.search(r"(?:nha|gia dinh|ca nha)(?:\s*(?:toi|co))?\s*(\d+)\s*nguoi", q)
    feature_patterns = (("camera 360", "camera_360"), ("canh bao diem mu", "blind_spot_warning"),
                        ("phanh khan cap", "emergency_braking_assist"))
    required_features = [code for phrase, code in feature_patterns if phrase in q]
    usage_modes: list[str] = []

    # Family: "nha toi X nguoi", "nha X nguoi", explicit "gia dinh"/"ca nha"
    if re.search(r"(?:gia\s*dinh|ca\s*nha|nha\s*(?:toi\s*)?\d+\s*nguoi)", q):
        usage_modes.append("family")

    # City: "trong thanh pho", "di pho", "di lam", "noi do"
    if re.search(r"(?:di|trong)\s*(?:thanh\s*pho|pho|lam|noi\s*do)", q):
        usage_modes.append("city")

    # Weekend trip: "cuoi tuan" (more specific than long_distance)
    if re.search(r"cuoi\s*tuan", q):
        usage_modes.append("weekend_trip")

    # Long distance: "ve que", "di tinh", "duong dai" - but NOT if already weekend_trip
    if "weekend_trip" not in usage_modes:
        if re.search(r"(?:ve\s*que|di\s*tinh|duong\s*dai)", q):
            usage_modes.append("long_distance")

    phone = _extract_phone(query)
    city = _extract_city(query)
    email_m = re.search(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", query)
    email = email_m.group(0).lower() if email_m else None

    full_name = None
    name_m = re.search(
        r"(?:tôi tên(?: là)?|toi ten(?: la)?|t tên(?: là)?|t ten(?: la)?|tên tôi(?: là)?|ten toi(?: la)?|tên t(?: là)?|ten t(?: la)?|mình tên(?: là)?|minh ten(?: la)?|em tên(?: là)?|em ten(?: la)?|anh tên(?: là)?|anh ten(?: la)?|chị tên(?: là)?|chi ten(?: la)?|tên:\s*|họ tên:\s*)\s+([A-Za-zÀ-ỹA-Zà-ỹ]{2,15}(?:\s+[A-Za-zÀ-ỹA-Zà-ỹ]{2,15}){0,3})",
        query,
        re.IGNORECASE,
    )
    if name_m:
        raw_name = name_m.group(1).strip()
        raw_split = re.split(r"[,;.\n]|(?:\s+ở\s+)|(?:\s+tai\s+)|(?:\s+tại\s+)|(?:\s+sdt\s*)", raw_name, flags=re.IGNORECASE)[0].strip()
        if raw_split and len(raw_split.split()) <= 4:
            full_name = raw_split.title()
    elif not full_name:
        name_la = re.search(
            r"(?:tôi là|toi la|mình là|minh la|anh là|anh la|chị là|chi la|em là|em la|t là|t la)\s+([A-Za-zÀ-ỹA-Zà-ỹ]{2,15}(?:\s+[A-Za-zÀ-ỹA-Zà-ỹ]{2,15}){0,3})\b",
            query,
            re.IGNORECASE,
        )
        if name_la:
            raw_name = name_la.group(1).strip()
            raw_split = re.split(r"[,;.\n]|(?:\s+ở\s+)|(?:\s+tai\s+)|(?:\s+tại\s+)|(?:\s+sdt\s*)", raw_name, flags=re.IGNORECASE)[0].strip()
            if raw_split and len(raw_split.split()) <= 4:
                full_name = raw_split.title()

    return {
        "budget_max_vnd": budget,
        "seat_count": seats,
        "usage": usage,
        "usage_modes": usage_modes,
        "daily_distance_km": distance,
        "range_min_km": range_min,
        "required_features": required_features,
        "family_size": int(family_match.group(1)) if family_match else None,
        "charging_availability": charging,
        "priorities": priorities,
        "phone": phone,
        "city": city,
        "email": email,
        "full_name": full_name,
    }


async def extractor_node(state: AgentState) -> dict:
    """Bóc tách thông tin nhu cầu từ query của user."""
    query = state.get("query", "")
    if not query:
        return {"extracted_profile": None}

    # Check for correction pattern FIRST
    q = _normalize(query)
    correction_new_seats = None
    correction_new_budget = None

    m = re.search(r"(\d+)\s*(?:nguoi|cho)\s+ch(?:u|u)\s+khong?\s+phai", q)
    if m:
        correction_new_seats = int(m.group(1))
    elif "khong phai" in q:
        m2 = re.search(r"(\d+)\s*(?:nguoi|cho)", q)
        if m2:
            correction_new_seats = int(m2.group(1))

    # Detect budget correction (e.g. "Thôi anh tăng ngân sách lên 800 triệu nhé")
    if any(k in q for k in ["tang ngan sach", "giam ngan sach", "doi ngan sach", "thoi anh tang", "thoi tang", "thoi anh doi", "thay doi ngan sach", "tang len", "giam xuong", "doi sang", "doi thanh"]):
        b_val = _extract_budget(query)
        if b_val:
            correction_new_budget = b_val

    # Get existing profiles for preservation
    existing_extracted = state.get("extracted_profile", {})
    current = state.get("current_profile", {})
    current_dict = None
    if current:
        if isinstance(current, dict):
            current_dict = current
        elif hasattr(current, "model_dump"):
            current_dict = current.model_dump()
        elif hasattr(current, "dict"):
            current_dict = current.dict()

    # Handle corrections specially (triggers confirmation flow)
    if correction_new_seats is not None or correction_new_budget is not None:
        extracted = _rule_based_extraction(query)
        if correction_new_seats is not None:
            extracted["seat_count"] = correction_new_seats
            extracted["family_size"] = correction_new_seats
        if correction_new_budget is not None:
            extracted["budget_max_vnd"] = correction_new_budget
        if current_dict:
            if correction_new_budget is None and current_dict.get("budget_max_vnd"):
                extracted["budget_max_vnd"] = current_dict["budget_max_vnd"]
            if correction_new_seats is None and current_dict.get("seat_count"):
                extracted["seat_count"] = current_dict["seat_count"]
                extracted["family_size"] = current_dict.get("seat_count")

        corr_val = correction_new_seats if correction_new_seats is not None else correction_new_budget
        return {
            "extracted_profile": extracted,
            "current_profile": current_dict if current_dict else current,  # Preserve for downstream
            "metadata": {"source": "correction_extraction", "corrected_value": corr_val}
        }

    # Use rule-based extraction (deterministic, no LLM needed)
    rule_extracted = _rule_based_extraction(query)

    # Check if user requests cheapest car (e.g. "Tư vấn xe rẻ nhất để chạy grab, 5 chỗ")
    is_cheapest = any(k in q for k in ["re nhat", "gia thap nhat", "tiet kiem nhat"])
    new_budget = rule_extracted.get("budget_max_vnd")
    new_seats = rule_extracted.get("seat_count")

    # If new seats are explicitly requested, overwrite stale family_size
    final_seats = (
        new_seats
        or existing_extracted.get("seat_count")
        or (current_dict.get("seat_count") if current_dict else None)
    )
    final_family_size = (
        rule_extracted.get("family_size")
        or (new_seats if new_seats else None)
        or existing_extracted.get("family_size")
        or (current_dict.get("family_size") if (current_dict and not new_seats) else None)
    )

    final_budget = new_budget
    if not final_budget and not is_cheapest:
        final_budget = existing_extracted.get("budget_max_vnd") or (current_dict.get("budget_max_vnd") if current_dict else None)

    # Build final profile with merge priority
    extracted: ExtractedProfile = {
        "budget_max_vnd": final_budget,
        "seat_count": final_seats,
        "family_size": final_family_size,
        "usage": (
            rule_extracted.get("usage")
            or existing_extracted.get("usage")
            or (current_dict.get("usage") if current_dict else None)
        ),
        "usage_modes": (
            rule_extracted.get("usage_modes")
            if rule_extracted.get("usage_modes")
            else existing_extracted.get("usage_modes", [])
        ),
        "daily_distance_km": (
            rule_extracted.get("daily_distance_km")
            or existing_extracted.get("daily_distance_km")
            or (current_dict.get("daily_distance_km") if current_dict else None)
        ),
        "range_min_km": (
            rule_extracted.get("range_min_km")
            or existing_extracted.get("range_min_km")
            or (current_dict.get("range_min_km") if current_dict else None)
        ),
        "required_features": rule_extracted.get("required_features") or existing_extracted.get("required_features") or (current_dict.get("required_features") if current_dict else []),
        "charging_availability": rule_extracted.get("charging_availability") or (current_dict.get("charging_availability") if current_dict else None),
        "priorities": rule_extracted.get("priorities") or (current_dict.get("priorities") if current_dict else []),
        "phone": (
            rule_extracted.get("phone")
            or existing_extracted.get("phone")
            or (current_dict.get("phone") if current_dict else None)
        ),
        "full_name": (
            rule_extracted.get("full_name")
            or existing_extracted.get("full_name")
            or (current_dict.get("full_name") if current_dict else None)
        ),
        "city": (
            rule_extracted.get("city")
            or existing_extracted.get("city")
            or (current_dict.get("city") if current_dict else None)
        ),
        "email": (
            rule_extracted.get("email")
            or existing_extracted.get("email")
            or (current_dict.get("email") if current_dict else None)
        ),
    }

    return {
        "extracted_profile": extracted,
        "current_profile": current_dict if current_dict else current,  # Preserve for downstream nodes (GC-12)
        "metadata": {"source": "rule_based_primary", "confidence": 1.0}
    }
