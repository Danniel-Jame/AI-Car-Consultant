"""Shared extraction and parsing utilities for VinFast AI Agent."""

import re

from src.models.recommendation_schemas import UsageType


def normalize_text(text: str) -> str:
    """Normalize Vietnamese diacritics to ASCII for robust regex matching."""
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

    # Normalize common Vietnamese typing mistakes and brand typos
    result = re.sub(r"\b(?:vin\s*fat|vinfat|vin\s*phat|vfast|vinfa)\b", "vinfast", result)
    result = re.sub(r"\b(?:gao|bao)\s*(?:nhjeu|nhiu|nhju)\b", "bao nhieu", result)
    result = re.sub(r"\b(?:xe\s*djen|oto\s*djen)\b", "xe dien", result)
    result = re.sub(r"\b(?:khuyen\s*maj|uu\s*daj)\b", "khuyen mai", result)

    # Teencode & abbreviations
    result = re.sub(r"\bbn\b", "bao nhieu", result)
    result = re.sub(r"\bz\b", "vay", result)
    result = re.sub(r"\be\s+oi\b", "em oi", result)
    result = re.sub(r"\bko\b", "khong", result)
    result = re.sub(r"\bdc\b", "duoc", result)

    # Normalize common English automotive terms (Code-switching / Vietglish)
    result = re.sub(r"\b(?:trunk|boot\s*space|luggage\s*space|cargo\s*space)\b", "cop xe", result)
    result = re.sub(r"\b(?:price|pricing|cost)\b", "gia", result)
    result = re.sub(r"\b(?:test\s*drive)\b", "lai thu", result)
    result = re.sub(r"\b(?:down\s*payment)\b", "tra truoc", result)
    result = re.sub(r"\b(?:interest\s*rate)\b", "lai suat", result)
    result = re.sub(r"\b(?:range|driving\s*range)\b", "tam xa", result)
    result = re.sub(r"\b(?:sunroof|panoramic\s*roof)\b", "cua so troi", result)
    result = re.sub(r"\b(?:fast\s*charg(?:e|ing))\b", "sac nhanh", result)
    result = re.sub(r"\b(?:deposit)\b", "dat coc", result)
    result = re.sub(r"\b(?:installment|monthly\s*payment)\b", "tra gop", result)
    result = re.sub(r"\b(?:warranty)\b", "bao hanh", result)
    result = re.sub(r"\b(?:specifications?|specs?)\b", "thong so", result)

    # Normalize VinFast model spacing
    result = re.sub(r"\bvfe\s*34\b", "vf e34", result)
    result = re.sub(r"\bvfwild\b", "vf wild", result)
    result = re.sub(r"\bvf\s*m[pv]{2}\s*7\b", "vf mpv7", result)
    result = re.sub(r"\bmvp\b", "mpv", result)
    return result


