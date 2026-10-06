"""Topic detection — single user query may span multiple topics.

Detection priority: specific (lifestyle/scenario/closing/aftersales) → broad (objection)
→ generic informational (financial/competitor) → default technical.
This way a query like "Mệnh thủy, VF 5 giá bao nhiêu?" returns [lifestyle, financial, technical],
with primary topic being lifestyle, not technical.
"""

from __future__ import annotations

import re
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

# Keywords are evaluated against normalized text (ASCII lowercase, no diacritics).
# Short ambiguous keywords use word-boundary regex r"\b...\b" to prevent false positives
# (e.g. "ota" matching "toyota", "be" matching "ben", "gia" matching "tang gia", etc.).
_TOPIC_PATTERNS: Final[dict[str, list[re.Pattern]]] = {
    TOPIC_LIFESTYLE: [
        re.compile(p) for p in (
            r"phong thuy", r"\bmenh\b", r"hop menh", r"mau hop", r"mau phong thuy", r"ngu hanh",
            r"sinh nam", r"mang hoa", r"mang kim", r"mang thuy", r"mang tho", r"mang moc",
            r"tuong sinh", r"tuong khac", r"cam dat", r"terracotta", r"sand brown", r"vang anh kim", r"xanh den", r"deep ocean", r"blue storm",
            r"bien so", r"bien 49", r"bien 53", r"ngay dep", r"ngay tot", r"gio hoang dao", r"nhan xe ngay", r"tuoi hop",
            r"tang xe", r"tang vo", r"tang me", r"tang bo", r"tang con",
            r"mua cho vo", r"mua cho me", r"mua cho bo", r"cho vo", r"xe cho vo", r"vo di lam", r"cho chong", r"xe gia dinh", r"cho con di hoc",
            r"phu nu", r"chi em", r"nu lai",
            r"nguoi cao tuoi", r"nguoi gia", r"bo me", r"\bme toi\b", r"\bbo toi\b",
            r"\b\d{1,2}\s*tuoi\b", r"lon tuoi", r"trung nien", r"hu tri",
            r"de lai", r"de su dung", r"de dieu khien", r"moi lai", r"moi co bang", r"moi mua xe", r"lai moi", r"tay lai yeu",
            r"doanh nhan", r"tiep khach", r"sang trong", r"luxury", r"dang cap",
            r"tech lover", r"cong nghe", r"yeu cong nghe", r"do choi cong nghe",
        )
    ],
    TOPIC_SCENARIO: [
        re.compile(p) for p in (
            r"grab", r"xanh sm", r"gojek", r"\bbe\b", r"taxi", r"chay dich vu", r"kinh doanh van tai",
            r"cho khach", r"xe cong nghe", r"dich vu",
            r"cong ty", r"doanh nghiep", r"fleet", r"doi kinh doanh", r"xe cty", r"mua cho nhan vien",
            r"du lich", r"di choi", r"di phuot", r"phuot", r"ve que", r"duong dai", r"tinh xa", r"chay xa", r"lien tinh", r"cao toc",
            r"deo", r"duong nui", r"leo doc", r"tay nguyen", r"tay bac", r"duong doc", r"duong xau",
            r"ngo hep", r"pho co", r"ngach nho", r"duong nho", r"quay dau",
            r"cho hang", r"cho do", r"cho hoa", r"cho rau", r"hang hoa", r"khoang hanh ly", r"cop rong", r"cho do dac",
            r"shipper", r"giao hang", r"ship hang", r"chay ship",
            r"doi xe", r"thay xe", r"ban xe cu", r"len doi", r"thu cu doi moi", r"doi tu", r"doi len", r"doi sang", r"tu vf\s*\d",
            r"doi\s+.*?\s+lay", r"doi\s+.*?\s+cu", r"xe cu", r"thu cu", r"doi moi",
            r"di lam", r"di lam hang ngay", r"\b\d+\s*km\s*/\s*ngay\b", r"\b\d+\s*km/ngay\b", r"\b\d+\s*km\b", r"moi ngay", r"hang ngay",
        )
    ],
    TOPIC_CLOSING: [
        re.compile(p) for p in (
            r"dat coc", r"\bcoc\b", r"giu xe", r"ky hop dong", r"hop dong", r"thu tuc mua", r"mua ngay", r"mua luon",
            r"lai thu", r"dang ky lai thu", r"trai nghiem xe", r"thu xe", r"chay thu",
            r"khuyen mai", r"uu dai", r"giam gia", r"voucher", r"qua tang", r"chuong trinh",
            r"san xe", r"xe co san", r"giao xe", r"giao som", r"lay xe", r"lay som",
            r"trong tuan", r"trong thang", r"\bgap\b", r"can gap", r"can xe gap",
            r"mau con hang", r"mau san", r"co xe ngay", r"giao ngay", r"lay xe ngay",
        )
    ],
    TOPIC_OBJECTION: [
        re.compile(p) for p in (
            r"khong ben", r"kem ben", r"do ben", r"hay hong", r"hay loi", r"loi vat", r"loi phan mem",
            r"nam duong", r"ao pin", r"pin chai", r"chai pin", r"so pin", r"pin bi chai", r"chai sau", r"pin tho", r"do tin cay",
            r"het pin", r"so het pin", r"dung giua duong", r"chet may",
            r"mat gia", r"rot gia", r"ban lai", r"ban lai lo", r"thanh ly",
            r"it showroom", r"it tram sac", r"tram sac it", r"thieu tram sac", r"chung cu khong co sac", r"khong co cho sac",
            r"chay no", r"an toan pin", r"phong chay", r"thuy kich", r"ngap nuoc",
            r"\bso xe\b", r"khong tin tuong", r"hoai nghi", r"nghi ngo", r"doi ly", r"doi tra",
        )
    ],
    TOPIC_FINANCIAL: [
        re.compile(p) for p in (
            r"tra gop", r"vay von", r"ngan hang", r"lai suat", r"goc lai", r"moi thang tra", r"tra truoc", r"bao nhieu phan tram",
            r"bao hiem", r"than vo", r"le phi", r"truoc ba", r"thue truoc ba", r"mien truoc ba", r"nghi dinh 10",
            r"tco", r"chi phi", r"nuoi xe", r"chi phi su dung", r"chi phi sac", r"phi sac", r"tien dien", r"tien sac", r"so voi xang",
            r"thue pin", r"mua pin", r"gia pin", r"goi cuoc", r"phi thue pin",
            r"lan banh", r"gia lan banh", r"gia ban", r"gia xe", r"gia niem yet", r"gia cua", r"gia vf", r"\bgia\b",
            r"bao nhieu tien", r"tiet kiem", r"kinh te", r"ton kem",
        )
    ],
    TOPIC_COMPETITOR: [
        re.compile(p) for p in (
            r"toyota", r"hyundai", r"\bkia\b", r"honda", r"mazda", r"mitsubishi", r"ford", r"nissan", r"peugeot", r"\bmg\b", r"byd", r"tesla",
            r"corolla cross", r"yaris cross", r"creta", r"seltos", r"sonet", r"raize", r"\bi10\b", r"morning", r"cx5", r"crv", r"territory",
            r"xe xang", r"may xang", r"dong co xang", r"xe nhat", r"xe han", r"xe trung quoc",
            r"so sanh", r"so voi", r"hon hay", r"khac gi", r"khac nhau", r"\bvs\b",
        )
    ],
    TOPIC_AFTERSALES: [
        re.compile(p) for p in (
            r"bao duong", r"dinh ky", r"chi phi bao duong", r"cap bao duong", r"lich bao duong",
            r"phu tung", r"linh kien", r"thay the", r"phu tung san khong", r"gia phu tung",
            r"bao hanh", r"che do bao hanh", r"bao hanh pin", r"bao hanh xe", r"7 nam", r"10 nam", r"160000\s*km", r"200000\s*km",
            r"cuu ho", r"cuu ho 24/7", r"hotline cuu ho", r"1900\s*23\s*23\s*89", r"cuu ho pin", r"sac luu dong",
            r"\bota\b", r"cap nhat phan mem", r"update phan mem", r"nang cap phan mem",
            r"sua chua", r"gara", r"xuong dich vu", r"trung tam bao duong",
        )
    ],
}


def detect_topics(query: str) -> list[str]:
    """Return ALL topics matching the query ordered by specific priority.

    Specific topics (lifestyle, scenario, closing, objection, financial, etc.) appear first.
    Base technical topic is appended at the end so caller can safely inspect topics[0]
    as the primary domain.
    """
    if not query or not query.strip():
        return [TOPIC_BASE]

    q = normalize_text(query)
    found: list[str] = []

    for topic, patterns in _TOPIC_PATTERNS.items():
        if topic in found:
            continue
        if any(p.search(q) for p in patterns):
            found.append(topic)

    # Base topic is appended as fallback, never placed at index 0 when specific topic exists
    if TOPIC_BASE not in found:
        found.append(TOPIC_BASE)

    return found


def detect_topic(query: str) -> str:
    """Primary topic (first by detection priority). Backward-compat for callers that need 1 string."""
    topics = detect_topics(query)
    return topics[0]
