"""Deterministic answers from the normalized serving catalog.

Unverified entries are labelled as references. Missing and ambiguous entries
are never filled from language-model memory.
"""

import re
import unicodedata

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from src.database import get_session_factory
from src.models.catalog import Source, Vehicle, VehicleVariant
from src.models.foundation import DocumentChunk

FIELDS = {
    "pin": ("battery_capacity_kwh", "Dung lượng pin"),
    "kwh": ("battery_capacity_kwh", "Dung lượng pin"),
    "mã lực": ("max_power_hp_derived", "Công suất quy đổi xấp xỉ"),
    "công suất": ("max_power_kw", "Công suất tối đa"),
    "mô men": ("max_torque_nm", "Mô-men xoắn tối đa"),
    "mo men": ("max_torque_nm", "Mô-men xoắn tối đa"),
    "quãng đường": ("range_km", "Quãng đường theo chuẩn công bố"),
    "tầm hoạt động": ("range_km", "Quãng đường theo chuẩn công bố"),
    "sạc nhanh": ("fast_charge_10_70_min", "Thời gian sạc nhanh 10–70%"),
    "sạc ac": ("ac_max_kw", "Công suất sạc AC tối đa"),
    "sạc dc": ("dc_max_kw", "Công suất sạc DC tối đa"),
    "chiều dài": ("length_mm", "Chiều dài"),
    "chiều rộng": ("width_mm", "Chiều rộng"),
    "chiều cao": ("height_mm", "Chiều cao"),
    "giá": ("list_price_vnd", "Giá niêm yết tham khảo"),
}


# Clarification replies that mean "catalog could not answer this deterministically".
# Callers must fall through to the LLM/heuristic path when they see one of these,
# so they are matched structurally instead of by hardcoded prose prefixes.
_FALLBACK_PREFIXES = (
    "Dạ em chưa xác định được phiên bản xe",
    "Dạ anh/chị nêu rõ hai phiên bản",
    "Dạ có nhiều phiên bản phù hợp",
    "Dạ em chưa có trường dữ liệu",
)


def is_grounded_fallback(text: str | None) -> bool:
    """True when `answer()` returned a clarification instead of catalog facts."""
    if not text:
        return True
    return text.startswith(_FALLBACK_PREFIXES)


def _fold(value):
    return "".join(char for char in unicodedata.normalize("NFD", value.lower()) if unicodedata.category(char) != "Mn")


def _load(db=None):
    def read(session):
        sources = {row.id: {"url": row.url} for row in session.scalars(select(Source))}
        rows = session.scalars(select(VehicleVariant).join(VehicleVariant.vehicle)
                               .where(VehicleVariant.active.is_(True), Vehicle.active.is_(True))
                               .options(selectinload(VehicleVariant.vehicle),
                                        selectinload(VehicleVariant.facts))).all()
        variants = [{"id": row.id, "name": row.name, "vehicle_name": row.vehicle.name,
                     "facts": [{"attribute": fact.attribute,
                                "value_numeric": float(fact.value_numeric) if fact.value_numeric is not None else None,
                                "value_text": fact.value_text, "unit": fact.unit,
                                "source_id": fact.source_id, "verification_status": fact.verification_status}
                               for fact in row.facts]} for row in rows]
        return variants, sources
    if db is not None:
        return read(db)
    with get_session_factory()() as session:
        return read(session)


def _mentioned(query, variants):
    q = _fold(query)
    selected = []
    for variant in variants:
        name = variant["vehicle_name"]
        model = re.search(r"vf\s*(\d+)", _fold(name))
        if not model or not re.search(rf"\bvf\s*{model.group(1)}\b", q):
            continue
        if "thế hệ mới" in _fold(name) and "the he moi" not in q and "all new" not in q:
            continue
        # Filter trim only if user EXPLICITLY mentioned at least one trim keyword.
        # If user mentioned any "eco"/"plus", apply filter to all variants in the dòng;
        # otherwise, keep ALL variants of the matched dòng for compare-style queries.
        trim = variant["id"].split("_")[-1]
        explicit_trim = any(t in q for t in ("eco", "plus", "panoramic", "all new", "base"))
        if trim in {"eco", "plus"} and explicit_trim and trim not in q:
            continue
        # For compound trims like "plus_panoramic" / "all_new_base", only drop if user
        # mentioned at least one trim keyword and this one is wholly absent.
        if trim in {"panoramic", "base"} and explicit_trim and trim.replace("_", " ") not in q and trim not in q and "all new" not in q:
            continue
        selected.append(variant)
    return selected


def answer(query, *, compare=False, db=None):
    variants, sources = _load(db)
    if not compare and "bao hanh" in _fold(query):
        battery = "pin" in _fold(query)
        topic = "warranty_battery" if battery else "warranty"
        if db is not None:
            chunk = db.scalar(select(DocumentChunk).where(DocumentChunk.topic == topic))
        else:
            with get_session_factory()() as session:
                chunk = session.scalar(select(DocumentChunk).where(DocumentChunk.topic == topic))
        if chunk:
            return f"{chunk.content} Nguồn: {chunk.source_url} (mục {chunk.section}). Với xe từng kinh doanh dịch vụ, cần kiểm tra điều kiện riêng."
    selected = _mentioned(query, variants)
    if not selected:
        return "Dạ em chưa xác định được phiên bản xe trong câu hỏi. Anh/chị nêu rõ mẫu và phiên bản giúp em ạ, ví dụ VF 6 Eco."
    if compare:
        if len(selected) != 2:
            return "Dạ anh/chị nêu rõ hai phiên bản cần so sánh giúp em, ví dụ VF 6 Eco và VF 6 Plus ạ."
        requested = [(field, label) for term, (field, label) in FIELDS.items()
                     if _fold(term) in _fold(query) and not (field == "max_power_kw" and "sac" in _fold(query))]
        if not requested:
            requested = [("battery_capacity_kwh", "Dung lượng pin"), ("max_power_kw", "Công suất"), ("range_km", "Quãng đường")]
    else:
        if len(selected) != 1:
            return "Dạ có nhiều phiên bản phù hợp với câu hỏi. Anh/chị nêu rõ phiên bản để em đưa đúng thông số ạ."
        requested = [(field, label) for term, (field, label) in FIELDS.items()
                     if _fold(term) in _fold(query) and not (field == "max_power_kw" and "sac" in _fold(query))]
        if not requested:
            return "Dạ em chưa có trường dữ liệu phù hợp với câu hỏi này trong danh mục ạ."
    lines = []
    for field, label in dict(requested).items():
        values = []
        for variant in selected:
            fact = next((f for f in variant["facts"] if f["attribute"] == field), None)
            if not fact:
                values.append(f"{variant['name']}: chưa có dữ liệu")
                continue
            value = fact.get("value_numeric") if fact.get("value_numeric") is not None else fact.get("value_text")
            if isinstance(value, float):
                value = f"{value:g}"
            source = sources.get(fact["source_id"], {})
            status = "đã xác minh" if fact["verification_status"].lower() == "verified" else "tham khảo, chưa đối chiếu bản nguồn"
            values.append(f"{variant['name']}: {value} {fact.get('unit') or ''} ({status}; {source.get('url', 'chưa có URL nguồn')})")
        lines.append(f"{label}: " + "; ".join(values))
        if compare and field == "range_km":
            standards = {next((f.get("unit") for f in variant["facts"] if f["attribute"] == field), None) for variant in selected}
            if len(standards) > 1:
                lines.append("Hai giá trị dùng chuẩn đo khác nhau; không nên so sánh trực tiếp.")
    return "\n".join(lines)