def extract_budget(query: str) -> int | None:
    """Extract budget in VND from natural language query."""
    q = normalize_text(query)

    # Ignore vehicle price inquiry queries (e.g. "VF 8 giá 500 triệu", "VF 3 bao nhiêu", "xác nhận VF 8 giá 500 triệu")
    if re.search(r"\bvf\s*\w+\s*(?:co\s*)?gia\s*\d+", q) or re.search(r"\bgia\s*(?:xe\s*)?vf\s*\w+\s*(?:la\s*)?\d+", q) or re.search(r"xac\s*nhan.*(?:vf|xe).*(?:gia\s*)?\d+", q):
        return None

    # English: e.g. "700 million VND", "1.5 billion"
    m_eng_m = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:million|mil)\b", q)
    if m_eng_m:
        val = float(m_eng_m.group(1).replace(",", "."))
        return int(val * 1_000_000)
    m_eng_b = re.search(r"(\d+(?:[.,]\d+)?)\s*billion\b", q)
    if m_eng_b:
        val = float(m_eng_b.group(1).replace(",", "."))
        return int(val * 1_000_000_000)

    # 1. Decimal billions: e.g. "1,6 tỷ", "1.6 ty", "2.5 tỷ"
    m_dec = re.search(r"(\d+[.,]\d+)\s*(?:ty|tỷ)\b", q)
    if m_dec:
        val = float(m_dec.group(1).replace(",", "."))
        return int(val * 1_000_000_000)

    # 2. Integer Billions + optional millions: e.g. "1 tỷ 2", "1 ty 200 tr", "2 tỷ"
    m_bill = re.search(r"(\d+)\s*(?:ty\b|tỷ\b)(?:\s*(\d+)\s*(?:trieu\b|tr\b)?)?", q)
    if m_bill:
        billions = int(m_bill.group(1)) * 1_000_000_000
        millions = int(m_bill.group(2)) if m_bill.group(2) else 0
        if millions > 0:
            if millions < 10:
                millions *= 100_000_000  # "1 tỷ 2" = 1.2 tỷ = 1 tỷ 200 triệu
            elif millions < 1000:
                millions *= 1_000_000
        return billions + millions

    # 3. Triệu / Tr: Bắt buộc word boundary, không được nhầm với km, trẻ, người, chỗ
    m_mil = re.search(r"(\d+)\s*(?:trieu\b|tr\b(?!\s*(?:tre|nho|em|con|nguoi|cho|thang|nam|km)))", q)
    if m_mil:
        val_str = m_mil.group(1)
        if not re.search(r"\b" + val_str + r"\s*km\b", q):
            return int(val_str) * 1_000_000

    # 4. Ngân sách / Dưới / Tối đa: KHÔNG match nếu sau đó là km, chỗ, người, tuổi, tháng
    m_ctx = re.search(r"(?:ngan sach|tai chinh|duoi|it hon|max|toi da|tam|khoang)\s*(?:la\s*)?(\d+)\s*(?:trieu\b|tr\b|ty\b|vnd\b|d\b)?", q)
    if m_ctx:
        val_str = m_ctx.group(1)
        # Avoid matching distance: "khoảng 200 km"
        after_text = q[m_ctx.end(1):m_ctx.end(1) + 15]
        if any(unit in after_text for unit in ["km", "cay", "nguoi", "cho", "tuoi", "thang", "nam"]):
            return None
        # If no currency unit, require explicit financial keyword
        has_currency = any(u in m_ctx.group(0) for u in ["trieu", "tr", "ty", "vnd", "d"])
        has_fin_lead = any(k in m_ctx.group(0) for k in ["ngan sach", "tai chinh"])
        if has_currency or has_fin_lead:
            value = int(val_str)
            if "ty" in m_ctx.group(0):
                return value * 1_000_000_000
            return value * 1_000_000 if value < 1000 else value

    return None


def extract_seats(query: str) -> int | None:
    """Extract seat count requirement from natural language query."""
    q = normalize_text(query)

    # 0. English: "family of 5", "5 seats", "seats for 5"
    m_eng_fam = re.search(r"\b(?:family\s+of|seats?\s+for|party\s+of)\s+(\d+)\b", q)
    if m_eng_fam:
        return int(m_eng_fam.group(1))
    m_eng_seats = re.search(r"(\d+)\s*seats?\b", q)
    if m_eng_seats:
        return int(m_eng_seats.group(1))

    # 0. Vợ chồng / độc thân
    if re.search(r"(?:2\s*vo\s*chong|hai\s*vo\s*chong|vo\s*chong|2\s*vc)\b", q):
        return 2
    if re.search(r"(?:doc\s*than|1\s*minh|mot\s*minh|di\s*1\s*minh)\b", q):
        return 2

    # 1. Phân tích kết hợp: X người lớn và Y trẻ nhỏ / con / bé
    adults_m = re.search(r"(\d+)\s*(?:nguoi\s*lon|lon\b)", q)
    children_m = re.search(r"(\d+)\s*(?:tre\s*nho|tre\s*em|tre\b|be\b|con\s*nho|con\b)", q)
    if adults_m and children_m:
        return int(adults_m.group(1)) + int(children_m.group(1))

    # 2. Rõ ràng: X chỗ
    m = re.search(r"(\d+)\s*cho\b", q)
    if m:
        return int(m.group(1))

    # 3. Rõ ràng: X người
    m = re.search(r"(?:nha|gia\s*dinh|ca\s*nha)?(?:\s*(?:toi|co|anh|chi|em))?\s*(\d+)\s*nguoi\b", q)
    if m:
        return int(m.group(1))

    # 4. Chỉ nhắc người lớn
    if adults_m:
        return int(adults_m.group(1))

    # 5. Số lượng đơn thuần khi khách hàng trả lời (ví dụ "7", "6", "5", "4", "8", "9", "chọn 7", "lấy 7", "tầm 7")
    bare_m = re.search(r"^(?:chon\s+|lay\s+|tam\s+|khoang\s+)?([2-9]|1[0-6])\b", q)
    if bare_m and not re.search(r"\b(?:ty|trieu|tr|km|tuoi|thang|nam)\b", q):
        return int(bare_m.group(1))

    return None



