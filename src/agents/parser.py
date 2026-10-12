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
    return result


def extract_budget(query: str) -> int | None:
    """Extract budget in VND from natural language query."""
    q = normalize_text(query)

    # 1. Tỷ + triệu: e.g. "1 tỷ 2", "1 ty 200 tr"
    m = re.search(r"(\d+)\s*(?:ty\b)(?:\s*(\d+)\s*(?:trieu\b|tr\b)?)?", q)
    if m:
        billions = int(m.group(1)) * 1_000_000_000
        millions = int(m.group(2)) * 1_000_000 if m.group(2) else 0
        return billions + millions

    # 2. Triệu / Tr: Bắt buộc word boundary, loại trừ trường hợp 'tr' đứng trước từ chỉ trẻ em/người
    # Tránh "2 trẻ nhỏ" / "3 trẻ em" bị bắt nhầm thành "2 tr"!
    m = re.search(r"(\d+)\s*(?:trieu\b|tr\b(?!\s*(?:tre|nho|em|con|nguoi|cho|thang|nam)))", q)
    if m:
        return int(m.group(1)) * 1_000_000

    # 3. Dưới / Tối đa: Tránh 'chi' (vì 'chị' normalize thành 'chi')
    m = re.search(r"(?:duoi|it hon|max|toi da|ngan sach|tam|khoang)\s*(\d+)\s*(?:trieu\b|tr\b|ty\b)?", q)
    if m:
        value = int(m.group(1))
        if "ty" in m.group(0):
            return value * 1_000_000_000
        return value * 1_000_000 if value < 1000 else value

    return None


def extract_seats(query: str) -> int | None:
    """Extract seat count requirement from natural language query."""
    q = normalize_text(query)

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
    m = re.search(r"(\d+)\s*nguoi\b", q)
    if m:
        return int(m.group(1))

    m = re.search(r"nha\s*(\d+)\s*nguoi\b", q)
    if m:
        return int(m.group(1))

    # 4. Chỉ nhắc người lớn
    if adults_m:
        return int(adults_m.group(1))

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
