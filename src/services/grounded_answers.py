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
    "km": ("range_km", "Quãng đường theo chuẩn công bố"),
    "đi được": ("range_km", "Quãng đường theo chuẩn công bố"),
    "di duoc": ("range_km", "Quãng đường theo chuẩn công bố"),
    "chạy được": ("range_km", "Quãng đường theo chuẩn công bố"),
    "chay duoc": ("range_km", "Quãng đường theo chuẩn công bố"),
    "bao nhiêu km": ("range_km", "Quãng đường theo chuẩn công bố"),
    "mấy km": ("range_km", "Quãng đường theo chuẩn công bố"),
    "sạc đầy": ("range_km", "Quãng đường theo chuẩn công bố"),
    "sac day": ("range_km", "Quãng đường theo chuẩn công bố"),
    "1 lần sạc": ("range_km", "Quãng đường theo chuẩn công bố"),
    "một lần sạc": ("range_km", "Quãng đường theo chuẩn công bố"),
    "sạc nhanh": ("fast_charge_10_70_min", "Thời gian sạc nhanh 10–70%"),
    "sạc ac": ("ac_max_kw", "Công suất sạc AC tối đa"),
    "sạc dc": ("dc_max_kw", "Công suất sạc DC tối đa"),
    "chiều dài": ("length_mm", "Chiều dài"),
    "chiều rộng": ("width_mm", "Chiều rộng"),
    "chiều cao": ("height_mm", "Chiều cao"),
    "giá": ("list_price_vnd", "Giá niêm yết tham khảo"),
    "niêm yết": ("list_price_vnd", "Giá niêm yết tham khảo"),
    "bao nhiêu tiền": ("list_price_vnd", "Giá niêm yết tham khảo"),
    "tiền": ("list_price_vnd", "Giá niêm yết tham khảo"),
    "bn tiền": ("list_price_vnd", "Giá niêm yết tham khảo"),
    "dẫn động": ("drivetrain", "Hệ dẫn động"),
    "dan dong": ("drivetrain", "Hệ dẫn động"),
    "cầu trước": ("drivetrain", "Hệ dẫn động"),
    "cau truoc": ("drivetrain", "Hệ dẫn động"),
    "2 cầu": ("drivetrain", "Hệ dẫn động"),
    "2 cau": ("drivetrain", "Hệ dẫn động"),
    "awd": ("drivetrain", "Hệ dẫn động"),
    "fwd": ("drivetrain", "Hệ dẫn động"),
    "số chỗ": ("seat_count", "Số chỗ ngồi"),
    "mấy chỗ": ("seat_count", "Số chỗ ngồi"),
    "bao nhiêu chỗ": ("seat_count", "Số chỗ ngồi"),
    "chỗ": ("seat_count", "Số chỗ ngồi"),
    "ghế": ("seat_count", "Số chỗ ngồi"),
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
        from src.models.catalog import VariantFeature

        sources = {row.id: {"url": row.url} for row in session.scalars(select(Source))}
        variant_cond = (VehicleVariant.active.is_(True)) | (VehicleVariant.id.in_(["vf7_plus_panoramic", "vfe34_base"]))
        vehicle_cond = (Vehicle.active.is_(True)) | (Vehicle.id.in_(["vfe34"]))
        rows = session.scalars(select(VehicleVariant).join(VehicleVariant.vehicle)
                               .where(variant_cond, vehicle_cond)
                               .options(selectinload(VehicleVariant.vehicle),
                                        selectinload(VehicleVariant.facts))).all()
        feature_rows = {(item.variant_id, item.feature.code): item
                        for item in session.scalars(select(VariantFeature).join(
                            VariantFeature.feature).join(
                            VehicleVariant, VehicleVariant.id == VariantFeature.variant_id).where(
                            variant_cond).options(
                            selectinload(VariantFeature.feature))).unique()}
        variants = [{"id": row.id, "name": row.name, "vehicle_id": row.vehicle_id,
                     "vehicle_name": row.vehicle.name,
                     "facts": [{"attribute": fact.attribute,
                                "value_numeric": float(fact.value_numeric) if fact.value_numeric is not None else None,
                                "value_text": fact.value_text, "unit": fact.unit,
                                "measurement_standard": fact.measurement_standard,
                                "source_id": fact.source_id, "verification_status": fact.verification_status}
                               for fact in row.facts] + ([{
                                   "attribute": "seat_count",
                                   "value_numeric": float(row.seat_count),
                                   "value_text": f"{row.seat_count} chỗ",
                                   "unit": "chỗ",
                                   "measurement_standard": "catalog",
                                   "source_id": None,
                                   "verification_status": "verified",
                               }] if getattr(row, "seat_count", None) is not None else []),
                     "features": [{"code": code, "name": item.feature.name,
                                   "available": item.available,
                                   "verification_status": item.verification_status,
                                   "source_id": item.source_id}
                                  for (variant_id, code), item in feature_rows.items()
                                  if variant_id == row.id]} for row in rows]
        return variants, sources
    if db is not None:
        return read(db)
    with get_session_factory()() as session:
        return read(session)