def extract_usage(query: str) -> UsageType | None:
    """Extract primary usage type from natural language query."""
    q = normalize_text(query)

    if re.search(r"di\s*(?:trong\s*)?(?:pho|thanh pho)\s*(?:hang ngay)?", q):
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


def extract_distance(query: str) -> float | None:
    """Extract daily travel distance in km from query."""
    q = normalize_text(query)

    m = re.search(r"(\d+)\s*km\s*(?:/\s*ngay|moi ngay|hang ngay)", q)
    if m:
        return float(m.group(1))

    m = re.search(r"moi ngay\s*(\d+)\s*km", q)
    if m:
        return float(m.group(1))

    m = re.search(r"(?:moi|hang) ngay\s*(?:di\s*)?(\d+)\s*km", q)
    if m:
        return float(m.group(1))

    m_trip = re.search(r"(?:khoang|tam|hay)?\s*(\d+)\s*km\s*(?:1|mot)?\s*chieu", q)
    if m_trip:
        return float(m_trip.group(1)) * 2  # roundtrip daily distance

    return None


def extract_range(query: str) -> float | None:
    """Extract minimum required battery range in km from query."""
    q = normalize_text(query)

    # Daily-commute phrasing is never a range requirement - bail out early so the
    # broad "quang duong"/"di" patterns below cannot misread a per-day distance.
    if re.search(r"(\d+)\s*km\s*(?:/|mot|moi|per)\s*(?:ngay|ng|dong)", q) or \
       re.search(r"(?:moi ngay|hang ngay)\s*(\d+)\s*km", q) or \
       re.search(r"(?:moi ngay|hang ngay)\s*di\s*(\d+)\s*km", q) or \
       re.search(r"quang duong\s*(?:di\s*)?(?:moi ngay|hang ngay)", q):
        return None

    # Explicit range requirement, e.g. "range tối thiểu 500km", "tầm hoạt động 500km".
    # normalize_text rewrites "range" to "tam xa", so match both spellings.
    m = re.search(r"(?:range|tam xa)\s*(?:it nhat|toi thieu|tren|cao|toi da)?\s*(\d+)\s*km", q)
    if m:
        return float(m.group(1))
    m = re.search(r"(?:tam hoat dong|quang duong)\s*(?:it nhat|toi thieu|tren|toi da|can|muon|co)?\s*(\d+)\s*km", q)
    if m:
        return float(m.group(1))

    # Natural phrasing: "cần xe chạy 500km", "xe chạy được 500km", "đi xa 500km".
    m = re.search(r"(?:chay|chay duoc|chay xa|di xa|du|di)\s*(?:duoc|tinh tu|toi da|hang ngay|moi ngay)?\s*(\d+)\s*km", q)
    if m:
        return float(m.group(1))

    # "500km/lần sạc" or "500 km mỗi lần sạc"
    m = re.search(r"(\d+)\s*km\s*(?:/|mot|moi)\s*(?:lan|mot lan)\s*sac", q)
    if m:
        return float(m.group(1))

    return None


def extract_phone(query: str) -> str | None:
    """Extract and normalize Vietnamese mobile phone numbers to 0xxxxxxxxx."""
    match = re.search(r"(?:\+84|84|0)(?:[\s.-]*[35789])(?:[\s.-]*\d){8}\b", query)
    if match:
        raw = match.group(0)
        digits = re.sub(r"[\s.-]", "", raw)
        if digits.startswith("+84"):
            digits = "0" + digits[3:]
        elif digits.startswith("84") and len(digits) == 11:
            digits = "0" + digits[2:]
        return digits
    return None


def extract_city(query: str) -> str | None:
    """Extract city code (hn or hcm) from query."""
    q = normalize_text(query)
    if re.search(r"\b(?:hcm|tphcm|sai gon|ho chi minh)\b", q):
        return "hcm"
    if re.search(r"\b(?:hn|ha noi)\b", q):
        return "hn"
    return None
