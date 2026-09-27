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
        trim = variant["id"].split("_")[-1]
        if trim in {"eco", "plus"} and trim not in q:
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
        return "Tôi chưa xác định được phiên bản xe trong câu hỏi. Hãy nêu rõ mẫu và phiên bản, ví dụ VF 6 Eco."
    if compare:
        if len(selected) != 2:
            return "Hãy nêu đúng hai phiên bản cần so sánh, ví dụ VF 6 Eco và VF 6 Plus."
        requested = [(field, label) for term, (field, label) in FIELDS.items()
                     if _fold(term) in _fold(query) and not (field == "max_power_kw" and "sac" in _fold(query))]
        if not requested:
            requested = [("battery_capacity_kwh", "Dung lượng pin"), ("max_power_kw", "Công suất"), ("range_km", "Quãng đường")]
    else:
        if len(selected) != 1:
            return "Có nhiều phiên bản phù hợp. Hãy nêu rõ phiên bản để tôi đưa đúng thông số."
        requested = [(field, label) for term, (field, label) in FIELDS.items()
                     if _fold(term) in _fold(query) and not (field == "max_power_kw" and "sac" in _fold(query))]
        if not requested:
            return "Tôi chưa có trường dữ liệu phù hợp với câu hỏi này trong catalog."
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