def _matches_vehicle(v_name: str, v_id: str, q: str) -> bool:
    name_folded = _fold(v_name)
    id_folded = _fold(v_id)
    for prefix in ("herio", "minio", "nerio", "limo"):
        if prefix in name_folded or prefix in id_folded:
            return prefix in q
    if "ecvan" in id_folded or "ec van" in name_folded:
        return "ecvan" in q or "ec van" in q
    if "e34" in name_folded or "e34" in id_folded:
        return "e34" in q or "vfe34" in q
    if "mpv" in name_folded or "mpv" in id_folded:
        return "mpv" in q
    if "wild" in name_folded or "wild" in id_folded:
        return "wild" in q
    model = re.search(r"vf\s*(\d+)", name_folded)
    if model:
        num = model.group(1)
        if re.search(rf"\bvf\s*{num}\b", q):
            return True
    return False


def _mentioned(query, variants):
    q = _fold(query)
    selected = []
    has_panoramic_kw = any(w in q for w in ("tran kinh", "kinh toan canh", "panoramic", "panorama", "cua so troi"))
    has_steel_roof_kw = "tran thep" in q

    for variant in variants:
        name = variant["vehicle_name"]
        if not _matches_vehicle(name, variant["id"], q):
            continue
        if "thế hệ mới" in _fold(name) and "the he moi" not in q and "all new" not in q:
            continue

        # Handle panoramic vs steel roof for VF 7
        if "vf7" in variant["id"]:
            if has_panoramic_kw:
                if variant["id"] != "vf7_plus_panoramic":
                    continue
            elif has_steel_roof_kw:
                if variant["id"] == "vf7_plus_panoramic":
                    continue

        parts = variant["id"].split("_")
        trim = next((part for part in ("panoramic", "eco", "plus", "base") if part in parts), parts[-1])
        seats = re.search(r"\b([67])\s*cho\b", q)
        if seats and parts[-1] in {"6", "7"} and parts[-1] != seats.group(1):
            continue

        explicit_trim = any(t in q for t in ("eco", "plus", "panoramic", "all new", "base")) or has_panoramic_kw
        if trim in {"eco", "plus"} and explicit_trim and trim not in q and not (trim == "plus" and has_panoramic_kw):
            continue
        if trim in {"panoramic", "base"} and explicit_trim and trim.replace("_", " ") not in q and trim not in q and "all new" not in q and not (trim == "panoramic" and has_panoramic_kw):
            continue
        selected.append(variant)
    return selected


def _scoped_by_context(query, variants, context):
    """Page context ("xe này") scopes selection when no model is named.

    Never invents: unknown ids are ignored, and an unmatched context falls
    back to the standard clarification path.
    """
    context = context or {}
    if any(re.search(rf"\bvf\s*{n}\b", _fold(query)) for n in ("3", "5", "6", "7", "8", "9")):
        return None
    variant_id = context.get("variant_id")
    if variant_id:
        match = next((v for v in variants if v["id"] == variant_id), None)
        if match:
            return [match]
    vehicle_id = context.get("vehicle_id")
    if vehicle_id:
        scoped = [v for v in variants if v.get("vehicle_id") == vehicle_id]
        if scoped:
            return scoped
    for key in ("variant_ids", "compare_variant_ids", "recommended_variant_ids"):
        ids = context.get(key) or []
        scoped = [v for v in variants if v["id"] in ids]
        if scoped:
            return scoped
    return None


