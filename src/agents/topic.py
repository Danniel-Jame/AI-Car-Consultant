"""Topic detection — single user query may span multiple topics.

Detection priority: specific (lifestyle/scenario/aftersales) → broad (objection)
→ generic informational (financial/competitor) → default technical.
This way a query like "Mệnh thủy, VF 5 giá bao nhiêu?" returns [lifestyle, financial],
not just [financial].
"""

from __future__ import annotations

from typing import Final

from src.agents.parser import normalize_text

TOPIC_TECHNICAL: Final = "technical"
TOPIC_FINANCIAL: Final = "financial"
TOPIC_LIFESTYLE: Final = "lifestyle"
TOPIC_SCENARIO: Final = "scenario"
TOPIC_OBJECTION: Final = "objection"
TOPIC_COMPETITOR: Final = "competitor"
TOPIC_AFTERSALES: Final = "aftersales"
TOPIC_CLOSING: Final = "closing"

ALL_TOPICS: Final = frozenset({
    TOPIC_TECHNICAL, TOPIC_FINANCIAL, TOPIC_LIFESTYLE,
    TOPIC_SCENARIO, TOPIC_OBJECTION, TOPIC_COMPETITOR,
    TOPIC_AFTERSALES, TOPIC_CLOSING,
})

TOPIC_BASE: Final = TOPIC_TECHNICAL

# Specific topics first (rare signals, easy to lose), generic informational last
_TOPIC_KEYWORDS: Final[dict[str, tuple[str, ...]]] = {
    # 1. Specific topics first
    TOPIC_LIFESTYLE: (
        "phong thuy", "menh", "tang", "tang xe",
        "phu nu", "phu nu lai", "nguoi cao tuoi", "doanh nhan",
        "tech lover", "cong nghe", "luxury",
    ),
    TOPIC_SCENARIO: (
        "grab", "xanh sm", "gojek", "be ", "dich vu",
        "deo", "duong nui", "cao toc", "lien tinh",
        "ngo hep", "doi xe", "thay xe", "fleet", "doanh nghiep",
        "hang xe", "cho hang", "cho hoa", "do an",
    ),
    TOPIC_AFTERSALES: (
        "bao duong", "phu tung", "bao hanh", "claim",
        "cuu ho", "sua chua", "ota", "update phan mem",
        "nang cap", "recalls", "trienhoi", "triệu hồi",
        "thay pin", "den showrom", "showroom gan",
    ),
    TOPIC_CLOSING: (
        "dat coc", "đặt cọc", "hop dong", "hợp đồng",
        "khuyen mai", "khuyến mãi", "uu dai", "ưu đãi",
        "mau con hang", "màu còn hàng", "thoi gian giao",
        "giao trong", "ky hop dong", "ký hợp đồng",
    ),
    # 2. Objection — broad keywords, often inside other intents
    TOPIC_OBJECTION: (
        "khong ben", "không bền", "het pin", "hết pin",
        "mat gia", "mất giá", "showroom it",
        "pin hong", "sợ pin", "so pin", "lo lang",
        "nghi ngo", "tram cam", "khong tin",
        "doi ly", "doi tra", "doi ý", "bi loi",
        "dong bang", "vo trung", "lua dao",
    ),
    # 3. Generic informational last so we don't steal topic from above
    TOPIC_FINANCIAL: (
        "tra gop", "trả góp", "lai suat", "lãi suất",
        "bao hiem", "bảo hiểm", "le phi", "lệ phí",
        "truoc ba", "trước bạ", "tco", "chi phi",
        "chi phí", "tiet kiem", "tiết kiệm",
        "thue pin", "thuê pin", "mua pin",
        "thu tuc", "thủ tục", "dang ky", "đăng ký",
        "lan banh", "lăn bánh", "gia bao nhieu",
        "giá bao nhiêu", "gia xe", "giá xe",
        "bao nhieu tien", "bao nhiêu tiền",
    ),
    TOPIC_COMPETITOR: (
        "toyota", "kia", "mazda", "honda", "hyundai",
        "xe xang", "xe xăng", "xe nhat", "xe nhật",
        "xe trung quoc", "xe hàn quốc", "hàn quốc",
        "dien so sanh", "xe điện so sánh",
        "vs ", "so sanh", "so sánh", "khac nhau",
        "khác nhau", "hon hay",
    ),
}


def detect_topics(query: str) -> list[str]:
    """Return ALL topics matching the query.

    Multi-topic queries are common ("Mệnh thủy, VF 5 giá bao nhiêu?" matches
    BOTH lifestyle AND financial). Order by detection priority.

    Always returns at least [TOPIC_BASE] so callers can safely use the result.
    """
    if not query or not query.strip():
        return [TOPIC_BASE]

    q = normalize_text(query)
    found: list[str] = []

    for topic, keywords in _TOPIC_KEYWORDS.items():
        if topic in found:
            continue
        if any(k in q for k in keywords):
            found.append(topic)

    if TOPIC_BASE not in found:
        found.insert(0, TOPIC_BASE)
    return found


def detect_topic(query: str) -> str:
    """Primary topic (first by detection priority). Backward-compat for callers that need 1 string."""
    topics = detect_topics(query)
    return topics[0]
