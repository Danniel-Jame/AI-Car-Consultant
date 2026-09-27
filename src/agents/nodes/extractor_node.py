"""Profile extractor node - bóc tách thông tin nhu cầu từ câu hỏi user."""

import re

from src.agents.parser import (
    extract_budget as _extract_budget,
)
from src.agents.parser import (
    extract_distance as _extract_distance,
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
    if re.search(r"(?:gia\s*dinh|ca\s*nha|nha\s*(?:toi\s*)?\d+\s*nguoi|nha\s*rieng)", q):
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
    }


async def extractor_node(state: AgentState) -> dict:
    """Bóc tách thông tin nhu cầu từ query của user."""
    query = state.get("query", "")
    if not query:
        return {"extracted_profile": None}

    # Check for correction pattern FIRST
    q = _normalize(query)
    correction_new_seats = None
    m = re.search(r"(\d+)\s*(?:nguoi|cho)\s+ch(?:u|u)\s+khong?\s+phai", q)
    if m:
        correction_new_seats = int(m.group(1))
    elif "khong phai" in q or "khong phai" in q:
        m2 = re.search(r"(\d+)\s*(?:nguoi|cho)", q)
        if m2:
            correction_new_seats = int(m2.group(1))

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

    # Handle corrections specially
    if correction_new_seats is not None:
        extracted = _rule_based_extraction(query)
        extracted["seat_count"] = correction_new_seats
        # Preserve budget from current profile
        if current_dict and current_dict.get("budget_max_vnd"):
            extracted["budget_max_vnd"] = current_dict["budget_max_vnd"]
        return {
            "extracted_profile": extracted,
            "current_profile": current_dict if current_dict else current,  # Preserve for downstream
            "metadata": {"source": "correction_extraction", "corrected_value": correction_new_seats}
        }

    # Use rule-based extraction (deterministic, no LLM needed)
    rule_extracted = _rule_based_extraction(query)

    # Build final profile with merge priority
    extracted: ExtractedProfile = {
        "budget_max_vnd": (
            rule_extracted.get("budget_max_vnd")
            or existing_extracted.get("budget_max_vnd")
            or (current_dict.get("budget_max_vnd") if current_dict else None)
        ),
        "seat_count": (
            rule_extracted.get("seat_count")
            or existing_extracted.get("seat_count")
            or (current_dict.get("seat_count") if current_dict else None)
        ),
        "family_size": rule_extracted.get("family_size") or (current_dict.get("family_size") if current_dict else None),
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
    }

    return {
        "extracted_profile": extracted,
        "current_profile": current_dict if current_dict else current,  # Preserve for downstream nodes (GC-12)
        "metadata": {"source": "rule_based_primary", "confidence": 1.0}
    }