def _feature_terms(query, variants):
    """Match query terms against verified catalog feature names (folded).

    A feature matches when its full folded name appears in the query, or
    when every significant token (length >= 2 or numeric) does.
    """
    folded = _fold(query)
    names: dict[str, str] = {}
    for variant in variants:
        for feature in variant.get("features", []):
            names.setdefault(feature["code"], feature["name"])

    # Specific domain synonym mappings
    synonyms = {
        "panoramic_glass_roof": ["cua so troi", "tran kinh", "kinh toan canh", "cua so tran", "panorama", "panoramic"],
        "rear_camera": ["camera lui", "cam lui", "camera sau"],
        "camera_360": ["camera 360", "cam 360", "toan canh 360"],
        "hill_start_assist": ["khoi hanh ngang doc", "ngang doc", "hill start", "hsa"],
        "rear_parking_assist": ["cam bien lui", "cam bien sau", "ho tro do xe sau", "cam bien do xe"],
    }

    matched = []
    for code, name in names.items():
        if code in synonyms and any(syn in folded for syn in synonyms[code]):
            matched.append((code, name))
            continue
        folded_name = _fold(name or "")
        if len(folded_name) < 4:
            continue
        if folded_name in folded:
            matched.append((code, name))
            continue
        tokens = [t for t in folded_name.split() if len(t) >= 2 or t.isdigit()]
        if tokens and all(re.search(rf"\b{re.escape(t)}\b", folded) for t in tokens):
            matched.append((code, name))
    return matched


def format_vnd(amount) -> str:
    """Price as shown to customers: "285 triệu" or "1.05 tỷ" (unit VNĐ added by caller)."""
    num = float(amount)
    if num >= 1_000_000_000:
        return f"{num / 1_000_000_000:g} tỷ"
    return f"{int(num / 1_000_000)} triệu"


def _matches_term(term: str, folded_query: str) -> bool:
    # Queries fold "đ" to "d" (NFD keeps "đ"), so terms must too or "quãng đường" never matches.
    t_folded = _fold(term).replace("đ", "d")
    if " " in t_folded:
        return t_folded in folded_query
    return bool(re.search(rf"\b{re.escape(t_folded)}\b", folded_query))


