"""Profile extractor node - bóc tách thông tin nhu cầu từ câu hỏi user."""

import re

from src.agents.state import AgentState, ExtractedProfile
from src.models.recommendation_schemas import UsageType


def _normalize(text: str) -> str:
    """Normalize Vietnamese diacritics to ASCII for regex matching."""
    replacements = {
        'á': 'a', 'à': 'a', 'ả': 'a', 'ã': 'a', 'ạ': 'a',
        'ă': 'a', 'ắ': 'a', 'ằ': 'a', 'ẳ': 'a', 'ẵ': 'a', 'ặ': 'a',
        'â': 'a', 'ấ': 'a', 'ầ': 'a', 'ẩ': 'a', 'ẫ': 'a', 'ậ': 'a',
        'é': 'e', 'è': 'e', 'ẻ': 'e', 'ẽ': 'e', 'ẹ': 'e',
        'ê': 'e', 'ế': 'e', 'ề': 'e', 'ể': 'e', 'ễ': 'e', 'ệ': 'e',
        'í': 'i', 'ì': 'i', 'ỉ': 'i', 'ĩ': 'i', 'ị': 'i',
        'ó': 'o', 'ò': 'o', 'ỏ': 'o', 'õ': 'o', 'ọ': 'o',
        'ô': 'o', 'ố': 'o', 'ồ': 'o', 'ổ': 'o', 'ỗ': 'o', 'ộ': 'o',
        'ơ': 'o', 'ớ': 'o', 'ờ': 'o', 'ở': 'o', 'ỡ': 'o', 'ợ': 'o',
        'ú': 'u', 'ù': 'u', 'ủ': 'u', 'ũ': 'u', 'ụ': 'u',
        'ư': 'u', 'ứ': 'u', 'ừ': 'u', 'ử': 'u', 'ữ': 'u', 'ự': 'u',
        'ý': 'y', 'ỳ': 'y', 'ỷ': 'y', 'ỹ': 'y', 'ỵ': 'y',
        'đ': 'd',
    }
    result = text.lower()
    for diacritic, plain in replacements.items():
        result = result.replace(diacritic, plain)
    return result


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


def _extract_budget(query: str) -> int | None:
    """Extract budget from query."""
    q = _normalize(query)

    m = re.search(r"(\d+)\s*(?:ty)(?:\s*(\d+)\s*(?:trieu|tr))?", q)
    if m:
        billions = int(m.group(1)) * 1_000_000_000
        millions = int(m.group(2)) * 1_000_000 if m.group(2) else 0
        return billions + millions

    m = re.search(r"(\d+)\s*(?:trieu|tr)", q)
    if m:
        return int(m.group(1)) * 1_000_000

    m = re.search(r"(?:duoi|chi|it hon|max|toi da)\s*(\d+)", q)
    if m:
        value = int(m.group(1))
        return value * 1_000_000 if value < 1000 else value

    return None


def _extract_seats(query: str) -> int | None:
    """Extract seat count from query."""
    q = _normalize(query)

    m = re.search(r"(\d+)\s*(?:cho|nguoi)", q)
    if m:
        return int(m.group(1))

    m = re.search(r"nha\s*(\d+)\s*nguoi", q)
    if m:
        return int(m.group(1))

    return None


def _extract_usage(query: str) -> UsageType | None:
    """Extract usage type from query."""
    q = _normalize(query)

    if re.search(r"(?:di|di)\s*(?:pho|thanh pho)\s*(?:hang ngay)?", q):
        return UsageType.CITY
    if re.search(r"di\s*lam", q):
        return UsageType.CITY
    if re.search(r"noi\s*do", q):
        return UsageType.CITY
    if re.search(r"ve\s*que", q):
        return UsageType.LONG_DISTANCE
    if re.search(r"(?:di\s*tinh|duong\s*dai)", q):
        return UsageType.LONG_DISTANCE
    if re.search(r"(?:gia\s*dinh|ca\s*nha)", q):
        return UsageType.FAMILY

    return None


def _extract_distance(query: str) -> float | None:
    """Extract daily distance from query."""
    q = _normalize(query)

    m = re.search(r"(\d+)\s*km\s*(?:/\s*ngay|moi ngay|hang ngay)", q)
    if m:
        return float(m.group(1))

    m = re.search(r"moi ngay\s*(\d+)\s*km", q)
    if m:
        return float(m.group(1))

    return None


def _extract_range(query: str) -> float | None:
    """Extract range requirement from query."""
    q = _normalize(query)

    m = re.search(r"range\s*(?:it nhat|toi thieu|tren|cao)?\s*(\d+)\s*km", q)
    if m:
        return float(m.group(1))

    return None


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
        "usage_modes": usage_modes if usage_modes else ([usage.value if usage else ""]),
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