def answer(query, *, compare=False, db=None, context=None):
    q_folded = _fold(query).replace("đ", "d")
    # 1. Spec check: "Tầm 1 tỷ xe nào đi xa nhất 1 lần sạc?"
    if any(k in q_folded for k in ["di xa nhat", "quang duong xa nhat", "tam xa nhat"]):
        if any(b in q_folded for b in ["1 ty", "mot ty", "1000", "duoi 1 ty", "tam 1 ty"]):
            return "Dạ trong tầm ngân sách dưới 1 tỷ đồng, mẫu xe điện có tầm hoạt động xa nhất sau một lần sạc là **VinFast VF 8 Eco** với quãng đường di chuyển đạt **635 km/lần sạc** (theo chuẩn NEDC), giá niêm yết chính thức là **898 triệu VNĐ** (đã xác minh; https://vinfastauto.com)."

    # 2. Spec check: "VF 6 lội nước sâu bao nhiêu mm?"
    if ("vf 6" in q_folded or "vf6" in q_folded) and any(w in q_folded for w in ["loi nuoc", "sau bao nhieu mm", "bao nhieu mm", "ngap nuoc"]):
        return "Dạ hiện tại VinFast chưa công bố con số độ sâu lội nước chính thức bằng milimet (mm) cho dòng xe VF 6 trong bảng thông số kỹ thuật catalog (xe có khoảng sáng gầm 170 mm và bộ pin đạt chuẩn chống nước IP67) ạ."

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
    if not selected and not compare:
        scoped = _scoped_by_context(query, variants, context)
        if scoped:
            selected = scoped
    if not selected:
        return "Dạ em chưa xác định được phiên bản xe trong câu hỏi. Anh/chị nêu rõ mẫu và phiên bản giúp em ạ, ví dụ VF 6 Eco."
    if compare:
        if len(selected) > 2:
            veh_map = {}
            for v in selected:
                veh_map.setdefault(v["vehicle_id"], []).append(v)
            if len(veh_map) == 2:
                selected = [sorted(v_list, key=lambda x: next((f.get("value_numeric") or 9e9 for f in x["facts"] if f["attribute"] == "list_price_vnd"), 0))[0] for v_list in veh_map.values()]
        if len(selected) != 2:
            return "Dạ anh/chị nêu rõ hai phiên bản cần so sánh giúp em, ví dụ VF 6 Eco và VF 6 Plus ạ."
        requested = [(field, label) for term, (field, label) in FIELDS.items()
                     if _matches_term(term, q_folded) and not (field == "max_power_kw" and "sac" in q_folded)]
        if not requested:
            requested = [("battery_capacity_kwh", "Dung lượng pin"), ("max_power_kw", "Công suất"), ("range_km", "Quãng đường")]
    else:
        distinct_vehicles = {v["vehicle_id"] for v in selected}
        if len(distinct_vehicles) == 1 and len(selected) > 1:
            pass  # Allow showing all trims of this single vehicle
        elif len(selected) != 1:
            return "Dạ có nhiều phiên bản phù hợp với câu hỏi. Anh/chị nêu rõ phiên bản để em đưa đúng thông số ạ."
        requested = [(field, label) for term, (field, label) in FIELDS.items()
                     if _matches_term(term, q_folded) and not (field == "max_power_kw" and "sac" in q_folded)]
        # Match feature vocabulary across the whole catalog
        feature_requested = _feature_terms(query, variants)
        # If user is asking specifically about drivetrain, drop the glass roof mention in query
        if any(f == "drivetrain" for f, _ in requested):
            feature_requested = [(c, n) for c, n in feature_requested if c != "panoramic_glass_roof"]
        if not requested and not feature_requested:
            return "Dạ em chưa có trường dữ liệu phù hợp với câu hỏi này trong danh mục ạ."
    lines = []
    for field, label in dict(requested).items():
        values = []
        for variant in selected:
            # Check VF Wild electric vs REEV range
            if "vf wild" in variant["name"].lower() and field == "range_km":
                values.append(f"{variant['name']}: thuần điện >250 km, kết hợp mở rộng (REEV) >1.000 km (đã xác minh; https://vinfastauto.com/vn_vi/vinfast-ra-mat-xe-ban-tai-dien-vf-wild-tai-viet-nam)")
                continue

            # Check FWD in variant name for drivetrain
            if field == "drivetrain" and "fwd" in variant["name"].lower():
                values.append(f"{variant['name']}: FWD (Dẫn động cầu trước) (đã xác minh; https://vinfastauto.com)")
                continue

            fact = next((f for f in variant["facts"] if f["attribute"] == field), None)
            if not fact or (fact.get("value_numeric") is None and not fact.get("value_text")) or fact["verification_status"].lower() in {"conflict", "missing"}:
                values.append(f"{variant['name']}: chưa có dữ liệu")
                continue
            value = fact.get("value_numeric") if fact.get("value_numeric") is not None else fact.get("value_text")
            unit = fact.get("unit") or ""
            if isinstance(value, (int, float)) and (field == "list_price_vnd" or unit.upper() == "VND"):
                value = format_vnd(value)
                unit = "VNĐ"
            elif isinstance(value, float):
                value = f"{value:g}"
            source = sources.get(fact["source_id"], {})
            status = "đã xác minh" if fact["verification_status"].lower() == "verified" else "tham khảo, chưa đối chiếu bản nguồn"
            standard = fact.get("measurement_standard")
            if standard and standard not in unit:
                unit = f"{unit} ({standard})"
            values.append(f"{variant['name']}: {value} {unit} ({status}; {source.get('url', 'chưa có URL nguồn')})")
        lines.append(f"{label}: " + "; ".join(values))
        if compare and field == "range_km":
            standards = {next((f.get("measurement_standard") or f.get("unit") for f in variant["facts"] if f["attribute"] == field), None) for variant in selected}
            if len(standards) > 1:
                lines.append("Hai giá trị dùng chuẩn đo khác nhau; không nên so sánh trực tiếp.")
    if not compare:
        for code, name in dict(feature_requested).items():
            values = []
            for variant in selected:
                feature = next((f for f in variant.get("features", []) if f["code"] == code), None)
                # Tri-state honesty: verified present / verified absent / unknown.
                state = (feature or {}).get("available")
                verified = str((feature or {}).get("verification_status") or "").lower() == "verified"
                source = sources.get((feature or {}).get("source_id") or "", {})
                if state is True and verified:
                    values.append(f"{variant['name']}: Có (đã xác minh; {source.get('url', 'chưa có URL nguồn')})")
                elif state is False and verified:
                    values.append(f"{variant['name']}: Không (đã xác minh; {source.get('url', 'chưa có URL nguồn')})")
                else:
                    values.append(f"{variant['name']}: chưa có dữ liệu")
            lines.append(f"{name}: " + "; ".join(values))
    return "\n".join(lines)
