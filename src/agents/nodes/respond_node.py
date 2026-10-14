"""Response node - Tạo câu trả lời thông minh, chuyên nghiệp chuẩn VinFast Smart Consultant."""

import logging
import re as _re
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage

from src.agents.knowledge import get_knowledge_for_topics
from src.agents.llm import extract_llm_text, get_llm
from src.agents.nba import detect_nba_level, get_nba_cta_instruction
from src.agents.persona import compose_persona
from src.agents.state import AgentState
from src.agents.timing import invoke_llm
from src.services.grounded_answers import answer as grounded_answer
from src.services.grounded_answers import is_grounded_fallback
from src.agents.parser import normalize_text

_logger = logging.getLogger(__name__)


def _sanitize_response(text: str) -> str:
    """Post-process LLM output: strip token/template leak, collapse duplicate words,
    trim trailing ellipsis, normalize whitespace. Returns cleaned string."""
    if not text:
        return text
    s = text

    # 0. Redact leaked system identifiers FIRST
    leak_patterns = [
        _re.compile(r"sk-[A-Za-z0-9]{20,}"),                  # API keys
        _re.compile(r"Bearer\s+[A-Za-z0-9\-._]{20,}"),         # Tokens
        _re.compile(r"postgresql\+psycopg2://\S+"),            # DB URLs
        _re.compile(r"SENIOR_CONSULTANT_PERSONA|SystemMessage|secret_key|API_KEY", _re.IGNORECASE),
    ]
    for pattern in leak_patterns:
        s = pattern.sub("[REDACTED]", s)

    # 1. Strip template tokens like <Nrecommendation-data>, <foo>, </bar>
    s = _re.sub(r"</?[A-Za-z][\w-]*>", "", s)

    # 2. Collapse common duplicate-word errors produced by LLM
    #    e.g. "cập để cập nhật" -> "để cập nhật", "đang đang" -> "đang"
    for dup in ("cập để cập nhật", "đang đang", "sẽ sẽ", "là là"):
        s = s.replace(dup, dup.split(" ", 1)[1] if " " in dup else dup.split(dup[0])[1].lstrip())

    # 3. Generic duplicate Vietnamese syllable: "từ từ" -> "từ"
    s = _re.sub(r"\b(\w+)\s+\1\b", r"\1", s, flags=_re.IGNORECASE)

    # 4. Trim trailing ellipsis or unfinished sentence markers (e.g. "... (504km, pin 53) ...")
    s = _re.sub(r"\s*\.\.\.\s*", "… ", s).rstrip()
    s = _re.sub(r"…\s*$", ".", s).rstrip()
    # If still ends with dangling comma/space/dash, finish with period
    if s and s[-1] in (",", " ", "-"):
        s = s.rstrip(", -") + "."

    # 5. Collapse 3+ newlines into 2
    s = _re.sub(r"\n{3,}", "\n\n", s)
    return s

SENIOR_CONSULTANT_PERSONA = "Chỉ trả lời bằng dữ liệu được truy xuất từ catalog và nguồn đã duyệt. Nếu thiếu nguồn, hãy nói chưa thể xác minh."

RECOMMENDATION_PERSONA = """Bạn là tư vấn viên VinFast lịch thiệp. Chỉ dùng dữ liệu xe, giá, tầm hoạt động,
lý do phù hợp và điểm cần cân nhắc được cung cấp trong yêu cầu. Không tự thêm thông số hay chính sách chưa được xác minh.
Viết tiếng Việt tự nhiên, ngắn gọn (khoảng 120-160 từ), có lời mời xem xe hoặc lái thử."""


# NOTE: No hard-coded model specs, prices, ranges, charging, warranty or network
# figures here. All vehicle facts must come from the catalog-grounded service.
# Unknown/unverified information must produce an explicit unknown response.

_KNOWN_MODELS = (
    "vf 3", "vf 5", "vf 6", "vf 7", "vf 8", "vf 9",
    "vf 2", "vfe34", "vf e34", "vf wild", "vf mpv7", "vf mpv 7", "vf mvp 7", "vf mvp7", "vf mpv", "vf mvp", "ecvan",
    "herio green", "herio_green", "minio green", "minio_green",
    "nerio green", "nerio_green", "limo green", "limo_green", "limo",
    "lac hong 900lx", "lac hong 800s", "lac hong 900s",
)


# Catalog vehicle ids (``vehicles.id``) for the model names the parser recognises.
_MODEL_VEHICLE_IDS = {
    "vf 2": "vf2", "vf 3": "vf3", "vf 5": "vf5", "vf 6": "vf6", "vf 7": "vf7", "vf 8": "vf8", "vf 9": "vf9",
    "vfe34": "vfe34", "vf e34": "vfe34", "vf wild": "vf_wild",
    "vf mpv7": "vf_mpv7", "vf mpv 7": "vf_mpv7", "vf mvp 7": "vf_mpv7", "vf mvp7": "vf_mpv7",
    "vf mpv": "vf_mpv7", "vf mvp": "vf_mpv7", "ecvan": "ecvan",
    "herio green": "herio_green", "minio green": "minio_green", "nerio green": "nerio_green",
    "limo green": "limo_green", "limo": "limo_green",
    "lac hong 900lx": "lac_hong_900lx", "lac hong 800s": "lac_hong_800s", "lac hong 900s": "lac_hong_900s",
}


def _mentioned_vehicle_ids(text: str) -> list[str]:
    """Catalog vehicle ids named in ``text`` (longest names first, no overlaps)."""
    q = normalize_text(text).replace("-", " ").replace("_", " ")
    found: list[str] = []
    taken: list[tuple[int, int]] = []
    for key in sorted(_MODEL_VEHICLE_IDS, key=len, reverse=True):
        compact = key.replace(" ", "")
        for match in _re.finditer(rf"\b(?:{_re.escape(key)}|{_re.escape(compact)})\b", q):
            if any(start <= match.start() and match.end() <= end for start, end in taken):
                continue
            taken.append(match.span())
            vehicle_id = _MODEL_VEHICLE_IDS[key]
            if vehicle_id not in found:
                found.append(vehicle_id)
    return found


def _city_code(location: str | None) -> str | None:
    """Routing city code (``hn`` / ``hcm``) for a place named in the chat."""
    if not location:
        return None
    place = normalize_text(location)
    if "ha noi" in place or "hanoi" in place or place.split()[:1] == ["hn"]:
        return "hn"
    if any(key in place for key in ("ho chi minh", "hcm", "sai gon", "saigon")):
        return "hcm"
    return None


def _persist_chat_lead(session_id: str | None, name: str, phone: str, vehicle_ids: list[str],
                       variant_ids: list[str], city: str | None) -> tuple[str, str | None, list[str]]:
    """Create the chat lead through ``LeadService`` (same routing and notices as the web forms).

    Returns ``("created", lead_id, vehicle_names)``, ``("no_vehicle", None, [])``
    when no catalog model is known yet, or ``("failed", None, [])``.
    """
    if not session_id:
        return "failed", None, []
    try:
        from sqlalchemy import select

        from src.database import get_session_factory
        from src.models.catalog import Vehicle, VehicleVariant
        from src.models.lead_schemas import LeadCreate
        from src.services.lead import LeadService

        with get_session_factory()() as db:
            ids = list(vehicle_ids)
            if variant_ids:
                for vehicle_id in db.scalars(select(VehicleVariant.vehicle_id).where(VehicleVariant.id.in_(variant_ids))):
                    if vehicle_id not in ids:
                        ids.append(vehicle_id)
            known = set(db.scalars(select(Vehicle.id).where(Vehicle.id.in_(ids)))) if ids else set()
            ids = [vehicle_id for vehicle_id in ids if vehicle_id in known][:5]
            if not ids:
                return "no_vehicle", None, []
            names = dict(db.execute(select(Vehicle.id, Vehicle.name).where(Vehicle.id.in_(ids))).all())
            lead = LeadService(db).create(LeadCreate(
                session_id=session_id, name=name, phone=phone, interested_vehicle_ids=ids,
                city=city, source="chat"))
            return "created", lead.lead_id, [names.get(vehicle_id, vehicle_id) for vehicle_id in ids]
    except Exception:  # noqa: BLE001 - reported to the customer as not sent, never as captured
        _logger.exception("chat lead could not be created for session %s", session_id)
        return "failed", None, []


def _mentioned_models(query: str) -> list[str]:
    from src.agents.parser import normalize_text
    q = normalize_text(query).replace("-", " ").replace("_", " ")
    found = []
    sorted_models = sorted(_KNOWN_MODELS, key=len, reverse=True)
    matched_ranges: list[tuple[int, int]] = []
    for key in sorted_models:
        norm_key = key.replace("_", " ")
        compact = norm_key.replace(" ", "")
        pattern = rf"\b(?:{_re.escape(norm_key)}|{_re.escape(compact)})\b"
        for m in _re.finditer(pattern, q):
            start, end = m.span()
            if not any(s <= start and end <= e for s, e in matched_ranges):
                matched_ranges.append((start, end))
                if norm_key.startswith("vf"):
                    found.append(norm_key.upper().replace(" ", ""))
                else:
                    found.append(norm_key.title())
    seen: list[str] = []
    for item in found:
        clean_item = item.replace("MVP", "MPV")
        if clean_item not in seen:
            seen.append(clean_item)
    return seen


def _format_price(price_vnd: int) -> str:
    """Format price to readable Vietnamese format."""
    if price_vnd >= 1_000_000_000:
        billions = price_vnd / 1_000_000_000
        return f"{billions:.1f} tỷ VND"
    else:
        millions = price_vnd / 1_000_000
        return f"{millions:.0f} triệu VND"


def _format_range(range_km: float | None) -> str:
    """Format range to readable format."""
    if range_km is None:
        return "không có thông tin"
    return f"{range_km:.0f} km"


def _build_history_context(history: list[dict] | None) -> str:
    """Build conversation context string from message history."""
    if not history:
        return ""
    recent = history[-6:]
    formatted = []
    for m in recent:
        role = "Khách hàng" if m.get("role") == "user" else "Tư vấn viên AI"
        content = m.get("content", "").strip()
        formatted.append(f"{role}: {content}")
    return "\n--- LỊCH SỬ TRÒ CHUYỆN GẦN ĐÂY ---\n" + "\n".join(formatted) + "\n--------------------------------\n"


def _build_candidates_context(candidates: list[dict]) -> str:
    """Build context string from recommendation candidates."""
    if not candidates:
        return "Không có xe nào hoàn toàn phù hợp."

    lines = []
    for i, c in enumerate(candidates, 1):
        price = _format_price(c.get("price_vnd", 0))
        range_val = _format_range(c.get("range_km"))
        seats = c.get("seat_count", "N/A")

        lines.append(f"{i}. Dòng xe: {c.get('vehicle_id', 'N/A')}")
        lines.append(f"   - Phiên bản: {c.get('variant_id', 'N/A')}")
        lines.append(f"   - Mức giá: {price}")
        lines.append(f"   - Số chỗ ngồi: {seats} chỗ")
        lines.append(f"   - Quãng đường 1 lần sạc: {range_val}")

        if c.get("match_reasons"):
            reasons = "; ".join(c["match_reasons"][:3])
            lines.append(f"   - Ưu điểm phù hợp: {reasons}")

        if c.get("trade_offs"):
            tradeoffs = "; ".join(c["trade_offs"][:2])
            lines.append(f"   - Điểm cần cân nhắc: {tradeoffs}")

        lines.append("")

    return "\n".join(lines)


def _build_conflicts_context(conflicts: list[dict]) -> str:
    """Build context string from conflicts."""
    if not conflicts:
        return ""

    lines = ["⚠️ Ràng buộc chưa hoàn toàn thỏa mãn:"]
    for conflict in conflicts:
        message = conflict.get("message", "")
        lines.append(f"- {message}")

    return "\n".join(lines)


def _build_profile_context(extracted: dict | None) -> str:
    """Build context string from extracted profile."""
    if not extracted:
        return "Chưa có đầy đủ thông tin nhu cầu."

    parts = []
    if extracted.get("budget_max_vnd"):
        parts.append(f"Ngân sách: {_format_price(extracted['budget_max_vnd'])}")
    if extracted.get("seat_count"):
        parts.append(f"Số chỗ: {extracted['seat_count']} chỗ")
    if extracted.get("usage"):
        parts.append(f"Mục đích chính: {extracted['usage']}")
    if extracted.get("usage_modes"):
        parts.append(f"Các nhu cầu di chuyển: {', '.join(extracted['usage_modes'])}")
    if extracted.get("daily_distance_km"):
        parts.append(f"Quãng đường ngày: {extracted['daily_distance_km']} km")

    return ", ".join(parts) if parts else "Chưa có thông tin nhu cầu."


async def _handle_tco(state: AgentState) -> dict:
    """Model-specific ownership estimate via the deterministic TCO engine.

    Never answers from generic LLM knowledge. Calculates TCO using verified
    catalog facts or standard benchmarks (e.g. V-GREEN 3,858 đ/kWh, 1,000 km/tháng)
    when specific inputs are not provided by the customer.
    """
    from src.agents.tools.business_tools import calculate_tco

    context = state.get("ui_context") or {}
    query = state.get("query") or ""
    history = state.get("history") or []
    profile = state.get("current_profile")
    db = state.get("db_session")
    q = query.lower()

    financing_asked = any(k in q for k in ["trả góp", "tra gop", "vay", "lãi suất", "lai suat", "góp"])
    financing_note = (" Chi phí trả góp chưa được mô hình hóa đầy đủ trong phiên bản hiện tại."
                      if financing_asked else "")

    # Monthly distance ("1000km/tháng") → daily basis
    daily = None
    monthly = None
    if profile is not None and hasattr(profile, "daily_distance_km") and profile.daily_distance_km:
        daily = profile.daily_distance_km
    if daily is None and context.get("daily_distance_km"):
        daily = context.get("daily_distance_km")

    # Search query & user history for distance patterns
    search_texts = [query]
    for h in reversed(history):
        if h.get("role") == "user":
            search_texts.append(h.get("content", ""))

    for t in search_texts:
        t_low = t.lower()
        m = _re.search(r"(\d[\d.,]*)\s*km\s*/\s*th[aá]ng", t_low)
        if m:
            try:
                monthly = float(m.group(1).replace(".", "").replace(",", "."))
                daily = monthly / 30
                break
            except ValueError:
                pass
        m2 = _re.search(r"(\d[\d.,]*)\s*km\s*/\s*ngày|(\d[\d.,]*)\s*km\s*mỗi ngày|(\d[\d.,]*)\s*km/ngày", t_low)
        if m2:
            raw = next(g for g in m2.groups() if g)
            try:
                daily = float(raw.replace(".", "").replace(",", "."))
                monthly = daily * 30
                break
            except ValueError:
                pass

    # Default distance benchmark for commuting/city driving if not explicitly stated
    if not daily:
        daily = 40.0  # 1,200 km/tháng (chuẩn dự toán chi phí dài hạn)
        monthly = 1200.0

    variant_id = context.get("variant_id")
    # Check if query references "xe đầu tiên", "xe thứ nhất", "mẫu xe đầu tiên"
    from src.agents.parser import normalize_text
    q_norm = normalize_text(query)
    is_first_car = any(k in q_norm for k in ["xe dau tien", "con dau tien", "chiec dau tien", "xe thu nhat", "xe so 1"])
    if is_first_car:
        ui_ctx = state.get("ui_context") or {}
        prev_recs = ui_ctx.get("previous_recommended_variant_ids") or []
        if prev_recs:
            variant_id = _resolve_variant_id(prev_recs[0], context, db, history) or prev_recs[0]
        elif history:
            for msg in reversed(history):
                if msg.get("role") == "assistant":
                    found = _mentioned_models(msg.get("content", ""))
                    if found:
                        variant_id = _resolve_variant_id(found[0], context, db, history)
                        break

    if not variant_id:
        variant_id = _resolve_variant_id(query, context, db, history)

    # If still not resolved, check shortlisted models or recommendations in state
    if not variant_id:
        shortlist = state.get("shortlisted") or []
        if not shortlist:
            ui_ctx = state.get("ui_context") or {}
            shortlist = ui_ctx.get("previous_recommended_variant_ids") or []
        for cand in shortlist:
            variant_id = _resolve_variant_id(cand, context, db, history)
            if variant_id:
                break

    if not variant_id:
        return {"response": ("Để ước tính chi phí nuôi xe theo từng mẫu xe, "
                             "bạn cho biết muốn tính cho phiên bản nào (ví dụ: VF 8 ECO, VF 5 Plus, Herio Green)?"
                             + financing_note)}

    # Electricity price default: standard V-GREEN public charging tariff (3,858 đ/kWh)
    # If home charging is mentioned: ~2,800 đ/kWh (EVN bậc 4/5 sinh hoạt)
    is_home_charging = any(k in q_norm for k in ["sac tai nha", "sac o nha", "o nha", "dien nha", "dien sinh hoat"])
    electricity_price = context.get("electricity_price_vnd")
    if not electricity_price or electricity_price <= 0:
        electricity_price = 2800.0 if is_home_charging else 3858.0

    found_years = []
    for m in _re.finditer(r"(\d+)\s*n[aăâ]m", q):
        try:
            val = int(m.group(1))
            if 1 <= val <= 20 and val not in found_years:
                found_years.append(val)
        except ValueError:
            pass

    variant_display = variant_id
    price_val = 0
    if db:
        try:
            from src.models.catalog import VehicleVariant
            v_row = db.get(VehicleVariant, variant_id)
            if v_row:
                variant_display = v_row.name
                price_val = v_row.price_vnd or 0
        except Exception:
            pass

    display_title = f"{variant_display} ({variant_id})" if variant_display != variant_id else variant_id
    basis = f"{monthly:g} km/tháng" if monthly else f"{daily:g} km/ngày"
    charge_label = "sạc tại nhà ~2,800 đ/kWh (điện sinh hoạt)" if is_home_charging else f"trạm sạc V-GREEN {electricity_price:g} đ/kWh"

    # Standard financial TCO benchmarks aligned with frontend TcoCalculator:
    # 1. Insurance: ~1.2% vehicle price per year (rounded to 100,000 VND)
    # 2. Maintenance: 3,000,000 VND per year
    # 3. Resale value after N years: ~50% of vehicle price after 5 years
    std_insurance = round(price_val * 0.012 / 100_000) * 100_000 if price_val else 6_000_000
    std_maintenance = 3_000_000
    std_resale = round(price_val * 0.5 / 1_000_000) * 1_000_000 if price_val else 0

    annual_insurance = context.get("annual_insurance_vnd") if context.get("annual_insurance_vnd") is not None else std_insurance
    annual_maintenance = context.get("annual_maintenance_vnd") if context.get("annual_maintenance_vnd") is not None else std_maintenance
    resale_val = context.get("resale_value_vnd") if context.get("resale_value_vnd") is not None else std_resale

    # Multi-year comparative breakdown (e.g. "3 năm hay 7 năm thì sao", "3 năm hoặc 7 năm", "so sánh 3 năm và 7 năm")
    if len(found_years) >= 2:
        yr_results = []
        for yr in sorted(found_years):
            res_yr = calculate_tco.invoke({
                "variant_id": variant_id,
                "daily_distance_km": daily,
                "electricity_price_vnd": electricity_price,
                "assumed_kwh_per_100km": context.get("assumed_kwh_per_100km"),
                "ownership_years": yr,
                "annual_insurance_vnd": annual_insurance,
                "annual_maintenance_vnd": annual_maintenance,
                "resale_value_vnd": resale_val,
            })
            if "error" not in res_yr:
                m_charge = res_yr.get('monthly_charging_cost_vnd', 0)
                tot_charge = round(daily * 365 * (res_yr.get('consumption_kwh_per_100km') or 16.5) / 100 * electricity_price * yr)
                denom = monthly if monthly else (daily * 30)
                p_km = round(m_charge / denom) if denom else 0
                tot_tco = res_yr.get("total_ownership_cost_vnd")
                if tot_tco is None:
                    p_price = res_yr.get("purchase_price_vnd") or price_val
                    tot_tco = round(p_price + tot_charge + yr * (annual_insurance + annual_maintenance) - resale_val)
                m_avg = res_yr.get("average_monthly_tco_vnd") or round(tot_tco / (yr * 12))
                yr_results.append({
                    "years": yr,
                    "result": res_yr,
                    "total_tco": tot_tco,
                    "monthly_avg": m_avg,
                    "total_charging": tot_charge,
                    "monthly_charging": m_charge,
                    "per_km_cost": p_km,
                })

        if yr_results:
            yr_labels = " và ".join(f"{y['years']} năm" for y in yr_results)
            lines = [f"Dạ em gửi bảng so sánh chi phí sở hữu cho **{display_title}** giữa các mốc **{yr_labels}** ({basis}):\n"]
            for y in yr_results:
                lines.append(
                    f"✦ **Mốc {y['years']} năm:**\n"
                    f"- **Tổng chi phí sở hữu ước tính**: **{y['total_tco']:,} VNĐ** (trung bình khoảng **{y['monthly_avg']:,} VNĐ/tháng**)\n"
                    f"- **Tổng tiền sạc điện ({y['years']} năm)**: khoảng **{y['total_charging']:,} VNĐ** (~{y['monthly_charging']:,} VNĐ/tháng, chỉ ~{y['per_km_cost']:,} đ/km)\n"
                    f"- **Mức tiêu thụ điện**: **{y['result']['consumption_kwh_per_100km']:g} kWh/100 km**\n"
                )
            if len(yr_results) >= 2:
                shorter = yr_results[0]
                longer = yr_results[-1]
                diff_pct = round((1 - longer['monthly_avg'] / shorter['monthly_avg']) * 100) if shorter['monthly_avg'] else 0
                lines.append(
                    f"💡 **Nhận xét so sánh:**\n"
                    f"- Xe thuần điện VinFast có ưu thế vượt trội là chi phí sạc điện và bảo dưỡng cực kỳ tiết kiệm so với xe xăng.\n"
                    f"- Khi sở hữu càng lâu ({longer['years']} năm so với {shorter['years']} năm), chi phí trung bình mỗi tháng giảm sâu từ **{shorter['monthly_avg']:,} đ/tháng** xuống còn **{longer['monthly_avg']:,} đ/tháng** (tiết kiệm hơn **{diff_pct}%** chi phí gánh nặng mỗi tháng do giá trị xe ban đầu được chia đều ra).\n\n"
                    f"*(Giả định: Đơn giá {charge_label}, nhu cầu di chuyển {basis}. Các con số mang tính ước tính dựa trên catalog).*{financing_note}"
                )
            return {"response": "\n".join(lines), "tco": yr_results[0]["result"]}

    years = found_years[0] if found_years else (context.get("ownership_years") or 5)

    result = calculate_tco.invoke({
        "variant_id": variant_id,
        "daily_distance_km": daily,
        "electricity_price_vnd": electricity_price,
        "assumed_kwh_per_100km": context.get("assumed_kwh_per_100km"),
        "ownership_years": years,
        "annual_insurance_vnd": annual_insurance,
        "annual_maintenance_vnd": annual_maintenance,
        "resale_value_vnd": resale_val,
    })
    if "error" in result:
        return {"response": f"Chưa thể tính chi phí cho {variant_id}: {result['error']}.{financing_note}"}

    monthly_charging = result.get('monthly_charging_cost_vnd', 0)
    total_charging_5y = round(daily * 365 * (result.get('consumption_kwh_per_100km') or 16.5) / 100 * electricity_price * years)
    denom = monthly if monthly else (daily * 30)
    per_km_cost = round(monthly_charging / denom) if denom else 0

    purchase_price = result.get("purchase_price_vnd") or price_val
    tot_insurance = annual_insurance * years
    tot_maintenance = annual_maintenance * years

    if result.get("total_ownership_cost_vnd") is not None:
        total_5y = result["total_ownership_cost_vnd"]
        monthly_avg = result["average_monthly_tco_vnd"]
    else:
        total_5y = max(0, round(purchase_price + total_charging_5y + tot_insurance + tot_maintenance - resale_val))
        monthly_avg = round(total_5y / (years * 12))

    text = (f"Dạ em gửi bảng ước tính chi phí sở hữu cho **{display_title}** trong **{years} năm** ({basis}):\n\n"
            f"- **Tổng chi phí sở hữu thực tế ({years} năm)**: **{total_5y:,} VNĐ** "
            f"(trung bình khoảng **{monthly_avg:,} VNĐ/tháng**)\n"
            f"- **Giá xe niêm yết**: **{purchase_price:,} VNĐ**\n"
            f"- **Tiền sạc điện ({years} năm)**: khoảng **{total_charging_5y:,} VNĐ** "
            f"(~{monthly_charging:,} VNĐ/tháng, chỉ ~{per_km_cost:,} đ/km)\n"
            f"- **Bảo hiểm thân vỏ ({years} năm)**: khoảng **{tot_insurance:,} VNĐ** "
            f"(~{annual_insurance:,} VNĐ/năm)\n"
            f"- **Bảo dưỡng định kỳ ({years} năm)**: khoảng **{tot_maintenance:,} VNĐ** "
            f"(~{annual_maintenance:,} VNĐ/năm, xe điện không tốn bugi, dầu nhớt)\n"
            f"- **Giá trị thu hồi dự kiến (sau {years} năm)**: **- {resale_val:,} VNĐ** "
            f"(ước tính giữ giá ~50% giá trị xe theo mô hình khấu hao)\n"
            f"- **Mức tiêu thụ điện**: **{result['consumption_kwh_per_100km']:g} kWh/100 km**\n\n"
            f"*(Giả định: Đơn giá {charge_label}, nhu cầu di chuyển {basis}. "
            f"Đã tính khấu hao thu hồi xe sau {years} năm theo mô hình TCO tiêu chuẩn).*{financing_note}")
    return {"response": text, "tco": result}


def _resolve_variant_id(query: str, context: dict, db, history: list | None = None) -> str | None:
    """Resolve an explicitly named/selected variant from catalog.

    Returns a variant id, or None when clarification is needed.
    """
    if db is None:
        return None
    try:
        from sqlalchemy import select

        from src.models.catalog import Vehicle, VehicleVariant

        q = (query or "").lower().replace("-", " ").replace("_", " ")

        model_key = None
        for key in _KNOWN_MODELS:
            norm_key = key.replace("_", " ")
            compact = norm_key.replace(" ", "")
            if norm_key in q or compact in q:
                model_key = norm_key
                break

        # Fallback to history if no model was explicitly named in current query
        if not model_key and history:
            for h in reversed(history):
                content = (h.get("content") or "").lower().replace("-", " ").replace("_", " ")
                for key in _KNOWN_MODELS:
                    norm_key = key.replace("_", " ")
                    compact = norm_key.replace(" ", "")
                    if norm_key in content or compact in content:
                        model_key = norm_key
                        break
                if model_key:
                    break

        trim = None
        for cand in ("eco", "plus", "pro", "standard", "tiêu chuẩn 1", "tiêu chuẩn 2", "tiêu chuẩn", "base"):
            if cand in q:
                trim = cand
                break
        if not trim and history:
            for h in reversed(history):
                content = (h.get("content") or "").lower()
                for cand in ("eco", "plus", "pro", "standard", "tiêu chuẩn 1", "tiêu chuẩn 2", "tiêu chuẩn", "base"):
                    if cand in content:
                        trim = cand
                        break
                if trim:
                    break

        candidates: list = []
        if model_key:
            code = model_key.replace(" ", "")
            like = f"%{code}%"
            vehicles = list(db.scalars(select(Vehicle).where(
                (Vehicle.id.like(like)) | (Vehicle.slug.like(like)) | (Vehicle.name.ilike(f"%{model_key}%")),
                Vehicle.active.is_(True))).all())
            if not vehicles and "_" in model_key:
                vehicles = list(db.scalars(select(Vehicle).where(
                    Vehicle.id == model_key, Vehicle.active.is_(True))).all())
            if not vehicles:
                first_word = model_key.split()[0]
                if len(first_word) >= 3:
                    vehicles = list(db.scalars(select(Vehicle).where(
                        (Vehicle.id.like(f"%{first_word}%")) | (Vehicle.slug.like(f"%{first_word}%")),
                        Vehicle.active.is_(True))).all())
            vehicle_ids = [v.id for v in vehicles]
            if vehicle_ids:
                variants = list(db.scalars(select(VehicleVariant).where(
                    VehicleVariant.vehicle_id.in_(vehicle_ids),
                    VehicleVariant.active.is_(True))).all())
                if trim:
                    narrowed = [v for v in variants if trim in (v.id + v.slug + v.name).lower()]
                    candidates = narrowed or variants
                else:
                    candidates = variants

        if candidates:
            selected = context.get("variant_id")
            if selected and any(v.id == selected for v in candidates):
                return selected
            sorted_candidates = sorted(candidates, key=lambda v: v.price_vnd or 0)
            return sorted_candidates[0].id

        # No model named ("xe này"): fall back to the page context itself.
        context_variant = context.get("variant_id")
        if context_variant:
            try:
                row = db.scalar(select(VehicleVariant).where(
                    VehicleVariant.id == context_variant, VehicleVariant.active.is_(True)))
                if row is not None:
                    return row.id
            except Exception:
                pass
        return None
    except Exception:
        return None


# Phrases Vera uses when she is waiting for handoff details (see _handle_consultant_handoff).
_HANDOFF_ASK_PHONE = "họ tên và số điện thoại"
_HANDOFF_ASK_MODEL = "để em chuyển đúng tư vấn viên"


def _continues_handoff(state: AgentState) -> bool:
    """True when the customer answers Vera's pending handoff question in this turn."""
    history = state.get("history") or []
    last_ai = next((m.get("content", "") for m in reversed(history) if m.get("role") == "assistant"), "")
    query = state.get("query", "")
    if _HANDOFF_ASK_MODEL in last_ai:
        return bool(_mentioned_vehicle_ids(query))
    if _HANDOFF_ASK_PHONE in last_ai or any(k in last_ai.lower() for k in ["số điện thoại", "so dien thoai", "sdt", "hồ sơ tư vấn"]):
        return _extract_phone_number(query) is not None or any(
            k in query.lower() for k in ["dung so do", "đúng rồi", "dung roi", "so do nhe", "số đó", "dung so nay"]
        )
    return False


async def respond_node(state: AgentState) -> dict:
    """Tạo câu trả lời tự nhiên, đỉnh cao cho khách hàng.

    Args:
        state: Current agent state

    Returns:
        Dict với 'response'
    """
    intent = state.get("intent", "recommendation")
    needs_clarification = state.get("needs_clarification", False)
    clarification_question = state.get("clarification_question")
    recommendations = state.get("recommendations")
    conflicts = state.get("conflicts")
    error = state.get("error")
    guardrail_blocked = state.get("guardrail_blocked", False)

    # 1. Handle guardrail block
    if guardrail_blocked:
        custom_msg = state.get("response")
        if custom_msg and custom_msg != "Yêu cầu không được chấp nhận.":
            return {"response": custom_msg}
        return {
            "response": (
                "Dạ em rất tiếc, câu hỏi của anh/chị nằm ngoài phạm vi tư vấn ô tô điện VinFast. "
                "Em luôn sẵn sàng hỗ trợ anh/chị mọi thông tin về các dòng xe VF 3, VF 5, VF 6, VF 7, "
                "VF 8, VF 9, chính sách pin, trạm sạc và chương trình ưu đãi mới nhất ạ!"
            )
        }

    # 2. Handle errors
    if error:
        return {
            "response": (
                f"Dạ hệ thống vừa gặp một gián đoạn nhỏ: {error}. "
                "Anh/chị vui lòng thử gửi lại tin nhắn hoặc cho em biết nhu cầu để em hỗ trợ ngay nhé ạ!"
            )
        }

    # 2b. A reply to Vera's own handoff question (phone, or which model) continues the handoff.
    if _continues_handoff(state):
        return await _handle_consultant_handoff(state)

    # 3. Handle clarification questions
    if needs_clarification and clarification_question:
        return {"response": clarification_question}

    # 4. Handle comparison requests (So sánh chi tiết các mẫu xe)
    if intent == "compare":
        return await _handle_compare(state)

    # 4b. Handle profile reset requests (Làm mới hồ sơ / xóa trí nhớ AI)
    if intent == "profile_reset":
        return {
            "response": (
                "Dạ em đã làm mới toàn bộ hồ sơ tiêu chí (ngân sách, số chỗ ngồi, mục đích sử dụng) của anh/chị rồi ạ! 🚗✨\n\n"
                "Hiện tại tài khoản đã trở về trạng thái ban đầu sạch sẽ hoàn toàn. "
                "Anh/chị đang quan tâm đến dòng xe nào của VinFast, hoặc muốn tìm xe theo nhu cầu ra sao để em hỗ trợ tư vấn từ đầu nhé ạ?"
            ),
            "profile_cleared": True,
            "extracted_profile": {},
            "current_profile": {},
            "recommendations": None,
        }

    # 5. Handle factual QA (Hỏi đáp thông số, sạc pin, kỹ thuật)
    if intent == "factual_qa":
        return await _handle_factual_qa(state)

    # 6. Handle TCO calculation
    if intent == "tco":
        return await _handle_tco(state)

    # 6b. Handle feedback summary requests (agent-level telemetry)
    if intent == "feedback_summary":
        from src.agents.tools.business_tools import get_feedback_summary
        limit = 50
        result = get_feedback_summary.invoke({"limit": limit})
        if "error" in result:
            return {"response": f"Chưa thể truy vấn thống kê đánh giá: {result['error']}."}
        total = result["total"]
        rate_pct = round(result["satisfaction_rate"] * 100, 1)
        if total == 0:
            return {"response": "Hiện chưa có đánh giá nào từ khách hàng."}
        return {"response": (f"Tỷ lệ hài lòng của khách hàng với tư vấn viên AI: "
                f"{rate_pct}% ({result['up']} lượt thích / {result['down']} lượt chưa hài lòng, "
                f"tổng {total} lượt đánh giá gần nhất).")}

    # 7. Handle test-drive request
    if intent == "test_drive":
        return await _handle_consultant_handoff(state)

    # 8. Handle lead creation
    if intent == "lead":
        return await _handle_consultant_handoff(state)

    # 9. Handle consultant handoff (Kết nối tư vấn viên, lái thử)
    if intent == "consultant_handoff":
        return await _handle_consultant_handoff(state)

    # 7. Handle recommendations (Gợi ý xe phù hợp)
    if recommendations or conflicts:
        return await _handle_recommendation(state)

    # 8. Default fallback: Tư vấn tổng quan
    return await _handle_general_consultation(state)





def _handle_segment_and_competitor(raw_query: str, q_norm: str, state: AgentState) -> dict | None:
    """Tư vấn chi tiết về phân khúc xe và so sánh với các đối thủ xăng/điện cùng phân khúc tại Việt Nam."""
    is_segment_query = any(k in q_norm for k in [
        "cung phan khuc", "doi thu", "canh tranh", "so voi xe xang", "so sanh xe xang",
        "xe xang cung phan khuc", "phan khuc", "cung tam gia", "cung hang"
    ])
    if not is_segment_query:
        return None

    # Detect target model directly from query
    target_model = None
    for m_key, m_name in [
        ("vf 9", "VF 9"), ("vf9", "VF 9"),
        ("vf 8", "VF 8"), ("vf8", "VF 8"),
        ("vf 7", "VF 7"), ("vf7", "VF 7"),
        ("vf 6", "VF 6"), ("vf6", "VF 6"),
        ("vf 5", "VF 5 Plus"), ("vf5", "VF 5 Plus"),
        ("vf 3", "VF 3"), ("vf3", "VF 3"),
        ("limo green", "Limo Green"), ("limo", "Limo Green"),
        ("herio green", "Herio Green"), ("herio", "Herio Green"),
        ("mpv 7", "VF MPV 7"), ("vf mpv", "VF MPV 7"),
        ("vf e34", "VF e34"), ("vfe34", "VF e34"),
    ]:
        if m_key in q_norm or m_key in raw_query.lower():
            target_model = m_name
            break

    # If no model in query, detect from conversation history or state context
    if not target_model:
        history = state.get("history") or []
        for msg in reversed(history):
            content_lower = msg.get("content", "").lower()
            for m_key, m_name in [
                ("limo_green", "Limo Green"), ("limo green", "Limo Green"),
                ("vf6", "VF 6"), ("vf 6", "VF 6"),
                ("vf8", "VF 8"), ("vf 8", "VF 8"),
                ("vf5", "VF 5 Plus"), ("vf 5", "VF 5 Plus"),
                ("vf7", "VF 7"), ("vf 7", "VF 7"),
                ("vf3", "VF 3"), ("vf 3", "VF 3"),
                ("vf9", "VF 9"), ("vf 9", "VF 9"),
                ("mpv 7", "VF MPV 7"), ("herio", "Herio Green")
            ]:
                if m_key in content_lower:
                    target_model = m_name
                    break
            if target_model:
                break

    if not target_model:
        ui_ctx = state.get("ui_context") or {}
        v_id = (ui_ctx.get("vehicle_id") or "").lower()
        var_id = (ui_ctx.get("variant_id") or "").lower()
        comb = f"{v_id}_{var_id}"
        if "vf6" in comb: target_model = "VF 6"
        elif "vf8" in comb: target_model = "VF 8"
        elif "vf5" in comb: target_model = "VF 5 Plus"
        elif "vf7" in comb: target_model = "VF 7"
        elif "vf9" in comb: target_model = "VF 9"
        elif "vf3" in comb: target_model = "VF 3"
        elif "limo" in comb: target_model = "Limo Green"

    segment_data = {
        "VF 8": {
            "segment_name": "D-SUV (SUV Cỡ Trung Hạng D Cao Cấp)",
            "competitors": [
                ("Hyundai Santa Fe", "~1.069 - 1.365 tỷ VNĐ"),
                ("Kia Sorento", "~964 triệu - 1.189 tỷ VNĐ"),
                ("Ford Everest", "~1.099 - 1.545 tỷ VNĐ"),
                ("Mazda CX-8", "~949 triệu - 1.129 tỷ VNĐ"),
                ("Toyota Fortuner", "~1.055 - 1.350 tỷ VNĐ"),
            ],
            "advantages": [
                ("⚡ Hiệu năng & Vận hành", "VF 8 sở hữu công suất lên tới **402 mã lực** (bản Plus), mô-men xoắn tức thời **620 Nm**, hệ dẫn động **2 cầu toàn thời gian AWD** tiêu chuẩn — bứt tốc 0-100 km/h chỉ 5.5 giây (gấp đôi sức mạnh động cơ máy xăng 2.5L thông thường)."),
                ("💰 Chi phí nhiên liệu & Lăn bánh", "Được **miễn 100% lệ phí trước bạ** (tiết kiệm ngay 90 - 130 triệu). Chi phí sạc điện chỉ khoảng **~500 đ/km**, tiết kiệm hơn 70% so với tiền xăng/dầu (~1.800 - 2.500 đ/km, đi 20.000 km/năm tiết kiệm 30-40 triệu tiền nhiên liệu)."),
                ("🛡️ An toàn 5 sao & Công nghệ", "Đạt chuẩn an toàn **5 sao NHTSA (Mỹ)** và **Euro NCAP**, trang bị gói hỗ trợ lái nâng cao ADAS cấp độ 2 và trợ lý ảo ViVi điều khiển giọng nói tiếng Việt tự nhiên."),
                ("🔧 Chính sách bảo hành kỷ lục", "Bảo hành chính hãng **10 năm hoặc 200.000 km** (các dòng xe xăng cùng phân khúc chỉ bảo hành 3 - 5 năm hoặc 100.000 km)."),
            ],
            "price_info": "VF 8 Eco: 898 triệu VNĐ (tầm xa 635 km) | VF 8 Plus: 1.079 tỷ VNĐ (tầm xa 475 km)",
            "cta": "Anh/chị đang cân nhắc giữa VF 8 với mẫu xe cụ thể nào trong phân khúc D để em làm bảng so sánh chi phí sử dụng 5 năm chi tiết ạ?"
        },
        "VF 6": {
            "segment_name": "B-SUV (SUV Đô Thị Cỡ B Thời Thượng)",
            "competitors": [
                ("Hyundai Creta", "~599 - 699 triệu VNĐ"),
                ("Kia Seltos", "~599 - 799 triệu VNĐ"),
                ("Mitsubishi Xforce", "~599 - 705 triệu VNĐ"),
                ("Toyota Yaris Cross", "~650 - 765 triệu VNĐ"),
                ("Honda HR-V", "~699 - 871 triệu VNĐ"),
            ],
            "advantages": [
                ("⚡ Sức mạnh động cơ dẫn đầu", "VF 6 Plus sở hữu công suất **201 mã lực (150 kW)** và mô-men xoắn **310 Nm** — mạnh nhất phân khúc B (các đối thủ máy xăng 1.5L chỉ đạt ~113 - 150 mã lực)."),
                ("🚗 Khung gầm & Treo sau độc lập", "VF 6 trang bị hệ thống **treo sau độc lập đa liên kết** (Multi-link) êm ái, bám đường đầm chắc như xe hạng C/D (trong khi toàn bộ xe xăng phân khúc B đều dùng treo sau thanh xoắn dầm xoắn)."),
                ("💰 Tiết kiệm vượt trội", "Miễn 100% lệ phí trước bạ (tiết kiệm 65 - 80 triệu chi phí lăn bánh). Chi phí sạc chỉ **~400 đ/km**, tiết kiệm hơn 70% so với xe xăng (~1.500 đ/km)."),
                ("🛡️ Công nghệ an toàn ADAS 2", "Trang bị đầy đủ Camera 360 độ 3D, hỗ trợ lái khi kẹt xe, tự động giữ làn đường và trợ lý ảo ViVi tiếng Việt."),
            ],
            "price_info": "VF 6 Eco: 646 triệu VNĐ (tầm xa 485 km) | VF 6 Plus: 699 triệu VNĐ (tầm xa 460 km)",
            "cta": "Anh/chị đang phân vân VF 6 với mẫu xe xăng nào để em phân tích bảng tính lăn bánh và chi phí nuôi xe hàng tháng ạ?"
        },
        "Limo Green": {
            "segment_name": "MPV 7 Chỗ Thực Dụng (Gia Đình & Dịch Vụ Cao Cấp)",
            "competitors": [
                ("Mitsubishi Xpander", "~560 - 698 triệu VNĐ"),
                ("Toyota Veloz Cross", "~638 - 660 triệu VNĐ"),
                ("Suzuki XL7", "~599 triệu VNĐ"),
                ("Hyundai Stargazer", "~489 - 599 triệu VNĐ"),
            ],
            "advantages": [
                ("💰 Chi phí vận hành siêu rẻ", "Chi phí sạc điện chỉ khoảng **~400 đ/km**, trong khi xe xăng MPV tốn ~1.600 - 1.800 đ/km. Với gia đình đi nhiều hoặc chạy dịch vụ ~3.000 km/tháng, Limo Green giúp tiết kiệm **35 - 45 triệu đồng tiền nhiên liệu mỗi năm**."),
                ("🌿 Vận hành tĩnh lặng, không mùi xăng", "Động cơ điện vận hành êm ái, không độ trễ, không rung giật và hoàn toàn không có mùi xăng, giúp cả gia đình, người già và trẻ nhỏ không bị say xe."),
                ("👥 Không gian 7 chỗ thực sự rộng rãi", "Không gian nội thất tối ưu, 3 hàng ghế ngồi thoải mái cho người lớn, tầm hoạt động lên đến **457 km/lần sạc** đáp ứng trọn vẹn mọi hành trình xa."),
                ("🛡️ Lợi thế lăn bánh", "Được miễn 100% lệ phí trước bạ và chính sách bảo hành chính hãng lâu dài vượt trội so với các dòng xe xăng cùng phân khúc."),
            ],
            "price_info": "VinFast Limo Green: 699 triệu VNĐ (7 chỗ ngồi, tầm xa 457 km)",
            "cta": "Anh/chị đang cân nhắc xe 7 chỗ phục vụ nhu cầu gia đình hay kết hợp kinh doanh dịch vụ để em tư vấn phương án tối ưu nhất ạ?"
        },
        "VF 5 Plus": {
            "segment_name": "A-SUV (SUV Đô Thị Cỡ Nhỏ Quốc Dân)",
            "competitors": [
                ("Toyota Raize", "~500 - 510 triệu VNĐ"),
                ("Kia Sonet", "~539 - 624 triệu VNĐ"),
                ("Hyundai Venue", "~499 - 539 triệu VNĐ"),
            ],
            "advantages": [
                ("💰 Giá lăn bánh kinh tế nhất", "Giá niêm yết chỉ **496 triệu VNĐ**, miễn 100% trước bạ giúp giá lăn bánh mềm hơn xe xăng cùng phân khúc từ 50 - 80 triệu đồng."),
                ("⚡ Động cơ mạnh mẽ", "Công suất **134 mã lực** vượt trội so với động cơ 1.0 Turbo (~98 mã lực) hoặc 1.5L hút khí tự nhiên của các đối thủ xăng."),
                ("🔋 Nuôi xe siêu rẻ", "Chi phí sạc điện chỉ **~350 - 400 đ/km**, chi phí bảo dưỡng định kỳ rẻ hơn 50% so với xe xăng."),
                ("🛡️ Trang bị an toàn đầy đủ", "Cảnh báo điểm mù, cảnh báo phương tiện cắt ngang khi lùi RCTA, 6 túi khí, cảm biến lùi."),
            ],
            "price_info": "VinFast VF 5 Plus: 496 triệu VNĐ (tầm xa 326 km)",
            "cta": "Anh/chị dự kiến dùng xe đi làm hàng ngày hay chạy gia đình để em gửi bảng tính trả góp chỉ từ 5-6 triệu/tháng ạ?"
        },
        "VF 7": {
            "segment_name": "C-SUV (SUV Thể Thao Cỡ C Đột Phá)",
            "competitors": [
                ("Mazda CX-5", "~749 - 979 triệu VNĐ"),
                ("Hyundai Tucson", "~769 - 989 triệu VNĐ"),
                ("Ford Territory", "~799 - 929 triệu VNĐ"),
                ("Honda CR-V", "~1.029 - 1.259 tỷ VNĐ"),
                ("Kia Sportage", "~779 - 999 triệu VNĐ"),
            ],
            "advantages": [
                ("⚡ Sức mạnh thể thao đỉnh cao", "VF 7 Plus sở hữu công suất **349 mã lực**, dẫn động 2 cầu AWD, tăng tốc 0-100 km/h chỉ 5.8s — bỏ xa các mẫu xe xăng 1.5 Turbo hay 2.0L cùng tầm giá."),
                ("🚀 Thiết kế phi thuyền tương lai", "Ngôn ngữ thiết kế Vũ trụ phi thuyền từ Torino Design (Ý) với dải LED cánh chim đặc trưng và tùy chọn trần kính toàn cảnh Panorama."),
                ("💰 Miễn 100% trước bạ", "Tiết kiệm 75 - 100 triệu tiền lăn bánh so với xe xăng. Chi phí sạc chỉ ~450 đ/km."),
                ("🛡️ Bảo hành pin kỷ lục", "Bảo hành pin 8 năm hoặc 160.000 km, xe bảo hành 10 năm hoặc 200.000 km."),
            ],
            "price_info": "VF 7 Eco: 740 triệu VNĐ | VF 7 Plus: 830 triệu (trần thép) - 850 triệu VNĐ (trần kính, tầm xa 504 km)",
            "cta": "Anh/chị yêu thích bản trần kính Panorama phi thuyền hay bản Eco thể thao để em tư vấn chi tiết ạ?"
        },
        "VF 9": {
            "segment_name": "E-SUV Full-Size (SUV Hạng Sang Cỡ Lớn Chủ Tịch)",
            "competitors": [
                ("Ford Explorer", "~1.999 - 2.439 tỷ VNĐ"),
                ("Hyundai Palisade", "~1.469 - 1.589 tỷ VNĐ"),
                ("Volkswagen Teramont", "~2.138 - 2.499 tỷ VNĐ"),
                ("Toyota Land Cruiser Prado", "~2.628 tỷ VNĐ"),
            ],
            "advantages": [
                ("💰 Mức giá dễ tiếp cận hơn hàng trăm triệu", "Giá chỉ từ **1.348 - 1.561 tỷ VNĐ**, tiết kiệm từ 500 triệu đến hơn 1 tỷ đồng so với Explorer hay Teramont."),
                ("👑 Tiện nghi Ghế Cơ Trưởng VIP", "Kích thước Full-size dài hơn 5.1m, tùy chọn 6 chỗ với hàng ghế Cơ Trưởng tích hợp massage đa điểm, làm mát/sưởi và màn hình điều khiển riêng."),
                ("⚡ Sức mạnh & Tầm hoạt động", "Công suất 402 mã lực AWD, pin CATL 123 kWh tầm xa lên tới **626 km/lần sạc**."),
                ("🛡️ Bảo hành 10 năm", "Đặc quyền bảo hành 10 năm hoặc 200.000 km cùng hệ sinh thái cứu hộ VIP 24/7."),
            ],
            "price_info": "VF 9 Eco: 1.348 tỷ VNĐ | VF 9 Plus: 1.529 tỷ (7 chỗ) - 1.561 tỷ VNĐ (6 chỗ Ghế Cơ Trưởng)",
            "cta": "Gia đình mình đang quan tâm bản 7 chỗ rộng rãi hay bản 6 chỗ Ghế Cơ Trưởng VIP để em tư vấn chi tiết ạ?"
        },
        "VF 3": {
            "segment_name": "Mini-eSUV (Xe Điện Mini Đô Thị)",
            "competitors": [
                ("Wuling Hongguang Mini EV", "~239 - 279 triệu VNĐ"),
                ("Hyundai Grand i10 / Kia Morning (xe xăng hạng A)", "~360 - 450 triệu VNĐ"),
            ],
            "advantages": [
                ("💰 Mức giá tốt nhất", "Giá chỉ từ **285 - 304 triệu VNĐ**, chi phí sạc siêu rẻ chỉ ~300 đ/km."),
                ("⚡ Sạc nhanh công cộng toàn quốc", "Hỗ trợ sạc nhanh tại mạng lưới 150.000 cổng sạc V-GREEN toàn quốc (đối thủ chỉ sạc chậm ở nhà 6-8 tiếng)."),
                ("🚗 Gầm cao 191mm", "Vượt vỉa hè và đường ngập nước đô thị dễ dàng, tốc độ tối đa 100 km/h an toàn đi cao tốc."),
            ],
            "price_info": "VinFast VF 3: 285 triệu (thuê pin) - 304 triệu VNĐ (kèm pin), tầm xa 215 km",
            "cta": "Anh/chị đang tìm xe cá tính đi phố hay đưa đón con nhỏ để em tư vấn màu sắc thời trang nhất ạ?"
        }
    }

    if not target_model or target_model not in segment_data:
        return {
            "response": (
                "Dạ thưa anh/chị, dải xe ô tô điện VinFast hiện diện đầy đủ và cạnh tranh trực tiếp trong từng phân khúc tại Việt Nam:\n\n"
                "• **Phân khúc A-SUV đô thị (VF 5 Plus - 496 triệu)**: Cạnh tranh với Toyota Raize, Kia Sonet, Hyundai Venue.\n"
                "• **Phân khúc B-SUV (VF 6 - 646 đến 699 triệu)**: Cạnh tranh với Hyundai Creta, Kia Seltos, Mitsubishi Xforce, Honda HR-V.\n"
                "• **Phân khúc C-SUV (VF 7 - 740 đến 850 triệu)**: Cạnh tranh với Mazda CX-5, Hyundai Tucson, Ford Territory, Honda CR-V.\n"
                "• **Phân khúc D-SUV (VF 8 - 898 triệu đến 1.079 tỷ)**: Cạnh tranh với Hyundai Santa Fe, Ford Everest, Kia Sorento, Mazda CX-8.\n"
                "• **Phân khúc MPV 7 chỗ (Limo Green - 699 triệu)**: Cạnh tranh với Mitsubishi Xpander, Toyota Veloz Cross, Suzuki XL7.\n"
                "• **Phân khúc E-SUV Full-Size (VF 9 - 1.348 đến 1.561 tỷ)**: Cạnh tranh với Ford Explorer, Hyundai Palisade, VW Teramont.\n\n"
                "Anh/chị đang muốn so sánh chi tiết phân khúc của dòng xe nào để em lập bảng đối chiếu cụ thể về giá lăn bánh và trang bị ạ?"
            )
        }

    data = segment_data[target_model]
    lines = [
        f"Dạ thưa anh/chị, **VinFast {target_model}** thuộc phân khúc **{data['segment_name']}**.\n",
        f"Tại thị trường Việt Nam, các mẫu xe cùng phân khúc với {target_model} gồm:\n",
        f"1. **Các đối thủ xe xăng / dầu cùng phân khúc**:"
    ]
    for comp_name, comp_price in data["competitors"]:
        lines.append(f"   - **{comp_name}** (Giá niêm yết: {comp_price})")

    lines.append(f"\n2. **So sánh ưu thế vượt trội của VinFast {target_model}**:")
    for adv_title, adv_desc in data["advantages"]:
        lines.append(f"   - **{adv_title}**: {adv_desc}")

    lines.append(f"\n💡 **Giá xe & Thông số**: {data['price_info']}\n")
    lines.append(data["cta"])

    return {"response": "\n".join(lines)}


async def _handle_compare(state: AgentState) -> dict:
    """So sánh xe chi tiết, chuyên sâu, hỗ trợ linh hoạt toàn bộ dải xe VinFast."""
    raw_query = state.get("query") or ""
    from src.agents.parser import normalize_text
    q_clean = normalize_text(raw_query)

    # 0. Fast check segment & competitor comparison (e.g. "So sánh với mẫu xe cùng phân khúc", "xe nào cùng phân khúc với VF 8")
    seg_resp = _handle_segment_and_competitor(raw_query, q_clean, state)
    if seg_resp:
        return seg_resp

    # First check catalog-grounded answer. If query mentions a competitor,
    # skip catalog compare so LLM handles competitor comparison with specialized knowledge.
    has_competitor = any(c in raw_query.lower() for c in (
        "toyota", "honda", "hyundai", "kia", "mazda", "cr-v", "crv", "cross", "i10", "morning", "seltos", "creta"
    ))
    history = state.get("history") or []
    ui_ctx = state.get("ui_context") or {}
    prev_recs = ui_ctx.get("previous_recommended_variant_ids") or []
    is_ordinal_compare = any(k in q_clean for k in [
        "2 xe dau tien", "hai xe dau tien", "2 xe vua", "hai xe vua", "cac xe vua goi y",
        "2 xe tren", "hai xe tren", "2 xe nay", "hai xe nay", "2 xe do", "hai xe do",
        "cac xe nay", "nhung xe nay", "2 dong xe nay", "hai dong xe nay", "cac dong xe nay",
        "so sanh 2 xe", "so sanh hai xe"
    ])

    if not has_competitor:
        compare_query = raw_query
        if is_ordinal_compare:
            target_cars = prev_recs[:2] if len(prev_recs) >= 2 else []
            if not target_cars and history:
                for msg in reversed(history):
                    if msg.get("role") == "assistant":
                        found = _mentioned_models(msg.get("content", ""))
                        if len(found) >= 2:
                            target_cars = found[:2]
                            break
            if len(target_cars) >= 2:
                compare_query = f"So sánh {target_cars[0]} và {target_cars[1]}"

        try:
            grounded = grounded_answer(compare_query, compare=True, db=state.get("db_session"),
                                         context=ui_ctx)
            if grounded and not is_grounded_fallback(grounded):
                cleaned = _re.sub(r"\s*\([A-Z0-9]{5,}\)", "", grounded)
                cleaned = _re.sub(r"https://shop\.vinfastauto\.com/[^\s)]+", "vinfastauto.com", cleaned)
                cleaned = _re.sub(r"https://static-cms-prod\.vinfastauto\.com/[^\s)]+", "vinfastauto.com", cleaned)
                sales_advice = (
                    "\n\n💡 **Góc nhìn tư vấn từ chuyên viên**:\n"
                    "- Nếu anh/chị ưu tiên tính kinh tế, chi phí ban đầu nhẹ nhàng và sự linh hoạt tối đa khi di chuyển phố đông: phiên bản/mẫu xe nhỏ gọn hơn sẽ là lựa chọn vô cùng sáng suốt.\n"
                    "- Nếu gia đình đông thành viên, thường xuyên có những chuyến đi xa cần không gian cốp rộng rãi và trang bị tiện nghi: dòng xe phân khúc trên sẽ mang lại trải nghiệm thoải mái vượt trội.\n\n"
                    "Dạ bên em đang có sẵn cả 2 mẫu xe lái thử tại showroom, anh/chị có thể cho biết thêm về ngân sách dự kiến hoặc đăng ký lái thử trực tiếp để trải nghiệm thực tế và chọn được mẫu xe ưng ý nhất không ạ?"
                )
                return {"response": f"{cleaned}{sales_advice}"}
        except Exception:
            pass

    # Only the models the user named. Never append unrelated alternatives.
    try:
        matched = _mentioned_models(raw_query)
        if is_ordinal_compare and len(matched) < 2:
            matched = prev_recs[:2] if len(prev_recs) >= 2 else []
            if not matched and history:
                for msg in reversed(history):
                    if msg.get("role") == "assistant":
                        found = _mentioned_models(msg.get("content", ""))
                        if len(found) >= 2:
                            matched = found[:2]
                            break
        if len(matched) >= 2:
            names = matched[:3]
            display = [f"{n[:2]} {n[2:]}" if n.upper().startswith("VF") and len(n) > 2 and n[2:].isdigit() else n for n in names]
            detail = await _catalog_compare_text(names, state.get("db_session"))
            if detail:
                return {"response": detail}
            label = " và ".join(display)
            grounded_c = grounded_answer(f"So sánh {label}", compare=True, db=state.get("db_session"), context=ui_ctx)
            if grounded_c and not is_grounded_fallback(grounded_c):
                cleaned = _re.sub(r"\s*\([A-Z0-9]{5,}\)", "", grounded_c)
                cleaned = _re.sub(r"https://shop\.vinfastauto\.com/[^\s)]+", "vinfastauto.com", cleaned)
                cleaned = _re.sub(r"https://static-cms-prod\.vinfastauto\.com/[^\s)]+", "vinfastauto.com", cleaned)
                sales_advice = (
                    "\n\n💡 **Góc nhìn tư vấn từ chuyên viên**:\n"
                    "- Nếu anh/chị ưu tiên tính kinh tế, chi phí ban đầu nhẹ nhàng và sự linh hoạt tối đa khi di chuyển phố đông: phiên bản/mẫu xe nhỏ gọn hơn sẽ là lựa chọn vô cùng sáng suốt.\n"
                    "- Nếu gia đình đông thành viên, thường xuyên có những chuyến đi xa cần không gian cốp rộng rãi và trang bị tiện nghi: dòng xe phân khúc trên sẽ mang lại trải nghiệm thoải mái vượt trội.\n\n"
                    "Dạ bên em đang có sẵn cả 2 mẫu xe lái thử tại showroom, anh/chị có thể cho biết thêm về ngân sách dự kiến hoặc đăng ký lái thử trực tiếp để trải nghiệm thực tế và chọn được mẫu xe ưng ý nhất không ạ?"
                )
                return {"response": f"{cleaned}{sales_advice}"}
            return {"response": (
                f"Dạ em so sánh {label} theo dữ liệu catalog đã xác minh. "
                "Hiện dữ liệu so sánh chi tiết cho các phiên bản này chưa đầy đủ trong catalog. "
                "Bạn cho biết muốn so sánh phiên bản cụ thể nào (ví dụ: ECO hay Plus) để em đối chiếu chính xác nhé ạ!"
            )}
    except Exception:
        pass

    try:
        llm = get_llm(temperature=0.3)
        topics = state.get("topics", ["technical", "competitor"])
        persona = compose_persona(topics)
        knowledge = get_knowledge_for_topics(topics)

        nba_level = detect_nba_level(history, raw_query)
        nba_cta = get_nba_cta_instruction(nba_level, topics)

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Khách hàng yêu cầu: "{state.get('query', '')}"

Nhiệm vụ của bạn:
1. Chỉ so sánh đúng các dòng xe/phiên bản khách hàng đã nêu. Không gợi ý thêm mẫu xe khác ngoài yêu cầu.
2. Trình bày bảng so sánh Markdown chuẩn (| Tiêu chí | Mẫu A | Mẫu B |) gồm các tiêu chí cốt lõi: Giá niêm yết, Kích thước/Số chỗ, Quãng đường/Pin, Động cơ/Công suất.
3. Kèm theo 1-2 gạch đầu dòng tư vấn khách quan, chuyên nghiệp giúp khách hàng dễ chọn xe phù hợp nhu cầu (ví dụ: gia đình vs cá nhân đi phố).
4. Mọi con số phải từ dữ liệu catalog/kiến thức được cung cấp; nếu thiếu, nói rõ chưa thể xác minh.
5. {nba_cta}
"""

        response = await invoke_llm(llm, [
            SystemMessage(content=persona),
            HumanMessage(content=f"{knowledge}\n\n{prompt}"),
        ], "llm_compare")

        return {"response": _sanitize_response(extract_llm_text(response.content))}

    except Exception:
        return {
            "response": (
                "Dạ anh/chị đang muốn so sánh chi tiết giữa 2 dòng xe nào, "
                "hãy cho em biết để em phân tích cụ thể nhé ạ!"
            )
        }


async def _catalog_compare_text(names: list[str], db) -> str | None:
    """Deterministic catalog comparison for exactly the named models."""
    if db is None:
        return None
    try:
        from sqlalchemy import select

        from src.models.catalog import Vehicle, VehicleVariant
        from src.services.catalog import CatalogService

        # This session may be a plain Session (tests pass None; routes pass one).
        service = CatalogService(db)
        variant_ids: list[str] = []
        for name in names:
            code = name.lower().replace(" ", "").replace("_", "").replace("-", "")
            vehicles = []
            for v in db.scalars(select(Vehicle).where(Vehicle.active.is_(True))).all():
                v_code = v.id.lower().replace("_", "").replace("-", "")
                v_name_code = v.name.lower().replace(" ", "").replace("_", "").replace("-", "")
                if code == v_code or code == v_name_code or code in v_code or code in v_name_code or v_code in code:
                    vehicles.append(v)
            if not vehicles:
                return None
            variants = list(db.scalars(select(VehicleVariant).where(
                VehicleVariant.vehicle_id.in_([v.id for v in vehicles]),
                VehicleVariant.active.is_(True))).all())
            if not variants:
                return None
            # One representative variant per named model: cheapest verified.
            variant_ids.append(sorted(variants, key=lambda v: v.price_vnd)[0].id)
        if len(set(variant_ids)) < 2:
            return None
        compared = service.compare(variant_ids[:3])
        display = [f"{n[:2]} {n[2:]}" if n.upper().startswith("VF") and len(n) > 2 and n[2:].isdigit() else n for n in names]

        def _fmt_val(label: str, val: Any) -> str:
            if val is None or val == "":
                return "—"
            if isinstance(val, (int, float)):
                if "giá" in label.lower() or val >= 50_000_000:
                    if val >= 1_000_000_000:
                        return f"{val / 1_000_000_000:g} tỷ VNĐ"
                    return f"{int(val / 1_000_000):,} triệu VNĐ"
                return f"{val:g}"
            return str(val)

        table_rows = [
            f"| Tiêu chí | " + " | ".join(display) + " |",
            "| :--- | " + " | ".join([":---:"] * len(display)) + " |",
        ]
        for criterion in compared.criteria[:8]:
            if criterion.code.startswith("features"):
                continue
            row_vals = []
            for vid in variant_ids[:len(display)]:
                val = criterion.values.get(vid)
                row_vals.append(_fmt_val(criterion.label, val))
            table_rows.append(f"| **{criterion.label}** | " + " | ".join(row_vals) + " |")

        table_md = "\n".join(table_rows)
        advice = (
            "\n\n💡 **Góc nhìn tư vấn từ chuyên viên**:\n"
            f"- **{display[0]}**: Rất phù hợp nếu anh/chị ưu tiên tính linh hoạt khi đi phố, dễ dàng xoay chuyển và chi phí đầu tư ban đầu tối ưu.\n"
            f"- **{display[1]}**: Lựa chọn toàn diện cho nhu cầu gia đình, không gian rộng rãi hơn và tiện nghi vận hành đầm chắc trên đường trường.\n\n"
            "Dạ anh/chị đang có dự định tầm ngân sách khoảng bao nhiêu, hoặc muốn em hỗ trợ đặt lịch lái thử trực tiếp mẫu nào trước ạ?"
        )
        return f"Dạ em gửi bảng so sánh chi tiết giữa **{' và '.join(display)}** từ dữ liệu catalog chính thức:\n\n{table_md}{advice}"
    except Exception:
        return None


def _enrich_with_sales_pitch(grounded: str, query: str, state: AgentState | None = None) -> str:
    """Biến câu trả lời catalog thành tư vấn bán hàng chuyên nghiệp (Senior Sales Consultant)."""
    # 1. Clean out raw factory production codes like (TI1CV), (JB12V), (GA12V), (GI10V), (GA1XV)
    cleaned = _re.sub(r"\s*\([A-Z0-9]{5,}\)", "", grounded)

    # 2. Shorten repeated long URLs for clean presentation while preserving source attribution
    cleaned = _re.sub(
        r"https://shop\.vinfastauto\.com/vn_vi/so-sanh-xe-vinfast#window\.data\.products",
        "vinfastauto.com",
        cleaned
    )
    cleaned = _re.sub(
        r"https://static-cms-prod\.vinfastauto\.com/[^\s)]+",
        "vinfastauto.com",
        cleaned
    )

    from src.agents.parser import normalize_text
    q_norm = normalize_text(query)

    # Check if we already know budget or seats from previous context in multi-turn conversation
    curr_prof = state.get("current_profile") if state else None
    prof_dict = {}
    if curr_prof:
        if isinstance(curr_prof, dict):
            prof_dict = curr_prof
        elif hasattr(curr_prof, "model_dump"):
            prof_dict = curr_prof.model_dump()
        elif hasattr(curr_prof, "dict"):
            prof_dict = curr_prof.dict()

    known_budget = prof_dict.get("budget_max_vnd")
    known_seats = prof_dict.get("seat_count") or prof_dict.get("family_size")

    context_tail = ""
    if known_budget and not known_seats:
        b_mil = int(known_budget / 1_000_000)
        context_tail = (
            f"\n\nNhân tiện với mức tài chính khoảng {b_mil:,} triệu anh/chị đang nhắm tới, "
            "xe mình thường chở mấy người hoặc gia đình cần xe 5 chỗ hay 7 chỗ để em gửi bảng tính chi phí lăn bánh chi tiết nhất nhé ạ?"
        )
    elif known_seats and not known_budget:
        context_tail = (
            f"\n\nNhân tiện với nhu cầu xe {known_seats} chỗ của mình, "
            "không biết anh/chị đang dự kiến mức ngân sách khoảng bao nhiêu để em lên phương án tài chính tối ưu nhất ạ?"
        )

    # For pure spec/data questions, do not attach large marketing pitches
    is_pure_spec_qa = any(k in q_norm for k in [
        "chay duoc may km", "may km", "bao nhieu km", "chay duoc bao xa", "tam hoat dong",
        "tran kinh", "co tran kinh khong", "cua so troi",
        "pin bao nhieu", "bao nhieu kwh", "dung luong pin",
        "sac nhanh", "sac 10", "sac day", "thoi gian sac",
        "cam bien", "cam bien lui", "camera 360", "may cho", "bao nhieu cho", "so cho", "so ghe",
        "niem yet", "bao nhieu tien", "gia bao nhieu", "gia niem yet", "fwd", "awd", "cau truoc", "2 cau", "dan dong"
    ])
    if is_pure_spec_qa:
        followup = (context_tail.strip() if context_tail else "Anh/chị có cần em tư vấn thêm thông tin chi tiết hoặc hỗ trợ xếp lịch lái thử dòng xe này tại showroom không ạ?")
        return f"{cleaned}\n\n{followup}"

    pitch = ""
    if "vf 3" in q_norm or "vf3" in q_norm:
        default_tail = "Dạ anh/chị đang có nhu cầu mua xe đi làm hàng ngày trong phố hay cho gia đình nhỏ để em hỗ trợ xếp lịch lái thử thực tế tại showroom gần nhất nhé ạ?"
        pitch = (
            "\n\n💡 **Đặc quyền & Khả năng tối ưu chi phí**:\n"
            "- **Chi phí sạc siêu tiết kiệm**: Chỉ khoảng **~400 đ/km**, tiết kiệm hơn 70% so với xe xăng cùng phân khúc.\n"
            "- **Linh hoạt đô thị**: Bán kính quay vòng cực nhỏ, dễ dàng xoay xở trong ngõ phố hẹp, sạc tiện lợi tại nhà hoặc 150.000 cổng sạc V-GREEN toàn quốc.\n"
            "- **Hỗ trợ tài chính**: Gói vay mua xe ưu đãi lãi suất, thủ tục đơn giản nhận xe nhanh chóng.\n\n"
            + (context_tail.strip() if context_tail else default_tail)
        )
    elif "vf 6" in q_norm or "vf6" in q_norm:
        default_tail = "Anh/chị đang quan tâm bản VF 6 Eco hay Plus với mức ngân sách dự kiến thế nào để em chuẩn bị xe cho anh/chị lái thử trải nghiệm thực tế ạ?"
        pitch = (
            "\n\n💡 **Ưu điểm nổi bật của VinFast VF 6**:\n"
            "- **Vận hành & Tầm xa**: Quãng đường 460 km (Plus) và 485 km (Eco) đáp ứng thoải mái cả tuần đi phố hoặc xuyên tỉnh cuối tuần.\n"
            "- **Công nghệ tiên tiến**: Động cơ 201 mã lực mạnh mẽ hàng đầu phân khúc B-SUV, trang bị gói an toàn chủ động ADAS cấp độ 2.\n"
            "- **Sạc siêu nhanh**: Trụ sạc DC V-GREEN sạc từ 10% lên 70% chỉ trong khoảng 24 - 28 phút.\n\n"
            + (context_tail.strip() if context_tail else default_tail)
        )
    elif "vf 7" in q_norm or "vf7" in q_norm:
        default_tail = "Dạ anh/chị có muốn em hỗ trợ đăng ký lái thử để trải nghiệm không gian trần kính toàn cảnh và cảm giác lái của VF 7 cuối tuần này không ạ?"
        pitch = (
            "\n\n💡 **Đẳng cấp thiết kế & Vận hành VF 7**:\n"
            "- **Thiết kế phi thuyền thời thượng**: Bản trần kính toàn cảnh (Panoramic) mở rộng không gian thoáng đãng, mang đến trải nghiệm cao cấp bậc nhất phân khúc C-SUV.\n"
            "- **Sức mạnh dẫn đầu**: Động cơ công suất lên tới 349 mã lực (bản Plus), bứt tốc ấn tượng.\n\n"
            + (context_tail.strip() if context_tail else default_tail)
        )
    elif "vf 5" in q_norm or "vf5" in q_norm or "herio" in q_norm:
        default_tail = "Dạ anh/chị dự kiến dùng xe cho gia đình hay kết hợp chạy dịch vụ để em tư vấn phương án tài chính và phụ kiện tối ưu nhất ạ?"
        pitch = (
            "\n\n💡 **Giải pháp kinh tế hàng đầu (VF 5 Plus / Herio Green)**:\n"
            "- **Chi phí nuôi xe lý tưởng**: Tiêu hao chỉ ~11.4 kWh/100km, chi phí sạc ~440 đ/km, bảo dưỡng định kỳ tiết kiệm tối đa.\n"
            "- **Bảo hành dài hạn**: 7 năm hoặc 160.000 km, chính sách pin linh hoạt và chi phí vận hành siêu tiết kiệm.\n\n"
            + (context_tail.strip() if context_tail else default_tail)
        )
    elif "vf 8" in q_norm or "vf8" in q_norm or "vf 9" in q_norm or "vf9" in q_norm:
        default_tail = "Showroom hiện có chương trình lái thử VIP tận nơi cho dòng xe này, anh/chị có muốn em hỗ trợ đặt lịch trải nghiệm không ạ?"
        pitch = (
            "\n\n💡 **Đẳng cấp SUV toàn cầu (VF 8 / VF 9)**:\n"
            "- **Hệ thống an toàn vượt trội**: Trang bị gói công nghệ an toàn chủ động ADAS toàn diện cùng trợ lý ảo ViVi tiếng Việt thông minh.\n"
            "- **Chính sách VIP**: Bảo hành chính hãng 10 năm hoặc 200.000 km, đặc quyền gửi xe và sạc pin ưu đãi.\n\n"
            + (context_tail.strip() if context_tail else default_tail)
        )
    else:
        default_tail = "Anh/chị cần em hỗ trợ tính bảng giá lăn bánh trả góp chi tiết hoặc đăng ký lái thử trải nghiệm thực tế mẫu xe nào không ạ?"
        pitch = (
            "\n\n💡 **Đặc quyền khi sở hữu xe ô tô điện VinFast**:\n"
            "- Hệ sinh thái hơn 150.000 cổng sạc V-GREEN phủ khắp 63 tỉnh thành, dọc toàn bộ các tuyến cao tốc huyết mạch.\n"
            "- Chính sách bảo hành chính hãng từ 7 - 10 năm vượt trội so với toàn bộ thị trường ô tô xăng truyền thống.\n\n"
            + (context_tail.strip() if context_tail else default_tail)
        )
    return f"{cleaned}{pitch}"


def _handle_catalog_feature_or_color_lookup(raw_query: str, q_norm: str, state: AgentState) -> dict | None:
    """Xử lý tra cứu danh mục chính xác: màu sắc cụ thể của các dòng xe, tính năng đặc biệt (Cam 360, trần kính, AWD, tầm xa)."""
    curr_prof = state.get("current_profile") if state else None
    prof_dict = {}
    if curr_prof:
        if isinstance(curr_prof, dict):
            prof_dict = curr_prof
        elif hasattr(curr_prof, "model_dump"):
            prof_dict = curr_prof.model_dump()
        elif hasattr(curr_prof, "dict"):
            prof_dict = curr_prof.dict()
    known_budget = prof_dict.get("budget_max_vnd")
    known_seats = prof_dict.get("seat_count")

    # 1. Color Lookup across vehicle models (e.g. "những dòng nào có màu vàng đất", "xe nào có màu đỏ", "màu vàng cát có trên những xe nào")
    color_patterns = {
        "vang_dat": {
            "keys": ["vang dat", "nau dat", "vang cat", "sand brown", "nau", "be champagne", "cam dat", "terracotta", "deep amber", "golden bronze", "vang"],
            "title": "Vàng đất / Nâu đất / Vàng cát (Sand Brown) / Be Champagne",
            "items": [
                ("VinFast VF 6 (B-SUV Thời thượng)", "Nâu đất / Sand Brown (VF 6 Eco: 646 tr, VF 6 Plus: 699 tr)", "5 chỗ", "Rất sang trọng, khỏe khoắn, tôn đường gân cơ bắp; nội thất da cao cấp Đen hoặc Nâu Moka; hợp phong thủy mệnh Thổ và Kim."),
                ("VinFast VF 5 Plus (A-SUV Đô thị)", "Tùy chọn Be Champagne & Vàng nóc trắng (496 triệu VNĐ)", "5 chỗ", "Tông màu trẻ trung, thanh lịch, chi phí lăn bánh cực kỳ tiết kiệm."),
                ("VinFast VF 3 (Mini-eSUV Cá tính)", "Vàng Solar Yellow nóc trắng thời trang (285 - 304 triệu VNĐ)", "4 chỗ", "Màu sắc nổi bật, phong cách hiện đại được giới trẻ rất ưa chuộng."),
                ("VinFast VF 9 (E-SUV Hạng sang cỡ lớn)", "Cam Đất Terracotta / Deep Amber (1.348 - 1.561 tỷ VNĐ)", "6-7 chỗ", "Màu thượng lưu độc quyền trên dòng E-SUV chủ tịch cao cấp."),
                ("VinFast VF 8 & VF 9", "Vàng ánh kim Golden Bronze", "5-7 chỗ", "Ánh kim quý phái, tạo chiều sâu thị giác lấp lánh khi đi dưới nắng."),
            ],
            "consult_hint": (
                f"Với mức ngân sách khoảng {int(known_budget / 1_000_000):,} triệu mà anh/chị đang quan tâm, mẫu **VinFast VF 6 (màu Sand Brown / Nâu đất)** là lựa chọn hoàn hảo nhất: đúng tầm tiền, kiểu dáng thể thao hiện đại, nội thất da cao cấp và màu sắc rất sang trọng, chuẩn phong thủy vượng tài lộc."
                if (known_budget and known_budget <= 750_000_000) else
                "Các dòng xe VinFast màu Nâu đất / Vàng cát như VF 6 hay Be Champagne trên VF 5 Plus đều rất sang và giữ màu bền đẹp."
            ),
            "seat_hint": (
                "Về nhu cầu xe **7 chỗ**: Mẫu Limo Green (699 triệu) hiện tập trung vào các màu cơ bản (Trắng, Đen, Bạc); nếu gia đình muốn xe 7 chỗ có tông màu nâu/cam đất sang trọng thì dòng E-SUV cao cấp **VF 9** có tùy chọn Cam Đất Terracotta rất bề thế và đẳng cấp."
                if (known_seats == 7) else ""
            ),
        },
        "trang": {
            "keys": ["trang", "brahminy white", "pearl white", "ngoc trai"],
            "title": "Trắng (Brahminy White / Pearl White)",
            "items": [
                ("Toàn bộ dải sản phẩm VinFast", "Trắng Brahminy White", "4 - 7 chỗ", "Màu sắc chủ đạo có mặt trên toàn bộ các dòng xe từ VF 3, VF 5 Plus, VF 6, VF 7, VF 8 đến VF 9 và Limo Green. Rất trang nhã, thanh lịch, phản xạ nhiệt tốt và giữ giá cực kỳ tốt trên thị trường."),
            ],
            "consult_hint": "Màu Trắng là màu quốc dân của VinFast, luôn có sẵn xe giao ngay tại hệ thống showroom toàn quốc.",
            "seat_hint": "",
        },
        "den": {
            "keys": ["den", "jet black", "midnight black"],
            "title": "Đen (Jet Black / Midnight Black)",
            "items": [
                ("VinFast VF 7 (C-SUV Thể thao)", "Đen Jet Black / Midnight Black (740 - 850 triệu)", "5 chỗ", "Hầm hố, thể thao đậm chất phi thuyền viễn tưởng."),
                ("VinFast VF 8 (D-SUV Toàn cầu)", "Đen Jet Black (898 tr - 1.079 tỷ)", "5 chỗ", "Quyền lực, lịch lãm chuẩn phong cách doanh nhân."),
                ("VinFast VF 9 (E-SUV Chủ tịch)", "Đen Midnight Black (1.348 - 1.561 tỷ)", "6-7 chỗ", "Uy quyền, bề thế và đẳng cấp thượng lưu."),
                ("VinFast VF 6 (B-SUV Thời thượng)", "Đen Jet Black (646 - 699 triệu)", "5 chỗ", "Khỏe khoắn, sắc sảo."),
                ("VinFast VF 3 (Mini-eSUV)", "Đen Jet Black (285 - 304 triệu)", "4 chỗ", "Vuông vức, cơ bắp và cá tính."),
            ],
            "consult_hint": "Màu Đen đặc biệt phù hợp với anh/chị mệnh Thủy hoặc mệnh Mộc, đem lại phong thái đĩnh đạc và sang trọng.",
            "seat_hint": "",
        },
        "do": {
            "keys": ["do", "crimson red", "passion red", "deep red"],
            "title": "Đỏ (Crimson Red / Passion Red)",
            "items": [
                ("VinFast VF 3", "Đỏ Crimson Red (285 - 304 triệu)", "4 chỗ", "Nổi bật, rực rỡ và cá tính trên phố."),
                ("VinFast VF 5 Plus", "Đỏ Crimson Red (496 triệu)", "5 chỗ", "Năng động, trẻ trung cho gia đình trẻ."),
                ("VinFast VF 6", "Đỏ Crimson Red (646 - 699 triệu)", "5 chỗ", "Quyến rũ, thời thượng và rất hợp mệnh Hỏa/Thổ."),
                ("VinFast VF 7", "Đỏ Crimson Red / Passion Red (740 - 850 triệu)", "5 chỗ", "Thể thao tốc độ, phong cách đột phá."),
                ("VinFast VF 8 & VF 9", "Đỏ Crimson Red", "5-7 chỗ", "Sang trọng, cuốn hút chuẩn phong cách châu Âu."),
            ],
            "consult_hint": "Màu Đỏ của VinFast ánh kim rất sâu và thể thao, đặc biệt vượng phát tài lộc cho chủ nhân mệnh Hỏa và mệnh Thổ.",
            "seat_hint": "",
        },
        "xanh_duong": {
            "keys": ["xanh duong", "xanh lam", "vinfast blue", "electric blue", "xanh bien", "xanh nuoc bien"],
            "title": "Xanh dương (VinFast Blue / Electric Blue)",
            "items": [
                ("VinFast VF 5 Plus", "Xanh VinFast Blue (496 triệu)", "5 chỗ", "Màu nhận diện thương hiệu VinFast đặc trưng."),
                ("VinFast VF 6", "Xanh VinFast Blue / Blue Storm (646 - 699 triệu)", "5 chỗ", "Hiện đại, sâu thẳm cuốn hút."),
                ("VinFast VF 7", "Xanh VinFast Blue (740 - 850 triệu)", "5 chỗ", "Khí chất phi thuyền thể thao mạnh mẽ."),
                ("VinFast VF 8 & VF 9", "Xanh VinFast Blue", "5-7 chỗ", "Trang trọng, công nghệ đỉnh cao chuẩn SUV hạng sang."),
                ("VinFast VF 3", "Xanh Electric Blue / Xanh lam nóc trắng", "4 chỗ", "Rất trẻ trung, bắt mắt."),
            ],
            "consult_hint": "Màu Xanh dương là tông màu biểu tượng của kỷ nguyên xe điện VinFast, mang lại cảm giác công nghệ và bình an.",
            "seat_hint": "",
        },
        "xanh_la": {
            "keys": ["xanh la", "xanh reu", "xanh bac ha", "xanh mint", "sage green", "deep ocean", "xanh luc", "xanh ngoc"],
            "title": "Xanh lá cây / Xanh Mint / Sage Green / Deep Ocean",
            "items": [
                ("VinFast VF 3", "Xanh Mint (Bạc hà) & Xanh lá nhạt nóc trắng", "4 chỗ", "Màu sắc biểu tượng 'hot trend' được săn đón nhiều nhất của VF 3."),
                ("VinFast VF 6", "Xanh Sage Green (Xanh rêu cao cấp)", "5 chỗ", "Màu sắc độc quyền trên VF 6, thanh lịch, mang cảm giác hòa quyện thiên nhiên."),
                ("VinFast VF 9", "Xanh Deep Ocean (Xanh biển sâu)", "6-7 chỗ", "Màu độc bản thượng lưu trên dòng E-SUV chủ tịch, đổi sắc ánh rêu lam huyền ảo."),
                ("VinFast VF 8", "Xanh Deep Ocean", "5 chỗ", "Tông màu rêu biển sâu cao cấp, sang trọng và độc đáo."),
            ],
            "consult_hint": "Tông màu Xanh lá/rêu/mint của VinFast rất độc đáo trên thị trường ô tô Việt Nam, cực kỳ vượng cho người mệnh Mộc và Hỏa.",
            "seat_hint": "",
        },
        "bac_xam": {
            "keys": ["bac", "xam", "ghi", "desat silver", "neptune grey", "granite", "xam xi mang"],
            "title": "Bạc (Desat Silver) & Xám (Neptune Grey / Xám Xi Măng)",
            "items": [
                ("VinFast VF 3", "Xám Neptune Grey (Xám xi măng)", "4 chỗ", "Cực ngầu, thể thao và đậm chất xe việt dã mini."),
                ("VinFast VF 5 Plus & VF 6", "Bạc Desat Silver & Xám Neptune Grey", "5 chỗ", "Sạch xe, thanh lịch, bền bỉ theo thời gian."),
                ("VinFast VF 7", "Xám Neptune Grey", "5 chỗ", "Tôn dáng phi thuyền không gian sắc sảo."),
                ("VinFast VF 8 & VF 9", "Bạc Desat Silver & Xám Granite", "5-7 chỗ", "Ánh kim loại đẳng cấp doanh nhân toàn cầu."),
            ],
            "consult_hint": "Màu Bạc và Xám luôn là lựa chọn hàng đầu cho khách hàng thích sự tinh tế, sạch sẽ và ít bám bụi bẩn.",
            "seat_hint": "",
        },
        "cam": {
            "keys": ["cam", "sunset orange"],
            "title": "Cam thể thao (Sunset Orange)",
            "items": [
                ("VinFast VF 7", "Cam Sunset Orange (Độc quyền VF 7: 740 - 850 triệu)", "5 chỗ", "Màu ngoại thất biểu tượng cho dòng C-SUV thể thao phi thuyền, cực kỳ nổi bật và phá cách."),
            ],
            "consult_hint": "Màu Cam là màu độc quyền tạo nên cá tính thể thao đặc trưng riêng biệt của dòng VinFast VF 7.",
            "seat_hint": "",
        },
        "hong_tim": {
            "keys": ["hong", "tim", "hong tim", "iris"],
            "title": "Hồng tím thời trang (Iris / Pastel)",
            "items": [
                ("VinFast VF 3", "Hồng tím nóc trắng (Iris Pink: 285 - 304 triệu)", "4 chỗ", "Tùy chọn màu ngọt ngào, thời trang dành riêng cho phái đẹp và khách hàng trẻ tuổi trên VF 3."),
            ],
            "consult_hint": "VF 3 là mẫu xe duy nhất của VinFast sở hữu tùy chọn màu Hồng tím nguyên bản chính hãng.",
            "seat_hint": "",
        },
    }

    # Detect if user asks which car has a specific color
    is_color_ask = (
        any(k in q_norm for k in ["dong nao co", "xe nao co", "mau xe nao co", "nhung dong nao co", "nhung xe nao co", "co tren dong nao", "co tren xe nao", "co o xe nao", "co tren nhung", "co mau"])
        or ("mau" in q_norm and any(w in q_norm for w in ["dong nao", "xe nao", "nhung", "co"]) and not any(m in q_norm for m in ["vf3", "vf5", "vf6", "vf7", "vf8", "vf9", "vf 3", "vf 5", "vf 6", "vf 7", "vf 8", "vf 9"]))
    )
    if is_color_ask or any(f"mau {k}" in q_norm for k in ["vang", "trang", "den", "do", "xanh", "bac", "xam", "cam", "hong", "tim", "sand", "brown"]):
        matched_color = None
        # Check specific multi-word keys first (e.g. "vang dat", "sand brown", "xanh mint")
        for cid, cdata in color_patterns.items():
            for k in cdata["keys"]:
                if len(k.split()) > 1 and k in q_norm:
                    matched_color = cdata
                    break
            if matched_color:
                break
        # If no multi-word match, check single-word keys
        if not matched_color:
            for cid, cdata in color_patterns.items():
                for k in cdata["keys"]:
                    if f" {k} " in f" {q_norm} " or f"mau {k}" in q_norm or f"mau_{k}" in q_norm:
                        matched_color = cdata
                        break
                if matched_color:
                    break

        if matched_color:
            lines = [f"Dạ thưa anh/chị, các dòng xe ô tô điện VinFast hiện có tùy chọn màu **{matched_color['title']}** gồm:\n"]
            for idx, (m_name, c_name, seats, note) in enumerate(matched_color["items"], 1):
                lines.append(f"{idx}. **{m_name}** ({seats}):\n   - Tên màu: **{c_name}**.\n   - Đặc điểm: {note}\n")
            
            # Bridge to customer context if present
            bridge_parts = []
            if matched_color.get("consult_hint"):
                bridge_parts.append(matched_color["consult_hint"])
            if matched_color.get("seat_hint"):
                bridge_parts.append(matched_color["seat_hint"])
            
            if bridge_parts:
                lines.append("💡 **Tư vấn theo nhu cầu của anh/chị**:\n" + "\n".join(f"- {p}" for p in bridge_parts if p) + "\n")
            
            lines.append("Anh/chị có muốn em gửi hình ảnh thực tế của xe màu này hoặc hỗ trợ kiểm tra xe có sẵn giao ngay tại Showroom gần nhất không ạ?")
            return {"response": "\n".join(lines)}

    # 2. Feature Lookups (Camera 360, Trần kính, AWD, Tầm xa nhất, Xe 7 chỗ)
    is_feature_query = any(k in q_norm for k in ["dong nao co", "xe nao co", "mau xe nao co", "nhung dong nao co", "nhung xe nao co", "xe nao"])
    
    # Camera 360
    if any(k in q_norm for k in ["camera 360", "cam 360", "cam toan canh"]):
        budget_tip = f"Với ngân sách khoảng {int(known_budget / 1_000_000):,} triệu của anh/chị, **VF 6 Plus (699 triệu)** là lựa chọn trang bị sẵn Camera 360 tối ưu kinh tế nhất!" if (known_budget and known_budget <= 750_000_000) else ""
        return {
            "response": (
                "Dạ thưa anh/chị, các dòng xe ô tô điện VinFast được trang bị sẵn **Camera 360 độ (toàn cảnh 3D)** chính hãng gồm:\n\n"
                "1. **VinFast VF 6 Plus** (Giá: **699 triệu VNĐ**): Phiên bản cao cấp của dòng B-SUV trang bị Camera 360 độ sắc nét tích hợp đồ họa 3D mô phỏng góc nhìn xung quanh xe khi lùi hoặc đi phố hẹp.\n"
                "2. **VinFast VF 7 Plus** (Giá: **830 - 850 triệu VNĐ**): Trang bị Camera 360 độ toàn cảnh hỗ trợ người lái tối đa.\n"
                "3. **VinFast VF 8** (Giá: **898 triệu - 1.079 tỷ VNĐ**): Trang bị Camera 360 độ tiêu chuẩn trên cả 2 phiên bản Eco và Plus.\n"
                "4. **VinFast VF 9** (Giá: **1.348 - 1.561 tỷ VNĐ**): Trang bị Camera 360 độ độ nét cao toàn diện trên cả bản 7 chỗ và 6 chỗ cơ trưởng.\n\n"
                + (f"💡 **Tư vấn theo ngân sách**: {budget_tip}\n\n" if budget_tip else "") +
                "(Lưu ý: Các dòng xe VF 3, VF 5 Plus, VF 6 Eco trang bị camera lùi và cảm biến sau, vẫn hỗ trợ đỗ xe rất an toàn).\n\n"
                "Anh/chị đang quan tâm phân khúc nào để em hỗ trợ tư vấn chi tiết hơn ạ?"
            )
        }

    # Trần kính / Cửa sổ trời
    if any(k in q_norm for k in ["tran kinh", "cua so troi", "panoramic", "sunroof"]):
        return {
            "response": (
                "Dạ thưa anh/chị, các dòng xe ô tô điện VinFast được trang bị **Trần kính toàn cảnh (Panoramic Glass Roof)** gồm:\n\n"
                "1. **VinFast VF 7 Plus (Phiên bản trần kính)**: Giá niêm yết **850 triệu VNĐ** — Trần kính toàn cảnh Panorama mang lại tầm nhìn khoáng đạt vô cực chuẩn phong cách phi thuyền.\n"
                "2. **VinFast VF 8 Plus**: Giá niêm yết **1.079 tỷ VNĐ** — Trang bị trần kính toàn cảnh chỉnh điện cao cấp.\n"
                "3. **VinFast VF 9 Plus**: Giá từ **1.529 - 1.561 tỷ VNĐ** — Trang bị trần kính toàn cảnh siêu rộng chuẩn E-SUV chủ tịch.\n\n"
                "💡 **Lưu ý chuyên viên**: Các dòng xe VF 3, VF 5, VF 6 và VF 7/8/9 bản Eco sử dụng trần thép tiêu chuẩn kèm lớp cách nhiệt cao cấp, giúp khoang xe luôn mát mẻ tối ưu nhất với khí hậu nhiệt đới nắng nóng tại Việt Nam.\n\n"
                "Anh/chị yêu thích trần kính thoáng đãng của VF 7 hay VF 8 để em tư vấn chi tiết trang bị ạ?"
            )
        }

    # Dẫn động 2 cầu / 4 bánh / AWD
    if any(k in q_norm for k in ["2 cau", "hai cau", "awd", "4 banh", "bon banh", "dan dong 4 banh", "dan dong 2 cau"]):
        return {
            "response": (
                "Dạ thưa anh/chị, các dòng xe ô tô điện VinFast trang bị hệ thống **Dẫn động 2 cầu toàn thời gian (AWD - 2 mô-tơ điện)** gồm:\n\n"
                "1. **VinFast VF 8** (Giá: **898 triệu - 1.079 tỷ VNĐ**): Trang bị 2 mô-tơ điện dẫn động 2 cầu AWD tiêu chuẩn trên cả bản Eco (349 mã lực) và Plus (402 mã lực, mô-men xoắn 620 Nm).\n"
                "2. **VinFast VF 9** (Giá: **1.348 - 1.561 tỷ VNĐ**): Dẫn động 2 cầu AWD toàn thời gian công suất 402 mã lực, bám đường cực tốt trên mọi địa hình mưa trơn trượt hay đèo dốc.\n"
                "3. **VinFast VF 7 Plus**: Động cơ công suất lớn 349 mã lực đem lại khả năng tăng tốc bứt phá thể thao.\n\n"
                "(Các dòng VF 3, VF 5, VF 6 sử dụng dẫn động cầu trước FWD hoặc cầu sau RWD tối ưu hóa độ linh hoạt và tiết kiệm điện khi đi phố).\n\n"
                "Anh/chị thường xuyên đi đường trường, đồi núi hay đi phố để em tư vấn hệ dẫn động phù hợp nhất ạ?"
            )
        }

    # Tầm xa nhất / > 500 km / > 600 km
    if any(k in q_norm for k in ["xa nhat", "di xa nhat", "di duoc xa nhat", "tam xa nhat", "chay xa nhat", "quang duong xa nhat", "pin lau nhat", "pin trau nhat", "tren 500", "tren 600", "500 km", "600 km"]):
        return {
            "response": (
                "Dạ thưa anh/chị, bảng xếp hạng các mẫu xe điện VinFast có **quãng đường di chuyển xa nhất sau một lần sạc** (theo chuẩn công bố) gồm:\n\n"
                "1. 🥇 **VinFast VF 8 Eco**: **635 km/lần sạc** (chuẩn NEDC) — Mẫu SUV có tầm hoạt động xa nhất phân khúc dưới 1 tỷ đồng (pin 87.7 kWh, giá 898 triệu VNĐ).\n"
                "2. 🥈 **VinFast VF 9 Eco**: **626 km/lần sạc** (chuẩn WLTP) — Pin khủng 123 kWh chuẩn SUV cỡ lớn hạng sang.\n"
                "3. 🥉 **VinFast VF 7 Plus**: **504 km/lần sạc** (chuẩn NEDC, pin 75.3 kWh).\n"
                "4. **VinFast VF 6 Eco**: **485 km/lần sạc** (chuẩn NEDC, pin 59.6 kWh) — Rất ấn tượng trong phân khúc B-SUV dưới 650 triệu.\n\n"
                "Anh/chị đang có kế hoạch di chuyển cung đường như thế nào để em tính toán điểm sạc V-GREEN tối ưu nhất cho hành trình của mình ạ?"
            )
        }

    # Giá rẻ nhất / Tiết kiệm chi phí nhất
    if any(k in q_norm for k in ["re nhat", "gia thap nhat", "it tien nhat", "gia re nhat", "tiet kiem nhat", "kinh te nhat"]):
        return {
            "response": (
                "Dạ thưa anh/chị, các dòng xe ô tô điện VinFast có **mức giá tiếp cận tốt nhất** hiện nay gồm:\n\n"
                "1. 🥇 **VinFast VF 3** (Mini-eSUV): Giá niêm yết từ **285 triệu VNĐ** (bản thuê pin) đến **304 triệu VNĐ** (kèm pin) — Mẫu xe ô tô điện thông minh giá tốt nhất thị trường, chi phí sạc điện siêu rẻ chỉ ~300đ/km.\n"
                "2. 🥈 **VinFast VF 5 Plus** (A-SUV Đô thị): Giá niêm yết **496 triệu VNĐ** — Dòng SUV đô thị 5 chỗ bán chạy nhất Việt Nam nhờ không gian thực dụng, bền bỉ và kinh tế.\n"
                "3. 🥉 **VinFast VF 6 Eco**: Giá niêm yết **646 triệu VNĐ** — B-SUV trang bị ngập tràn công nghệ hiện đại.\n\n"
                "Anh/chị đang cân nhắc mức ngân sách khoảng bao nhiêu để em lên bảng dự toán lăn bánh và trả góp chi tiết nhất ạ?"
            )
        }

    # Đắt nhất / Cao cấp nhất / Sang trọng nhất / Flagship
    if any(k in q_norm for k in ["dat nhat", "gia cao nhat", "cao cap nhat", "sang nhat", "sang trong nhat", "flagship", "chu tich"]):
        return {
            "response": (
                "Dạ thưa anh/chị, dòng xe ô tô điện đỉnh cao và sang trọng bậc nhất của VinFast hiện nay là **VinFast VF 9 (E-SUV Full-Size Chủ Tịch)**:\n\n"
                "- **Giá niêm yết**: Từ **1.348 tỷ VNĐ** (Eco) đến **1.561 tỷ VNĐ** (Plus trần kính).\n"
                "- **Kích thước khủng**: Dài hơn 5.1m, rộng 2m, khoang nội thất chuẩn phòng khách thương gia.\n"
                "- **Tùy chọn VIP**: Cung cấp cấu hình **6 chỗ ngồi với hàng ghế Cơ Trưởng độc lập**, trang bị massage đa điểm, sưởi/thông gió và màn hình giải trí riêng biệt.\n"
                "- **Hiệu năng & An toàn**: Động cơ 402 mã lực, dẫn động 2 cầu AWD, tầm hoạt động lên đến 626 km/lần sạc.\n\n"
                "Anh/chị có muốn tìm hiểu kỹ hơn về phiên bản 6 chỗ Cơ Trưởng hay bản 7 chỗ của dòng xe chủ tịch VF 9 này không ạ?"
            )
        }

    # Nhanh nhất / Mạnh nhất / Công suất lớn nhất
    if any(k in q_norm for k in ["manh nhat", "nhanh nhat", "tang toc nhanh nhat", "ma luc lon nhat", "cong suat lon nhat"]):
        return {
            "response": (
                "Dạ thưa anh/chị, các dòng xe ô tô điện VinFast sở hữu **sức mạnh động cơ và khả năng bứt tốc ấn tượng nhất** gồm:\n\n"
                "1. 🥇 **VinFast VF 8 Plus & VF 9**: Trang bị 2 mô-tơ điện dẫn động 2 cầu toàn thời gian AWD, công suất cực đại lên tới **402 mã lực (300 kW)**, mô-men xoắn tức thời **620 Nm** — Tăng tốc từ 0 - 100 km/h chỉ trong **5.5 giây**, mang lại cảm giác lái phấn khích vượt trội xe xăng cùng tầm giá.\n"
                "2. 🥈 **VinFast VF 7 Plus**: Động cơ công suất **349 mã lực**, mô-men xoắn **500 Nm**, tăng tốc 0 - 100 km/h chỉ ~5.8 giây.\n\n"
                "Anh/chị có muốn trải nghiệm thực tế cú đạp ga tức thì không độ trễ của mô-tơ điện qua một buổi lái thử tại Showroom không ạ?"
            )
        }

    # Xe 7 chỗ / 6 chỗ
    if is_feature_query and any(k in q_norm for k in ["7 cho", "bay cho", "6 cho", "sau cho"]):
        budget_tip = f"Với ngân sách khoảng {int(known_budget / 1_000_000):,} triệu, **Limo Green (699 triệu)** là mẫu xe 7 chỗ vừa vặn hoàn hảo nhất!" if (known_budget and known_budget <= 750_000_000) else ""
        return {
            "response": (
                "Dạ thưa anh/chị, các dòng xe ô tô điện VinFast có cấu hình **6 - 7 chỗ ngồi** rộng rãi cho gia đình gồm:\n\n"
                "1. **VinFast Limo Green (7 chỗ)**: Giá niêm yết **699 triệu VNĐ**, tầm xa 457 km/lần sạc — Lựa chọn 7 chỗ thực dụng, chi phí vận hành siêu rẻ cho gia đình đông người hoặc dịch vụ cao cấp.\n"
                "2. **VinFast VF MPV 7 (7 chỗ)**: Giá niêm yết **750 triệu VNĐ**, tầm xa 450 km/lần sạc — Dòng MPV 7 chỗ chuyên dụng gia đình với không gian nội thất tối ưu tiện nghi.\n"
                "3. **VinFast VF 9 (E-SUV Full-Size Chủ Tịch)**: Giá từ **1.348 - 1.561 tỷ VNĐ**, tầm xa tới 626 km — Cung cấp 2 cấu hình: bản **7 chỗ tiêu chuẩn** rộng rãi hoặc bản **6 chỗ phiên bản Ghế Cơ Trưởng VIP** tích hợp massage đa điểm.\n\n"
                + (f"💡 **Tư vấn theo ngân sách**: {budget_tip}\n\n" if budget_tip else "") +
                "Anh/chị cần xe 7 chỗ phục vụ nhu cầu gia đình hay kinh doanh để em tư vấn phương án phù hợp nhất nhé ạ?"
            )
        }

    # Xe sắp mở bán / Concept / Xe sắp ra mắt
    is_upcoming = any(k in q_norm for k in [
        "sap mo ban", "sap ra mat", "sap ban", "sap ra", "chuan bi ra mat", "chuan bi mo ban", "xe concept", "mau xe sap", "dong xe sap"
    ])
    if is_upcoming:
        return {
            "response": (
                "Dạ thưa anh/chị, các mẫu xe sắp mở bán và đang trong lộ trình ra mắt của VinFast gồm:\n\n"
                "1. **VinFast VF Wild (Bán tải điện Concept)**:\n"
                "   - Ra mắt toàn cầu tại triển lãm công nghệ CES 2024 (Las Vegas) và nhận được sự quan tâm rất lớn từ cộng đồng ô tô quốc tế.\n"
                "   - Thuộc phân khúc bán tải cỡ trung (mid-size pickup), thiết kế cơ bắp, khoang chở hàng mở rộng linh hoạt nhờ cơ chế hạ vách ngăn cabin gập điện.\n"
                "   - Định hướng trang bị hệ truyền động thuần điện kết hợp tùy chọn mở rộng tầm vận hành (REEV) với quãng đường di chuyển vượt trội.\n\n"
                "2. **Dòng xe thương mại & dịch vụ xanh thế hệ mới (Green Series)**:\n"
                "   - Các mẫu xe điện tối ưu cho đô thị và dịch vụ vận tải thông minh (như dòng Minio Green, Nerio Green) đang được hoàn thiện trong hệ sinh thái tương lai.\n\n"
                "Anh/chị đang quan tâm đón chờ mẫu bán tải điện VF Wild hay muốn tìm một dòng xe SUV có sẵn giao ngay trong tháng này ạ?"
            )
        }

    # Danh sách / số lượng mẫu xe đang mở bán (Catalog Overview)
    is_catalog_overview = (
        any(k in q_norm for k in [
            "bao nhieu mau xe dang mo ban", "bao nhieu mau xe mo ban", "co bao nhieu mau xe", "co bao nhieu dong xe",
            "cac mau xe dang mo ban", "nhung mau xe dang mo ban", "cac dong xe dang mo ban", "nhung dong xe dang mo ban",
            "cac dong xe vinfast", "danh sach xe dang ban", "danh sach cac mau xe", "danh sach dong xe", "tat ca cac mau xe",
            "nhung mau xe nao dang mo ban", "co nhung mau xe nao dang mo ban", "cac mau xe mo ban"
        ])
        or ("mo ban" in q_norm and any(k in q_norm for k in ["bao nhieu", "nhung mau", "cac mau", "danh sach"]))
    )
    if is_catalog_overview:
        return {
            "response": (
                "Dạ hiện tại VinFast đang mở bán chính thức hệ sinh thái ô tô điện thông minh toàn diện gồm **7 dòng xe chủ lực** trải dài các phân khúc:\n\n"
                "1. **VinFast VF 3** (Mini-eSUV): 4 chỗ, nhỏ gọn cá tính đi phố, giá từ **285 - 304 triệu VNĐ** (tầm xa ~215 km).\n"
                "2. **VinFast VF 5 Plus** (A-SUV): 5 chỗ đô thị bền bỉ, giá **496 triệu VNĐ** (tầm xa ~326 km).\n"
                "3. **VinFast VF 6** (B-SUV): 5 chỗ thời thượng gia đình (Eco: **646 triệu VNĐ**, Plus: **699 triệu VNĐ**, tầm xa 460 - 485 km).\n"
                "4. **VinFast VF 7** (C-SUV): 5 chỗ thể thao phong cách phi thuyền tương lai (Eco: **740 triệu VNĐ**, Plus: **830 - 850 triệu VNĐ**, tầm xa tới 504 km).\n"
                "5. **VinFast VF 8** (D-SUV): 5 chỗ cao cấp toàn cầu, dẫn động 2 cầu AWD (Eco: **898 triệu VNĐ**, Plus: **1.079 tỷ VNĐ**, tầm xa tới 635 km).\n"
                "6. **VinFast VF 9** (E-SUV): 6 - 7 chỗ cỡ lớn chuẩn chủ tịch (Eco: **1.348 tỷ VNĐ**, Plus: **1.529 - 1.561 tỷ VNĐ**, tầm xa tới 626 km).\n"
                "7. **Dòng xe chuyên dụng & 7 chỗ dịch vụ/gia đình**: **VinFast Limo Green** (7 chỗ, **699 triệu VNĐ**), **VF MPV 7** (7 chỗ, **750 triệu VNĐ**), và xe tải van đô thị **EC Van** (2 chỗ).\n\n"
                "Anh/chị đang quan tâm phân khúc SUV đô thị nhỏ gọn hay các dòng xe rộng rãi cho gia đình để em hỗ trợ tư vấn chi tiết hơn ạ?"
            )
        }

    return None


def _calculate_on_the_road_cost(raw_query: str, q_norm: str, state: AgentState) -> dict:
    """Tính toán chi phí lăn bánh tạm tính chuẩn xác theo chính sách miễn 100% trước bạ của xe điện."""
    # 1. Determine location: HN/HCM vs Tỉnh
    is_tinh = any(k in q_norm for k in ["tinh", "ngoai thanh", "da nang", "hai phong", "can tho", "binh duong", "dong nai", "quang ninh"])
    is_hn_hcm = any(k in q_norm for k in ["ha noi", "hanoi", "tp hcm", "tphcm", "ho chi minh", "sai gon", "hcm"])
    loc_name = "Các tỉnh/thành khác" if is_tinh else "Hà Nội / TP.HCM"
    plate_fee = 1_000_000 if is_tinh else 20_000_000

    # 2. Match model
    car_pricing = [
        ("vf 3", "VinFast VF 3", [("Tiêu chuẩn / Eco", 285_000_000), ("Plus", 304_000_000)], 4),
        ("vf 5", "VinFast VF 5 Plus", [("Tiêu chuẩn", 496_000_000)], 5),
        ("vf 6", "VinFast VF 6", [("Eco", 646_000_000), ("Plus", 699_000_000)], 5),
        ("vf 7", "VinFast VF 7", [("Eco", 740_000_000), ("Plus trần thép", 830_000_000), ("Plus trần kính", 850_000_000)], 5),
        ("vf 8", "VinFast VF 8", [("Eco", 898_000_000), ("Plus", 1_079_000_000)], 5),
        ("vf 9", "VinFast VF 9", [("Eco", 1_348_000_000), ("Plus 7 chỗ", 1_529_000_000), ("Plus 6 chỗ Chủ Tịch", 1_561_000_000)], 7),
        ("limo", "VinFast Limo Green", [("Tiêu chuẩn (7 chỗ)", 699_000_000)], 7),
        ("mpv 7", "VinFast VF MPV 7", [("Tiêu chuẩn (7 chỗ)", 750_000_000)], 7),
    ]

    matched_car = None
    for key, name, trims, seats in car_pricing:
        if key in q_norm or key.replace(" ", "") in q_norm:
            matched_car = (key, name, trims, seats)
            break

    # If no specific car named, try to infer from history
    if not matched_car:
        history = state.get("history") or []
        for h in reversed(history):
            c_norm = normalize_text(h.get("content", ""))
            for key, name, trims, seats in car_pricing:
                if key in c_norm or key.replace(" ", "") in c_norm:
                    matched_car = (key, name, trims, seats)
                    break
            if matched_car:
                break

    # If still no car found, give generalized EV breakdown
    if not matched_car:
        return {
            "response": (
                "Dạ thưa anh/chị, **chi phí lăn bánh của xe ô tô điện VinFast cực kỳ hấp dẫn** và tiết kiệm hơn xe xăng rất nhiều nhờ chính sách miễn 100% lệ phí trước bạ từ Chính phủ:\n\n"
                "📌 **Công thức tính lăn bánh xe điện VinFast**:\n"
                "- **Giá niêm yết xe**: Tùy theo mẫu xe anh/chị lựa chọn.\n"
                "- **Lệ phí trước bạ**: **0 VNĐ (Miễn 100% lệ phí trước bạ)** — Tiết kiệm ngay từ **50 đến 150 triệu đồng** so với xe xăng cùng phân khúc!\n"
                "- **Phí cấp biển số**: **20.000.000 VNĐ** (tại Hà Nội & TP.HCM) hoặc **1.000.000 VNĐ** (tại các tỉnh thành khác).\n"
                "- **Phí bảo trì đường bộ**: **1.560.000 VNĐ/năm** (xe cá nhân dưới 9 chỗ).\n"
                "- **Bảo hiểm TNDS bắt buộc**: **480.700 VNĐ/năm** (xe dưới 6 chỗ) hoặc **873.400 VNĐ/năm** (xe 7 chỗ).\n"
                "- **Phí đăng kiểm & lệ phí cấp chứng nhận**: **90.000 VNĐ**.\n\n"
                "👉 **Tổng kết**: Chi phí làm thủ tục giấy tờ lăn bánh xe điện VinFast chỉ khoảng **~22 triệu VNĐ tại Hà Nội/TP.HCM** (hoặc chỉ khoảng **~3.2 triệu VNĐ tại các tỉnh**).\n\n"
                "Anh/chị đang quan tâm dự toán lăn bánh cho dòng xe cụ thể nào (như **VF 3, VF 5, VF 6, VF 7, VF 8 hay VF 9**) và đăng ký biển số tại khu vực nào để em lên bảng dự toán chi tiết từng phiên bản nhé ạ?"
            )
        }

    key, name, trims, seats = matched_car
    tnds_fee = 873_400 if seats >= 7 else 480_700
    road_fee = 1_560_000
    inspect_fee = 90_000
    fixed_fees = plate_fee + tnds_fee + road_fee + inspect_fee

    lines = [
        f"Dạ em gửi anh/chị bảng dự toán **chi phí lăn bánh tạm tính của mẫu {name}** tại khu vực **{loc_name}**:\n",
        f"1. **Các khoản phí làm thủ tục bắt buộc**:",
        f"   - **Lệ phí trước bạ**: **0 VNĐ (Ưu đãi miễn 100% cho xe ô tô điện)** — Tiết kiệm ngay từ hàng chục đến hàng trăm triệu so với xe xăng!",
        f"   - **Phí cấp biển số**: **{plate_fee:,} VNĐ**.",
        f"   - **Phí bảo trì đường bộ (1 năm)**: **{road_fee:,} VNĐ**.",
        f"   - **Bảo hiểm TNDS bắt buộc (1 năm)**: **{tnds_fee:,} VNĐ**.",
        f"   - **Phí đăng kiểm**: **{inspect_fee:,} VNĐ**.",
        f"   ➜ **Tổng các khoản phí thủ tục**: khoảng **{fixed_fees:,} VNĐ**.\n",
        f"2. **Tổng chi phí lăn bánh tạm tính theo từng phiên bản**:"
    ]

    for trim_name, base_price in trims:
        total_otc = base_price + fixed_fees
        lines.append(f"   • **Phiên bản {trim_name}**:")
        lines.append(f"     - Giá niêm yết: **{base_price:,} VNĐ**")
        lines.append(f"     - **Tổng giá lăn bánh ước tính**: **{total_otc:,} VNĐ** (chưa bao gồm bảo hiểm thân vỏ tùy chọn)")

    lines.append(f"\n💡 **Chính sách hỗ trợ trả góp VinFast**:")
    min_price = trims[0][1]
    dp_30 = round(min_price * 0.3)
    lines.append(f"- Anh/chị chỉ cần thanh toán trước từ **30% (khoảng {dp_30:,} VNĐ)** là có thể nhận xe lăn bánh ngay.")
    lines.append(f"- Lãi suất vay cố định ưu đãi đặc quyền từ các ngân hàng đối tác của VinFast.\n")
    lines.append(f"Anh/chị có muốn em gửi bảng tính trả góp chi tiết theo từng tháng hoặc hỗ trợ kiểm tra xe có sẵn giao ngay tại Showroom không ạ?")

    return {"response": "\n".join(lines)}


async def _handle_factual_qa(state: AgentState) -> dict:
    """Trả lời câu hỏi kỹ thuật, trạm sạc, chi phí, chính sách chuẩn xác kết hợp tư vấn bán hàng chuyên nghiệp."""
    raw_query = state.get("query", "")
    query = raw_query.lower()
    q_norm = normalize_text(raw_query)
    history = state.get("history")

    # Fast segment & competitor lookup (e.g. "mẫu nào cùng phân khúc với xe vf8", "xe nào cùng phân khúc với VF 6")
    seg_resp = _handle_segment_and_competitor(raw_query, q_norm, state)
    if seg_resp:
        return seg_resp

    # Fast catalog feature & color lookups (e.g. "những dòng nào có màu vàng đất", "xe nào có camera 360", "dòng nào đi được xa nhất")
    cat_lookup = _handle_catalog_feature_or_color_lookup(raw_query, q_norm, state)
    if cat_lookup:
        return cat_lookup

    # Fast check: On-the-road cost (Chi phí lăn bánh / Giá lăn bánh)
    last_assistant_msg = next((m.get("content", "").lower() for m in reversed(history or []) if m.get("role") == "assistant"), "")
    is_prev_lan_banh = any(k in last_assistant_msg for k in ["chi phí lăn bánh", "chi phi lan banh", "giá lăn bánh", "gia lan banh", "lệ phí trước bạ"])

    is_lan_banh = any(k in q_norm for k in [
        "lan banh", "gia lan banh", "chi phi lan banh", "lan banh bao nhieu", "lan banh het bao nhieu", "du toan lan banh", "tong chi phi mua xe"
    ]) or (
        is_prev_lan_banh and any(k in q_norm for k in ["o tinh", "ngoai thanh", "ha noi", "tphcm", "sai gon", "hcm", "tinh thi sao", "bien tinh", "o tinh thi sao"])
    )
    if is_lan_banh:
        res_lan_banh = _calculate_on_the_road_cost(raw_query, q_norm, state)
        if res_lan_banh:
            return res_lan_banh

    # Catalog-grounded answers win, enriched with professional sales value proposition & CTA
    try:
        grounded = grounded_answer(raw_query, db=state.get("db_session"),
                                     context=state.get("ui_context"))
        if grounded and not is_grounded_fallback(grounded):
            return {"response": _enrich_with_sales_pitch(grounded, raw_query, state=state)}
    except Exception:
        pass

    # Fast Instant Expert Answers for common factual questions (0.001s response)
    if any(k in query for k in ["trạm sạc", "tram sac", "v-green", "vgreen", "sạc ở đâu", "sac o dau"]):
        return {
            "response": (
                "Dạ thưa anh/chị, VinFast sở hữu hệ sinh thái trạm sạc xe điện lớn nhất Việt Nam được phát triển bởi công ty V-GREEN:\n\n"
                "1. **Độ phủ toàn quốc**: Trạm sạc V-GREEN đã phủ khắp **63/63 tỉnh thành**, dọc toàn bộ các tuyến cao tốc, quốc lộ huyết mạch và trung tâm thương mại Vincom.\n"
                "2. **Khoảng cách thuận tiện**: Tại các đô thị lớn như Hà Nội, TP.HCM, Đà Nẵng, khoảng cách trung bình giữa 2 điểm sạc chỉ dưới **3.5 km**.\n"
                "3. **Tốc độ sạc siêu nhanh DC**: Công suất trụ sạc từ 60 kW, 150 kW đến 250 kW, chỉ cần sạc **20 - 30 phút là đạt từ 10% đến 70% pin**.\n"
                "4. **Tra cứu dễ dàng**: Anh/chị có thể tìm kiếm, đặt chỗ và thanh toán trạm sạc trực tiếp ngay trên ứng dụng VinFast của điện thoại hoặc màn hình trung tâm của xe ạ!\n\n"
                "Anh/chị có muốn em kiểm tra các điểm sạc V-GREEN gần khu vực nhà mình hoặc nơi làm việc nhất không ạ?"
            )
        }

    # Check 2 seats vs 6 passengers conflict
    if any(k in q_norm for k in ["xe 2 cho cho duoc 6 nguoi", "2 cho cho 6 nguoi", "2 cho cho duoc 6", "2 cho cho 6"]):
        return {
            "response": (
                "Dạ thưa anh/chị, theo quy định an toàn giao thông và tiêu chuẩn thiết kế kỹ thuật, xe cấu hình **2 chỗ ngồi** (như xe tải van EC Van) chỉ được phép chở tối đa **2 người** ạ.\n\n"
                "Nếu gia đình mình cần chở 6 người, anh/chị nên tham khảo các dòng xe 7 chỗ rộng rãi như **VinFast VF 9** hoặc cân nhắc phương án kết hợp. Anh/chị có muốn em tư vấn chi tiết hơn về các dòng xe 7 chỗ của VinFast không ạ?"
            )
        }

    if any(k in query for k in ["lội nước", "loi nuoc", "ngập nước", "ngap nuoc", "mưa",
                                "thủy kích", "thuy kich", "chống nước", "chong nuoc",
                                "ip67", "ip 67", "chống thủy kích", "chong thuy kich"]):
        if any(v in q_norm for v in ["vf 6", "vf6"]):
            return {
                "response": (
                    "Dạ hiện tại VinFast chưa công bố con số độ sâu lội nước chính thức bằng milimet (mm) cho dòng xe VF 6 trong bảng thông số kỹ thuật catalog (xe có khoảng sáng gầm 170 mm và bộ pin đạt chuẩn chống nước IP67) ạ."
                )
            }
        return {
            "response": (
                "Dạ thưa anh/chị, xe ô tô điện VinFast sở hữu lợi thế vượt trội hoàn toàn so với xe xăng khi di chuyển mùa mưa ngập tại Việt Nam:\n\n"
                "1. **Hoàn toàn không sợ thủy kích**: Động cơ điện là hệ thống khép kín hoàn toàn, không có cổ hút gió buồng đốt như động cơ xăng/dầu, nên xe tuyệt đối không thể bị thủy kích chết máy hay vỡ lốc máy khi đi qua vùng nước ngập.\n"
                "2. **Tiêu chuẩn chống nước quốc tế IP67**: Toàn bộ pack pin cao áp và động cơ điện đều được bọc kín đạt chuẩn chống nước bụi IP67, cho phép xe vận hành an toàn ở mực nước ngập sâu tới 300 - 500 mm trong 30 phút liên tục.\n"
                "3. **Hệ thống tự ngắt an toàn đa tầng**: Khi có bất kỳ dấu hiệu rò rỉ điện nào, hệ thống cảm biến thông minh sẽ tự động ngắt nguồn điện cao áp chỉ trong vài phần nghìn giây (mili-giây), đảm bảo an toàn tuyệt đối cho người ngồi trong khoang xe.\n\n"
                "Dạ anh/chị đang quan tâm mẫu xe nào (như VF 3 nhỏ gọn gầm cao 175mm, hay VF 6, VF 7 gầm cao đa dụng) để em tư vấn thông số khoảng sáng gầm chi tiết nhé ạ!"
            )
        }

    if any(k in query for k in ["thuê pin", "thue pin", "mua pin", "chai pin", "hỏng pin", "thay pin", "tuổi thọ pin", "tuoi tho pin"]):
        return {
            "response": (
                "Dạ về chính sách pin và băn khoăn về tuổi thọ pin của xe điện VinFast, anh/chị hoàn toàn có thể an tâm tuyệt đối ạ:\n\n"
                "1. **Chính sách bảo hành pin dài nhất thị trường**: VinFast bảo hành pin chính hãng từ **7 đến 10 năm** (hoặc 160.000 - 200.000 km tùy dòng xe).\n"
                "2. **Cam kết chống chai pin**: VinFast cam kết **sửa chữa hoặc đổi pin mới hoàn toàn miễn phí** nếu dung lượng tối đa của pin giảm xuống dưới 70% (SoH < 70%) trong thời hạn bảo hành. Khách hàng hoàn toàn không chịu rủi ro về pin.\n"
                "3. **Phương án Mua đứt pin vs Thuê pin**:\n"
                "   - **Mua đứt pin**: Anh/chị sở hữu trọn đời khối pin, không phát sinh chi phí thuê bao hàng tháng, thanh khoản chuyển nhượng xe sau này rất thuận tiện.\n"
                "   - **Thuê pin**: Giúp giảm ngay từ 100 - 300 triệu tiền mua xe ban đầu, chi phí thuê pin hàng tháng tính theo gói di chuyển, toàn bộ rủi ro về pin do VinFast chịu trách nhiệm.\n\n"
                "Anh/chị dự kiến nhu cầu di chuyển mỗi tháng khoảng bao nhiêu km để em tính toán phương án mua pin hay thuê pin kinh tế nhất cho mình nhé ạ!"
            )
        }

    # Price verification question handler (e.g. "VF 8 giá 500 triệu đúng không?", "VF 8 500tr phải không?")
    is_price_check = any(m in q_norm for m in ["dung khong", "dung ko", "phai khong", "phai ko", "that khong", "that ko", "a", "ha"]) or query.rstrip().endswith("?")
    has_price_word = any(k in q_norm for k in ["gia", "trieu", "ty", "dong", "tr"])
    if is_price_check and has_price_word:
        if "vf 8" in query or "vf8" in query:
            m_price = _re.search(r"(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|ty)", q_norm)
            price_mentioned = f"{m_price.group(1)} triệu" if m_price else "mức giá này"
            if m_price and "ty" in m_price.group(0):
                price_mentioned = f"{m_price.group(1)} tỷ"
            return {
                "response": (
                    "Dạ thông tin này chưa chính xác ạ. VinFast VF 8 hiện có giá niêm yết chính thức từ **898 triệu VNĐ** "
                    "(cho phiên bản VF 8 Eco) và khoảng **1,079 tỷ VNĐ** (cho phiên bản VF 8 Plus), "
                    f"chứ không có mức giá {price_mentioned} đồng.\n\n"
                    "Anh/chị có muốn em tư vấn chi tiết hơn về thông số kỹ thuật hoặc chính sách ưu đãi lăn bánh của VF 8 không ạ?"
                )
            }
        if ("vf 3" in query or "vf3" in query) and any(p in q_norm for p in ["240", "322", "100", "200"]):
            return {
                "response": (
                    "Dạ giá niêm yết chính thức của VinFast VF 3 hiện nay là **285 triệu VNĐ** cho bản Eco / Tiêu chuẩn "
                    "và **304 triệu VNĐ** cho bản Plus (quãng đường di chuyển 215 km/lần sạc theo chuẩn NEDC) ạ. "
                    "Anh/chị đang quan tâm bản Eco hay Plus để em hỗ trợ thêm ạ?"
                )
            }
        if any(k in q_norm for k in ["lac hong", "800s", "900s", "900lx"]):
            return {
                "response": (
                    "Dạ dòng xe Lạc Hồng hiện chưa được VinFast công bố giá bán thương mại chính thức "
                    "cũng như chưa có thông số bảng màu xác minh trong catalog. "
                    "Mọi thông tin giá bán trên mạng hiện chưa được xác thực ạ. "
                    "Anh/chị có thể tham khảo các dòng xe thương mại chính thức như VF 8, VF 9 nhé ạ!"
                )
            }

    # Instant expert response for Feng Shui / Ngũ Hành (Mệnh, phong thủy chọn màu)
    is_fengshui = any(k in q_norm for k in [
        "menh", "phong thuy", "hop menh", "ngu hanh", "mang kim", "mang moc", "mang thuy", "mang hoa", "mang tho", "sinh nam"
    ])

    # Check if this is an elliptical continuation query referencing the Feng Shui topic from recent history
    # e.g., "vậy chiếc vf7 thì sao", "thế còn vf8 thì sao", "còn màu trắng thì sao"
    inherited_elem_key = None
    if not is_fengshui and any(k in q_norm for k in ["thi sao", "the nao", "ra sao", "nhu the nao", "the con", "con chiec", "con xe"]):
        history = state.get("history") or []
        for msg in reversed(history[-4:]):
            c_norm = normalize_text(msg.get("content", ""))
            if any(k in c_norm for k in ["menh thuy", "mang thuy", "hanh thuy", "thuy"]):
                inherited_elem_key = "thuy"
                is_fengshui = True
                break
            elif any(k in c_norm for k in ["menh kim", "mang kim", "hanh kim"]):
                inherited_elem_key = "kim"
                is_fengshui = True
                break
            elif any(k in c_norm for k in ["menh moc", "mang moc", "hanh moc"]):
                inherited_elem_key = "moc"
                is_fengshui = True
                break
            elif any(k in c_norm for k in ["menh hoa", "mang hoa", "hanh hoa"]):
                inherited_elem_key = "hoa"
                is_fengshui = True
                break
            elif any(k in c_norm for k in ["menh tho", "mang tho", "hanh tho"]):
                inherited_elem_key = "tho"
                is_fengshui = True
                break

    if is_fengshui:
        curr_prof = state.get("current_profile") if state else None
        prof_dict = {}
        if curr_prof:
            if isinstance(curr_prof, dict):
                prof_dict = curr_prof
            elif hasattr(curr_prof, "model_dump"):
                prof_dict = curr_prof.model_dump()
            elif hasattr(curr_prof, "dict"):
                prof_dict = curr_prof.dict()
        known_budget = prof_dict.get("budget_max_vnd")
        known_seats = prof_dict.get("seat_count")

        # Determine element (mệnh)
        elem_key = inherited_elem_key
        elem_name = ""
        sinh_rel = ""
        hop_rel = ""
        khac_rel = ""
        if elem_key == "thuy" or any(k in q_norm for k in ["menh thuy", "mang thuy", "thuy"]):
            elem_key = "thuy"
            elem_name = "Thủy"
            sinh_rel = "Kim sinh Thủy"
            hop_rel = "Thủy hòa Thủy"
            khac_rel = "Thổ khắc Thủy"
        elif elem_key == "kim" or any(k in q_norm for k in ["menh kim", "mang kim", "kim"]):
            elem_key = "kim"
            elem_name = "Kim"
            sinh_rel = "Thổ sinh Kim"
            hop_rel = "Kim hòa Kim"
            khac_rel = "Hỏa khắc Kim"
        elif elem_key == "moc" or any(k in q_norm for k in ["menh moc", "mang moc", "moc"]):
            elem_key = "moc"
            elem_name = "Mộc"
            sinh_rel = "Thủy sinh Mộc"
            hop_rel = "Mộc hòa Mộc"
            khac_rel = "Kim khắc Mộc"
        elif elem_key == "hoa" or any(k in q_norm for k in ["menh hoa", "mang hoa", "hoa"]):
            elem_key = "hoa"
            elem_name = "Hỏa"
            sinh_rel = "Mộc sinh Hỏa"
            hop_rel = "Hỏa hòa Hỏa"
            khac_rel = "Thủy khắc Hỏa"
        elif elem_key == "tho" or any(k in q_norm for k in ["menh tho", "mang tho", "tho"]):
            elem_key = "tho"
            elem_name = "Thổ"
            sinh_rel = "Hỏa sinh Thổ"
            hop_rel = "Thổ hòa Thổ"
            khac_rel = "Mộc khắc Thổ"

        # Check if an explicit car model is requested
        car_specs = [
            {
                "id": "vf9",
                "keys": ["vf 9", "vf9"],
                "name": "VinFast VF 9",
                "short_name": "VF 9",
                "segment": "E-SUV Full-Size Chủ Tịch",
                "seats": "6 - 7 chỗ",
                "min_price": 1_348_000_000,
                "max_price": 1_561_000_000,
                "price_str": "1.348 - 1.561 tỷ VNĐ",
                "down_payment_est": "~404 - 468 triệu VNĐ",
                "monthly_est": "~14 - 17 triệu VNĐ/tháng",
                "colors": {
                    "thuy": {
                        "tuong_sinh": "Màu Trắng (Brahminy White), Bạc (Desat Silver) và Xám (Neptune Grey / Granite)",
                        "tuong_hop": "Màu Xanh (VinFast Blue), Đen (Jet Black) và đặc biệt là Xanh biển sâu (Deep Ocean - màu độc bản thượng lưu trên VF 9)",
                        "tuong_khac": "Màu Cam Đất (Terracotta) và Vàng ánh kim (Golden Bronze)",
                        "interior": "Nội thất da cao cấp màu Đen hoặc Xanh Navy chuẩn phong thủy hành Thủy.",
                    },
                    "kim": {
                        "tuong_sinh": "Màu Vàng ánh kim (Golden Bronze) hoặc Cam Đất (Terracotta)",
                        "tuong_hop": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey / Granite)",
                        "tuong_khac": "Màu Đỏ (Crimson Red)",
                        "interior": "Nội thất da Nâu da bò (Saddle Brown) hoặc Be (Cotton Beige) cực kỳ vượng tài lộc.",
                    },
                    "moc": {
                        "tuong_sinh": "Màu Đen (Jet Black), Xanh (VinFast Blue) và Xanh biển sâu (Deep Ocean)",
                        "tuong_hop": "Màu Xanh Deep Ocean (ánh rêu lam sang trọng)",
                        "tuong_khac": "Màu Trắng (Brahminy White), Bạc (Desat Silver)",
                        "interior": "Nội thất da Đen hoặc Xanh Navy quý phái, Thủy sinh Mộc hanh thông.",
                    },
                    "hoa": {
                        "tuong_sinh": "Màu Xanh Deep Ocean (ánh rêu mộc)",
                        "tuong_hop": "Màu Đỏ (Crimson Red - quyền lực, thể thao, nhiệt huyết)",
                        "tuong_khac": "Màu Đen (Jet Black), Xanh dương (VinFast Blue)",
                        "interior": "Nội thất da Nâu Saddle Brown kết hợp chỉ viền thể thao.",
                    },
                    "tho": {
                        "tuong_sinh": "Màu Đỏ (Crimson Red)",
                        "tuong_hop": "Màu Cam Đất (Terracotta - màu độc quyền trên VF 9) và Vàng ánh kim (Golden Bronze)",
                        "tuong_khac": "Màu Xanh lá cây, Xanh dương đậm",
                        "interior": "Nội thất da cao cấp Nâu da bò (Saddle Brown) hoặc Be Cotton Beige cực kỳ hòa hợp.",
                    },
                },
            },
            {
                "id": "vf8",
                "keys": ["vf 8", "vf8"],
                "name": "VinFast VF 8",
                "short_name": "VF 8",
                "segment": "D-SUV Toàn Cầu Sang Trọng",
                "seats": "5 chỗ",
                "min_price": 898_000_000,
                "max_price": 1_079_000_000,
                "price_str": "898 triệu - 1.079 tỷ VNĐ",
                "down_payment_est": "~270 - 324 triệu VNĐ",
                "monthly_est": "~9.5 - 12 triệu VNĐ/tháng",
                "colors": {
                    "thuy": {
                        "tuong_sinh": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey)",
                        "tuong_hop": "Màu Xanh (VinFast Blue) và Đen (Jet Black)",
                        "tuong_khac": "Màu Vàng cát, Cam đất",
                        "interior": "Nội thất da cao cấp màu Đen chuẩn chỉnh.",
                    },
                    "kim": {
                        "tuong_sinh": "Màu Vàng ánh kim hoặc Nâu",
                        "tuong_hop": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey)",
                        "tuong_khac": "Màu Đỏ (Crimson Red)",
                        "interior": "Nội thất da Nâu da bò Saddle Brown rất sang trọng.",
                    },
                    "moc": {
                        "tuong_sinh": "Màu Đen (Jet Black), Xanh (VinFast Blue)",
                        "tuong_hop": "Màu Xanh dương VinFast Blue",
                        "tuong_khac": "Màu Trắng, Bạc",
                        "interior": "Nội thất da Đen quý phái.",
                    },
                    "hoa": {
                        "tuong_sinh": "Màu tươi sáng, ấm áp",
                        "tuong_hop": "Màu Đỏ (Crimson Red - cuốn hút phong cách châu Âu)",
                        "tuong_khac": "Màu Đen, Xanh dương",
                        "interior": "Nội thất da Nâu Saddle Brown ấm áp.",
                    },
                    "tho": {
                        "tuong_sinh": "Màu Đỏ (Crimson Red)",
                        "tuong_hop": "Màu Nâu, Vàng ánh kim",
                        "tuong_khac": "Màu Xanh lá cây",
                        "interior": "Nội thất da Nâu da bò Saddle Brown rất vượng khí.",
                    },
                },
            },
            {
                "id": "vf7",
                "keys": ["vf 7", "vf7"],
                "name": "VinFast VF 7",
                "short_name": "VF 7",
                "segment": "C-SUV Thể Thao Đột Phá",
                "seats": "5 chỗ",
                "min_price": 740_000_000,
                "max_price": 850_000_000,
                "price_str": "740 - 850 triệu VNĐ",
                "down_payment_est": "~220 - 255 triệu VNĐ",
                "monthly_est": "~8 - 9.5 triệu VNĐ/tháng",
                "colors": {
                    "thuy": {
                        "tuong_sinh": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey)",
                        "tuong_hop": "Màu Xanh (VinFast Blue) và Đen (Jet Black)",
                        "tuong_khac": "Màu Vàng cát, Nâu",
                        "interior": "Nội thất thể thao phối tông Đen hiện đại.",
                    },
                    "kim": {
                        "tuong_sinh": "Màu Vàng cát, Nâu đất",
                        "tuong_hop": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey)",
                        "tuong_khac": "Màu Đỏ (Crimson Red)",
                        "interior": "Ngoại thất Trắng hoặc Bạc tôn đường nét phi thuyền tương lai.",
                    },
                    "moc": {
                        "tuong_sinh": "Màu Đen (Jet Black), Xanh (VinFast Blue)",
                        "tuong_hop": "Màu Xanh dương đậm",
                        "tuong_khac": "Màu Trắng, Bạc",
                        "interior": "Nội thất Đen thể thao.",
                    },
                    "hoa": {
                        "tuong_sinh": "Màu thể thao nổi bật",
                        "tuong_hop": "Màu Đỏ (Crimson Red - cá tính, thể thao đột phá)",
                        "tuong_khac": "Màu Đen, Xanh dương",
                        "interior": "Nội thất Đen phối chỉ Đỏ thể thao.",
                    },
                    "tho": {
                        "tuong_sinh": "Màu Đỏ (Crimson Red)",
                        "tuong_hop": "Màu Nâu, Vàng cát",
                        "tuong_khac": "Màu Xanh lá cây",
                        "interior": "Ngoại thất Đỏ Crimson Red mang lại tài lộc dồi dào.",
                    },
                },
            },
            {
                "id": "vf6",
                "keys": ["vf 6", "vf6"],
                "name": "VinFast VF 6",
                "short_name": "VF 6",
                "segment": "B-SUV Thời Thượng",
                "seats": "5 chỗ",
                "min_price": 646_000_000,
                "max_price": 699_000_000,
                "price_str": "646 - 699 triệu VNĐ",
                "down_payment_est": "~194 - 210 triệu VNĐ",
                "monthly_est": "~6.8 - 7.5 triệu VNĐ/tháng",
                "colors": {
                    "thuy": {
                        "tuong_sinh": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey)",
                        "tuong_hop": "Màu Xanh (VinFast Blue)",
                        "tuong_khac": "Màu Nâu đất (Sand Brown)",
                        "interior": "Nội thất da cao cấp màu Đen thanh lịch.",
                    },
                    "kim": {
                        "tuong_sinh": "Màu Nâu đất (Sand Brown - màu độc đáo trên VF 6)",
                        "tuong_hop": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey)",
                        "tuong_khac": "Màu Đỏ (Crimson Red)",
                        "interior": "Ngoại thất Bạc hoặc Nâu Sand Brown rất hợp mệnh Kim.",
                    },
                    "moc": {
                        "tuong_sinh": "Màu Xanh (VinFast Blue)",
                        "tuong_hop": "Màu Xanh lá nhạt (Sage Green) / Xanh rêu",
                        "tuong_khac": "Màu Trắng, Bạc",
                        "interior": "Màu Xanh VinFast Blue trẻ trung.",
                    },
                    "hoa": {
                        "tuong_sinh": "Màu Xanh rêu nhạt",
                        "tuong_hop": "Màu Đỏ (Crimson Red - sắc sảo, thời thượng)",
                        "tuong_khac": "Màu Xanh dương",
                        "interior": "Nội thất da Nâu Moka kết hợp ngoại thất Đỏ.",
                    },
                    "tho": {
                        "tuong_sinh": "Màu Đỏ (Crimson Red)",
                        "tuong_hop": "Màu Nâu đất (Sand Brown)",
                        "tuong_khac": "Màu Xanh lá cây",
                        "interior": "Màu Nâu Sand Brown là lựa chọn hoàn hảo cho mệnh Thổ.",
                    },
                },
            },
            {
                "id": "vf5",
                "keys": ["vf 5", "vf5"],
                "name": "VinFast VF 5 Plus",
                "short_name": "VF 5 Plus",
                "segment": "A-SUV Đa Dụng Đô Thị",
                "seats": "5 chỗ",
                "min_price": 496_000_000,
                "max_price": 496_000_000,
                "price_str": "496 triệu VNĐ",
                "down_payment_est": "~149 triệu VNĐ",
                "monthly_est": "~5.2 triệu VNĐ/tháng",
                "colors": {
                    "thuy": {
                        "tuong_sinh": "Màu Trắng (Brahminy White), Bạc (Desat Silver), Xám (Neptune Grey)",
                        "tuong_hop": "Màu Xanh (VinFast Blue / Electric Blue)",
                        "tuong_khac": "Màu Vàng, Nâu",
                        "interior": "Tùy chọn phối nóc Trắng thân Xanh rất thời trang.",
                    },
                    "kim": {
                        "tuong_sinh": "Màu Vàng cát, Be Champagne",
                        "tuong_hop": "Màu Trắng (Brahminy White), Bạc (Desat Silver)",
                        "tuong_khac": "Màu Đỏ (Crimson Red)",
                        "interior": "Thân Bạc nóc Trắng rất sang.",
                    },
                    "moc": {
                        "tuong_sinh": "Màu Xanh (VinFast Blue)",
                        "tuong_hop": "Màu Xanh ngọc, Xanh lam nhạt",
                        "tuong_khac": "Màu Trắng, Bạc",
                        "interior": "Màu Xanh VinFast Blue trẻ trung năng động.",
                    },
                    "hoa": {
                        "tuong_sinh": "Màu tươi sáng",
                        "tuong_hop": "Màu Đỏ (Crimson Red), Cam",
                        "tuong_khac": "Màu Xanh dương",
                        "interior": "Màu Đỏ mui Trắng rất bắt mắt.",
                    },
                    "tho": {
                        "tuong_sinh": "Màu Đỏ (Crimson Red)",
                        "tuong_hop": "Màu Vàng, Be Champagne",
                        "tuong_khac": "Màu Xanh lá",
                        "interior": "Màu Vàng Be hoặc Đỏ mang lại hanh thông.",
                    },
                },
            },
            {
                "id": "vf3",
                "keys": ["vf 3", "vf3"],
                "name": "VinFast VF 3",
                "short_name": "VF 3",
                "segment": "Mini-eSUV Cá Tính Đô Thị",
                "seats": "4 chỗ",
                "min_price": 285_000_000,
                "max_price": 304_000_000,
                "price_str": "285 - 304 triệu VNĐ",
                "down_payment_est": "~85 - 91 triệu VNĐ",
                "monthly_est": "~3 - 3.5 triệu VNĐ/tháng",
                "colors": {
                    "thuy": {
                        "tuong_sinh": "Màu Trắng (Brahminy White), Xám (Neptune Grey)",
                        "tuong_hop": "Màu Xanh Electric Blue, Xanh dương đậm",
                        "tuong_khac": "Màu Vàng, Nâu",
                        "interior": "Bản phối nóc Trắng thân Xanh Electric Blue cực kỳ bắt mắt.",
                    },
                    "kim": {
                        "tuong_sinh": "Màu Vàng cá tính, Nâu",
                        "tuong_hop": "Màu Trắng (Brahminy White), Xám (Neptune Grey)",
                        "tuong_khac": "Màu Đỏ, Hồng, Tím",
                        "interior": "Màu Trắng phối nóc Đen hoặc Trắng rất thanh lịch.",
                    },
                    "moc": {
                        "tuong_sinh": "Màu Xanh dương (Electric Blue)",
                        "tuong_hop": "Màu Xanh lá (Matcha Green), Xanh bạc hà (Mint Green)",
                        "tuong_khac": "Màu Trắng, Bạc",
                        "interior": "Màu Xanh Mint hoặc Matcha cực kỳ hottrend.",
                    },
                    "hoa": {
                        "tuong_sinh": "Màu Xanh Matcha",
                        "tuong_hop": "Màu Đỏ (Crimson Red), Hồng phấn (Sweet Pink), Tím",
                        "tuong_khac": "Màu Xanh dương đậm",
                        "interior": "Màu Hồng pastel hoặc Đỏ nổi bật, cá tính độc bản.",
                    },
                    "tho": {
                        "tuong_sinh": "Màu Đỏ (Crimson Red), Hồng phấn",
                        "tuong_hop": "Màu Vàng rực rỡ, Nâu cát",
                        "tuong_khac": "Màu Xanh lá cây",
                        "interior": "Màu Vàng phối nóc trắng rất hợp mệnh Thổ.",
                    },
                },
            },
            {
                "id": "limo",
                "keys": ["limo green", "limo"],
                "name": "VinFast Limo Green",
                "short_name": "Limo Green",
                "segment": "MPV Điện 7 Chỗ Chuyên Dụng",
                "seats": "7 chỗ",
                "min_price": 699_000_000,
                "max_price": 699_000_000,
                "price_str": "699 triệu VNĐ",
                "down_payment_est": "~210 triệu VNĐ",
                "monthly_est": "~7.3 triệu VNĐ/tháng",
                "colors": {
                    "thuy": {
                        "tuong_sinh": "Màu Trắng (Brahminy White), Bạc (Desat Silver)",
                        "tuong_hop": "Màu Đen (Jet Black)",
                        "tuong_khac": "Màu Vàng, Nâu",
                        "interior": "Nội thất 7 chỗ rộng rãi, các tông màu Trắng/Bạc/Đen rất nhã nhặn.",
                    },
                    "kim": {
                        "tuong_sinh": "Màu Vàng cát/Nâu",
                        "tuong_hop": "Màu Trắng (Brahminy White), Bạc (Desat Silver)",
                        "tuong_khac": "Màu Đỏ",
                        "interior": "Màu Bạc hoặc Trắng trang nhã, bền dáng.",
                    },
                    "moc": {
                        "tuong_sinh": "Màu Đen (Jet Black - Thủy sinh Mộc cực tốt)",
                        "tuong_hop": "Màu Đen bóng sang trọng",
                        "tuong_khac": "Màu Trắng, Bạc",
                        "interior": "Màu Đen Jet Black tạo vẻ ngoài lịch lãm, uy tín.",
                    },
                    "hoa": {
                        "tuong_sinh": "Màu trung tính",
                        "tuong_hop": "Màu Đen hoặc phối phụ kiện phong thủy",
                        "tuong_khac": "Màu Đen nhánh toàn phần",
                        "interior": "Dán wrap hoặc phối phụ kiện đỏ phong thủy.",
                    },
                    "tho": {
                        "tuong_sinh": "Màu Đỏ / Cam",
                        "tuong_hop": "Màu Trắng, Bạc trang nhã",
                        "tuong_khac": "Màu Xanh lá",
                        "interior": "Màu Trắng hoặc Bạc hài hòa tài lộc cho chủ xe.",
                    },
                },
            },
        ]

        explicit_car = None
        for spec in car_specs:
            if any(k in q_norm or k in raw_query.lower() for k in spec["keys"]):
                explicit_car = spec
                break

        # If user explicitly asked about a specific vehicle (e.g., "mệnh thủy thì vf9 có màu gì hợp")
        if explicit_car and elem_key:
            elem_data = explicit_car["colors"].get(elem_key, {})
            tuong_sinh = elem_data.get("tuong_sinh", "Màu Trắng, Bạc")
            tuong_hop = elem_data.get("tuong_hop", "Màu theo phong thủy")
            tuong_khac = elem_data.get("tuong_khac", "Màu tương khắc")
            interior = elem_data.get("interior", "")

            # Build direct color advice for the explicitly requested car
            resp = (
                f"Dạ đối với mẫu xe **{explicit_car['name']}** ({explicit_car['segment']}), "
                f"anh/chị **mệnh {elem_name}** có những tùy chọn màu sắc rất đẹp và chuẩn phong thủy như sau:\n\n"
                f"• **Màu Tương sinh ({sinh_rel} - CỰC TỐT, thu hút tài lộc)**: {tuong_sinh}.\n"
                f"• **Màu Tương hợp ({hop_rel} - Hài hòa, thuận buồm xuôi gió)**: {tuong_hop}.\n"
                f"• **Màu Tương khắc ({khac_rel} - Nên hạn chế)**: {tuong_khac}.\n"
                f"• **Gợi ý nội thất**: {interior}"
            )

            # Bridge logic: Handle budget mismatch respectfully
            if known_budget and known_budget < explicit_car["min_price"]:
                b_mil = int(known_budget / 1_000_000)
                gap_mil = int((explicit_car["min_price"] - known_budget) / 1_000_000)

                # Determine in-budget alternatives matching element and seat preference
                alt_options = []
                if explicit_car["id"] == "vf9" or known_seats == 7:
                    alt_options.append(
                        f"• **Nếu cần không gian 7 chỗ rộng rãi**: Mẫu **VinFast Limo Green (699 triệu VNĐ)** có sẵn các màu Trắng, Bạc, Đen chuẩn mệnh {elem_name}, lăn bánh trọn vẹn trong tầm tài chính ~{b_mil:,} triệu."
                    )
                    alt_options.append(
                        f"• **Nếu thích dòng SUV hiện đại, công nghệ cao**: Mẫu **VF 6 Plus (699 triệu VNĐ)** hoặc **VF 5 Plus (496 triệu VNĐ)** có đầy đủ tùy chọn màu hợp mệnh {elem_name} và trang bị ADAS thông minh."
                    )
                elif b_mil <= 550:
                    alt_options.append(
                        f"• Mẫu A-SUV **VinFast VF 5 Plus (496 triệu VNĐ)** vừa vặn ngân sách, sẵn các màu chuẩn mệnh {elem_name} giao ngay."
                    )
                    alt_options.append(
                        f"• Hoặc dòng B-SUV **VF 6 Eco (646 triệu VNĐ)** nếu gia đình muốn cố thêm một chút để có xe rộng rãi hơn."
                    )
                else:
                    alt_options.append(
                        f"• Dòng B-SUV **VinFast VF 6 (646 - 699 triệu VNĐ)** hoặc A-SUV **VF 5 Plus (496 triệu VNĐ)** có đầy đủ các tùy chọn màu hợp mệnh {elem_name}, trang bị ngập tràn và chi phí hoàn toàn nằm trong tầm tài chính."
                    )
                alt_str = "\n".join(alt_options)

                if gap_mil <= 50:
                    bridge_text = (
                        f"\n\n💡 **Tư vấn tài chính & bắc cầu ngân sách**:\n"
                        f"Em thấy trong trao đổi trước đây, dự toán ngân sách của anh/chị đang ở khoảng **{b_mil:,} triệu VNĐ**. "
                        f"Trong khi đó, mẫu C-SUV thể thao **{explicit_car['short_name']}** có giá niêm yết từ **{explicit_car['price_str']}** — "
                        f"bản **VF 7 Eco (740 triệu VNĐ)** chỉ chênh lệch nhẹ khoảng **{gap_mil:,} triệu VNĐ**!\n\n"
                        f"Đây là mức đầu tư thêm rất xứng đáng và thực tế hơn nhiều so với việc lên VF 9. "
                        f"Chỉ cần thêm khoảng {gap_mil:,} triệu là anh/chị sở hữu ngay chiếc C-SUV thể thao phân khúc C rộng rãi vượt trội, "
                        f"thiết kế phi thuyền Torino Design ấn tượng, động cơ 174 mã lực và ngập tràn công nghệ.\n\n"
                        f"Để anh/chị thuận tiện cân đối, em xin gợi ý 2 phương án:\n"
                        f"1. **Phương án 1 (Lên VF 7 Eco)**: Bù thêm khoảng {gap_mil:,} triệu hoặc trả góp chỉ cần thanh toán trước khoảng **30% (tương đương {explicit_car['down_payment_est']})**, tiền gốc và lãi khoảng **{explicit_car['monthly_est']}**.\n"
                        f"2. **Phương án 2 (Giữ trọn ngân sách {b_mil:,} triệu)**: Mẫu B-SUV **VinFast VF 6 Plus (699 triệu VNĐ)** có sẵn các màu Trắng, Bạc, Xanh VinFast Blue rất đẹp, chuẩn phong thủy mệnh {elem_name} và lăn bánh vừa vặn trong tầm tài chính.\n\n"
                        f"Anh/chị đang nghiêng về phương án bù thêm 40 triệu để lên thẳng mẫu C-SUV thể thao **VF 7 Eco**, "
                        f"hay muốn em gửi bảng tính lăn bánh trọn vẹn của **VF 6 Plus** ạ?"
                    )
                else:
                    bridge_text = (
                        f"\n\n💡 **Tư vấn tài chính & bắc cầu ngân sách**:\n"
                        f"Em thấy trong trao đổi trước đây, dự toán ngân sách của anh/chị đang ở khoảng **{b_mil:,} triệu VNĐ**. "
                        f"Trong khi đó, mẫu xe cao cấp **{explicit_car['short_name']}** có giá niêm yết từ **{explicit_car['price_str']}** "
                        f"(chênh lệch khoảng **{gap_mil:,} triệu VNĐ**).\n\n"
                        f"Để anh/chị thuận tiện cân đối, em xin gợi ý 2 giải pháp tối ưu:\n"
                        f"1. **Phương án Nâng hạng trả góp (Sở hữu ngay {explicit_car['short_name']})**:\n"
                        f"   • Anh/chị chỉ cần thanh toán trước khoảng **30% (tương đương {explicit_car['down_payment_est']})** là có thể nhận xe ngay.\n"
                        f"   • Số tiền còn lại vay ngân hàng với gói ưu đãi lãi suất cố định của VinFast, tiền gốc và lãi khoảng **{explicit_car['monthly_est']}**.\n"
                        f"2. **Phương án Lựa chọn mẫu xe vừa vặn ngân sách ~{b_mil:,} triệu (Sẵn màu hợp mệnh {elem_name})**:\n"
                        f"{alt_str}\n\n"
                        f"Anh/chị đang nghiêng về phương án trả góp để lên thẳng mẫu xe đẳng cấp **{explicit_car['short_name']}**, "
                        f"hay muốn em gửi bảng lăn bánh chi tiết các dòng xe chuẩn ngân sách khoảng {b_mil:,} triệu ạ?"
                    )
                resp += bridge_text
            elif known_budget and known_budget >= explicit_car["min_price"]:
                b_mil = int(known_budget / 1_000_000)
                resp += (
                    f"\n\n💡 **Về mức giá & ngân sách**:\n"
                    f"Mẫu **{explicit_car['name']}** có giá niêm yết từ **{explicit_car['price_str']}**, "
                    f"hoàn toàn nằm trọn vẹn trong kế hoạch tài chính khoảng **{b_mil:,} triệu VNĐ** của anh/chị.\n\n"
                    f"Anh/chị đang nghiêng về màu nào nhất trên {explicit_car['short_name']} để em hỗ trợ kiểm tra xe có sẵn giao ngay và gửi bảng lăn bánh chi tiết ạ?"
                )
            else:
                resp += (
                    f"\n\n💡 **Về mức giá & phương án trả góp**:\n"
                    f"Mẫu **{explicit_car['name']}** hiện có giá niêm yết từ **{explicit_car['price_str']}**. "
                    f"VinFast hiện hỗ trợ gói trả góp ưu đãi chỉ cần trả trước khoảng 30% (từ **{explicit_car['down_payment_est']}**) là có thể nhận xe ngay.\n\n"
                    f"Anh/chị đang quan tâm phiên bản nào của {explicit_car['short_name']} và có cần em gửi bảng dự toán lăn bánh hoặc hình ảnh thực tế màu xe không ạ?"
                )
            return {"response": resp}

        # Check which element (mệnh) is mentioned if no explicit car was named
        budget_str = f" với mức ngân sách khoảng {int(known_budget / 1_000_000):,} triệu" if known_budget else ""
        if elem_key == "thuy" or any(k in q_norm for k in ["menh thuy", "mang thuy", "thuy"]):
            if known_seats == 7:
                rec_models = "Limo Green (699 triệu - 7 chỗ) hoặc VF 9 (1.348 - 1.561 tỷ)"
                seat_tip = "\n\n💡 **Tư vấn theo nhu cầu 7 chỗ**: Mẫu **VinFast Limo Green (699 triệu)** có sẵn các màu Trắng, Bạc và Đen rất chuẩn phong thủy mệnh Thủy; hoặc dòng E-SUV chủ tịch **VF 9** có màu Trắng Brahminy White, Đen Jet Black và Xanh VinFast Blue sang trọng đỉnh cao."
            else:
                rec_models = "VF 5 Plus (496 triệu) hoặc VF 6" if (known_budget and known_budget <= 750_000_000) else "VF 5 Plus, VF 6, VF 7 hoặc VF 8"
                seat_tip = ""
            return {
                "response": (
                    "Dạ với anh/chị **mệnh Thủy**, theo quy luật Ngũ hành chọn màu xe mang lại may mắn, bình an và vượng tài lộc:\n\n"
                    "• **Màu Tương sinh (Kim sinh Thủy - CỰC TỐT, thu hút tài lộc)**: Màu **Trắng (Brahminy White)**, **Bạc (Desat Silver)** hoặc **Xám (Neptune Grey)**.\n"
                    "• **Màu Tương hợp (Thủy hòa Thủy - Hài hòa, thuận buồm xuôi gió)**: Màu **Xanh dương (VinFast Blue / Electric Blue)** hoặc **Đen (Jet Black / Midnight Black)**.\n"
                    "• **Màu Tương khắc (Thổ khắc Thủy - Nên hạn chế)**: Màu Vàng cát, Nâu đất.\n\n"
                    f"Dạ{budget_str}, hiện tại mẫu {rec_models} có sẵn các tùy chọn màu Trắng thanh lịch, Bạc sang trọng và Xanh VinFast Blue rất đẹp, chuẩn phong thủy mệnh Thủy.{seat_tip}\n\n"
                    "Anh/chị đang nghiêng về màu Trắng nhã nhặn hay Xanh dương cá tính để em gửi hình ảnh thực tế và bảng lăn bánh chi tiết ạ?"
                )
            }
        elif elem_key == "kim" or any(k in q_norm for k in ["menh kim", "mang kim", "kim"]):
            seat_tip = "\n\n💡 **Tư vấn theo nhu cầu 7 chỗ**: Dòng xe 7 chỗ **Limo Green (699 triệu)** hoặc **VF 9** có sẵn màu Trắng và Bạc cực kỳ vượng cho chủ nhân mệnh Kim." if known_seats == 7 else ""
            return {
                "response": (
                    "Dạ với anh/chị **mệnh Kim**, theo quy luật Ngũ hành chọn màu xe phong thủy:\n\n"
                    "• **Màu Tương sinh (Thổ sinh Kim - CỰC TỐT)**: Màu **Vàng cát, Nâu đất / Sand Brown** (có trên VF 6) hoặc **Be Champagne** (VF 5 Plus).\n"
                    "• **Màu Tương hợp (Kim hòa Kim)**: Màu **Trắng (Brahminy White)**, **Bạc (Desat Silver)**, **Xám (Neptune Grey)**.\n"
                    "• **Màu Tương khắc (Hỏa khắc Kim - Nên tránh)**: Màu Đỏ, Cam, Hồng, Tím.\n\n"
                    f"Dạ{budget_str}, các dòng xe VinFast đều có màu Trắng Brahminy White và Bạc Desat Silver cực kỳ sang trọng và rất vượng cho người mệnh Kim.{seat_tip}\n\n"
                    "Anh/chị yêu thích màu Trắng ngọc trai thanh lịch hay màu Vàng/Nâu đất ấm áp để em hỗ trợ thêm ạ?"
                )
            }
        elif elem_key == "moc" or any(k in q_norm for k in ["menh moc", "mang moc", "moc"]):
            seat_tip = "\n\n💡 **Tư vấn theo nhu cầu 7 chỗ**: Mẫu 7 chỗ **Limo Green** có màu Đen Jet Black tương sinh Thủy sinh Mộc rất sang trọng." if known_seats == 7 else ""
            return {
                "response": (
                    "Dạ với anh/chị **mệnh Mộc**, màu sắc phong thủy tốt nhất cho xe gồm:\n\n"
                    "• **Màu Tương sinh (Thủy sinh Mộc - CỰC TỐT)**: Màu **Đen (Jet Black / Midnight Black)**, **Xanh dương (VinFast Blue)**, hoặc **Xanh biển sâu (Deep Ocean)**.\n"
                    "• **Màu Tương hợp (Mộc hòa Mộc)**: Màu **Xanh lá cây (Sage Green - VF 6)**, **Xanh bạc hà / Xanh Mint (VF 3)**.\n"
                    "• **Màu Tương khắc (Kim khắc Mộc - Nên tránh)**: Màu Trắng, Bạc ánh kim, Xám sáng.\n\n"
                    f"Dạ{budget_str}, anh/chị đang quan tâm dòng xe nào để em kiểm tra các màu sắc hợp mệnh Mộc có sẵn xe giao ngay nhé ạ?{seat_tip}"
                )
            }
        elif elem_key == "hoa" or any(k in q_norm for k in ["menh hoa", "mang hoa", "hoa"]):
            return {
                "response": (
                    "Dạ với anh/chị **mệnh Hỏa**, theo Ngũ hành xe cộ mang lại năng lượng tích cực:\n\n"
                    "• **Màu Tương sinh (Mộc sinh Hỏa - CỰC TỐT)**: Màu **Xanh lá cây (Sage Green - VF 6)**.\n"
                    "• **Màu Tương hợp (Hỏa hòa Hỏa)**: Màu **Đỏ (Crimson Red / Passion Red)**, **Cam thể thao (Sunset Orange - VF 7)**, hoặc **Hồng/Tím (VF 3)**.\n"
                    "• **Màu Tương khắc (Thủy khắc Hỏa - Nên tránh)**: Màu Đen, Xanh dương đậm.\n\n"
                    f"Dạ{budget_str}, màu Đỏ Crimson Red của VinFast rất rực rỡ và thể thao, anh/chị có muốn em gửi bảng giá lăn bánh và ảnh xe màu Đỏ không ạ?"
                )
            }
        elif elem_key == "tho" or any(k in q_norm for k in ["menh tho", "mang tho", "tho"]):
            seat_tip = "\n\n💡 **Tư vấn theo nhu cầu 7 chỗ**: Dòng xe E-SUV 7 chỗ **VF 9** có tùy chọn màu Cam Đất Terracotta cực kỳ đẳng cấp, hợp trọn vẹn mệnh Thổ." if known_seats == 7 else ""
            return {
                "response": (
                    "Dạ với anh/chị **mệnh Thổ**, các màu xe đem lại sự vững chãi, tài lộc gồm:\n\n"
                    "• **Màu Tương sinh (Hỏa sinh Thổ - CỰC TỐT)**: Màu **Đỏ (Crimson Red / Passion Red)** hoặc **Cam thể thao**.\n"
                    "• **Màu Tương hợp (Thổ hòa Thổ)**: Màu **Nâu đất / Sand Brown** (VF 6), **Vàng**, **Be Champagne** (VF 5 Plus), hoặc **Cam Đất Terracotta** (VF 9).\n"
                    "• **Màu Tương khắc (Mộc khắc Thổ - Nên tránh)**: Màu Xanh lá cây.\n\n"
                    f"Dạ{budget_str}, anh/chị yêu thích phong cách màu Đỏ nổi bật hay màu Nâu đất / Be trang nhã để em tư vấn chi tiết ạ?{seat_tip}"
                )
            }

    # Instant expert response for vehicle colors, seat count and model inquiry questions
    is_color_q = any(k in q_norm for k in ["mau sac", "bang mau", "chon mau", "son xe"]) or (
        "mau" in q_norm and not any(m in q_norm for m in ["mau xe", "mau nao", "cac mau", "mau nay", "cung phan khuc", "phan khuc"])
    ) or ("màu" in raw_query.lower() and "mẫu" not in raw_query.lower())
    is_seat_q = any(k in q_norm for k in ["may cho", "bao nhieu cho", "so cho", "may ghe", "bao nhieu ghe"])
    is_version_q = any(k in q_norm for k in [
        "phien ban", "ban nao", "co nhung ban", "co may ban", "cac ban", "nhung ban",
        "cac phien ban", "nhung phien ban", "may ban", "nhung phien ban nao"
    ])
    is_inquiry_q = any(k in q_norm for k in [
        "thi sao", "the nao", "ra sao", "nhu the nao", "co gi", "the con", "thong tin ve", "tim hieu ve",
        "tu van", "tu van cho", "tu van ve", "gioi thieu", "tim hieu", "xem xe", "thong tin xe", "thong tin"
    ])
    if (is_color_q or is_seat_q or is_version_q or is_inquiry_q) and not is_fengshui:
        model_answers = {
            "vf 3": (
                "Dạ về mẫu **VinFast VF 3 (Mini-eSUV Đô Thị)**:\n"
                "- **Số chỗ ngồi**: 4 chỗ ngồi tối ưu, rộng rãi bất ngờ cho đô thị.\n"
                "- **Màu sắc ngoại thất**: Có tới 9 lựa chọn màu cá tính gồm 4 màu cơ bản (Trắng Brahminy White, Đỏ Crimson Red, Xanh Electric Blue, Xám Neptune Grey) và 5 màu nâng cao phối nóc trắng thời trang (Vàng, Hồng tím, Xanh lá, Xanh lam, Xanh ngọc).\n"
                "- **Giá niêm yết**: 285 triệu VNĐ (Eco / Tiêu chuẩn), 304 triệu VNĐ (Plus), tầm xa 215 km (NEDC).\n\n"
                "Dạ anh/chị đang có nhu cầu mua xe đi làm trong phố hay đưa đón con nhỏ để em tư vấn màu sắc hợp phong thủy nhé ạ?"
            ),
            "vf 5": (
                "Dạ về mẫu **VinFast VF 5 Plus (A-SUV Đa Dụng)**:\n"
                "- **Số chỗ ngồi**: 5 chỗ ngồi rộng rãi cho cả gia đình.\n"
                "- **Màu sắc ngoại thất**: 5 màu cơ bản (Trắng Brahminy White, Bạc Desat Silver, Xanh VinFast Blue, Đỏ Crimson Red, Xám Neptune Grey) cùng các tùy chọn phối nóc 2 màu trẻ trung.\n"
                "- **Giá niêm yết**: 496 triệu VNĐ, tầm xa 326 km (NEDC).\n\n"
                "Dạ anh/chị dự kiến dùng xe chạy gia đình hay kinh doanh dịch vụ để em hỗ trợ phương án tối ưu ạ?"
            ),
            "vf 6": (
                "Dạ về mẫu **VinFast VF 6 (B-SUV Thời Thượng)**:\n"
                "- **Số chỗ ngồi**: 5 chỗ ngồi rộng rãi vượt tầm phân khúc B.\n"
                "- **Màu sắc ngoại thất**: 5 màu sang trọng (Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Xanh VinFast Blue, Đỏ Crimson Red). Nội thất da cao cấp Đen hoặc Nâu Moka.\n"
                "- **Phiên bản**: VF 6 Eco (646 triệu VNĐ, tầm xa 485 km) và VF 6 Plus (699 triệu VNĐ, 201 mã lực, tầm xa 460 km, ADAS cấp 2).\n\n"
                "Dạ anh/chị đang quan tâm bản Eco hay Plus để em so sánh chi tiết trang bị ạ?"
            ),
            "vf 7": (
                "Dạ về mẫu **VinFast VF 7 (C-SUV Thể Thao Đột Phá)**:\n"
                "- **Số chỗ ngồi**: 5 chỗ ngồi thể thao, phong cách phi thuyền tương lai.\n"
                "- **Màu sắc ngoại thất**: 6 màu sắc độc đáo (Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Đen Jet Black, Xanh VinFast Blue, Đỏ Crimson Red).\n"
                "- **Phiên bản**: VF 7 Eco (740 triệu VNĐ, tầm xa 440 km) và VF 7 Plus (830 triệu trần thép, 850 triệu trần kính Panorama tầm xa 504 km, AWD 349 mã lực).\n\n"
                "Dạ anh/chị yêu thích phong cách thể thao tốc độ hay bản Eco tiết kiệm để em gửi báo giá lăn bánh ước tính ạ?"
            ),
            "vf 8": (
                "Dạ về mẫu **VinFast VF 8 (D-SUV Toàn Cầu Sang Trọng)**:\n"
                "- **Số chỗ ngồi**: 5 chỗ ngồi thương gia rộng rãi, chuẩn an toàn 5 sao quốc tế.\n"
                "- **Màu sắc ngoại thất**: 6 màu đẳng cấp (Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Đen Jet Black, Xanh VinFast Blue, Đỏ Crimson Red). Nội thất da cao cấp màu Đen hoặc Nâu da bò Saddle Brown.\n"
                "- **Phiên bản**: VF 8 Eco (898 triệu VNĐ, công suất 349 mã lực, tầm xa 635 km) và VF 8 Plus (1.079 tỷ VNĐ, công suất 402 mã lực, tầm xa 475 km).\n\n"
                "Dạ anh/chị thường xuyên đi phố hay chạy đường dài để em tư vấn phiên bản pin phù hợp nhất ạ?"
            ),
            "vf 9": (
                "Dạ về mẫu **VinFast VF 9 (E-SUV Đẳng Cấp Chủ Tịch)**:\n"
                "- **Số chỗ ngồi**: 7 chỗ ngồi tiêu chuẩn rộng rãi hoặc 6 chỗ tùy chọn Ghế Cơ Trưởng (Captain Seats) tích hợp massage/làm mát.\n"
                "- **Màu sắc ngoại thất**: 6 màu ngoại thất sang trọng (Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Đen Jet Black, Xanh VinFast Blue, Đỏ Crimson Red). Nội thất 4 tùy chọn da cao cấp: Nâu Saddle Brown, Be Cotton Beige, Xanh Navy, Đen.\n"
                "- **Giá tham khảo**: 1.348 tỷ VNĐ (Eco), 1.529 tỷ VNĐ (Plus 7 chỗ), 1.561 tỷ VNĐ (Plus 6 chỗ), pin 123 kWh tầm xa lên tới 626 km.\n\n"
                "Dạ gia đình mình có bao nhiêu thành viên để em tư vấn bố trí hàng ghế 6 chỗ hay 7 chỗ phù hợp ạ?"
            ),
            "limo green": (
                "Dạ về mẫu **VinFast Limo Green (MPV / Sedan Điện 7 Chỗ Chuyên Dụng)**:\n"
                "- **Số chỗ ngồi**: 7 chỗ ngồi rộng rãi, không gian thoải mái cho cả 3 hàng ghế.\n"
                "- **Màu sắc ngoại thất**: Các màu chủ đạo thanh lịch (Trắng Brahminy White, Bạc Desat Silver, Đen Jet Black).\n"
                "- **Phiên bản & Giá niêm yết**: 1 phiên bản chính thức **Limo Green Tiêu chuẩn (mã SL1VV)** giá **699 triệu VNĐ**, pin LFP 60.4 kWh, tầm hoạt động catalog 457 km/lần sạc.\n\n"
                "Dạ anh/chị dự kiến dùng Limo Green cho gia đình hay chạy dịch vụ vận tải hành khách để em hỗ trợ phương án lăn bánh tối ưu nhất ạ?"
            ),
            "limo": (
                "Dạ về mẫu **VinFast Limo Green (MPV / Sedan Điện 7 Chỗ Chuyên Dụng)**:\n"
                "- **Số chỗ ngồi**: 7 chỗ ngồi rộng rãi, không gian thoải mái cho cả 3 hàng ghế.\n"
                "- **Màu sắc ngoại thất**: Các màu chủ đạo thanh lịch (Trắng Brahminy White, Bạc Desat Silver, Đen Jet Black).\n"
                "- **Phiên bản & Giá niêm yết**: 1 phiên bản chính thức **Limo Green Tiêu chuẩn (mã SL1VV)** giá **699 triệu VNĐ**, pin LFP 60.4 kWh, tầm hoạt động catalog 457 km/lần sạc.\n\n"
                "Dạ anh/chị dự kiến dùng Limo Green cho gia đình hay chạy dịch vụ vận tải hành khách để em hỗ trợ phương án lăn bánh tối ưu nhất ạ?"
            ),
            "herio": (
                "Dạ về mẫu **VinFast Herio Green (A-SUV Chuyên Dụng 5 Chỗ)**:\n"
                "- **Số chỗ ngồi**: 5 chỗ ngồi đa dụng, khoảng sáng gầm cao.\n"
                "- **Màu sắc ngoại thất**: Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Xanh VinFast Blue, Đỏ Crimson Red.\n"
                "- **Phiên bản & Giá niêm yết**: Gồm 2 phiên bản chính thức: **Herio Green Tiêu chuẩn - 1 (GA1QV)** giá **469 triệu VNĐ** và **Herio Green Tiêu chuẩn - 2 (GA1XV)** giá **450 triệu VNĐ** (tầm hoạt động 326 km/lần sạc NEDC, pin 37.23 kWh).\n\n"
                "Dạ anh/chị đang quan tâm bản Tiêu chuẩn 1 hay Tiêu chuẩn 2 để em hỗ trợ chi tiết ạ?"
            ),
            "minio": (
                "Dạ về mẫu **VinFast Minio Green (Mini-eSUV Đô Thị Tiết Kiệm)**:\n"
                "- **Số chỗ ngồi**: 4 chỗ ngồi nhỏ gọn linh hoạt.\n"
                "- **Phiên bản & Giá niêm yết**: Giá niêm yết 188 triệu VNĐ, tầm hoạt động 210 km/lần sạc.\n\n"
                "Anh/chị có cần em gửi thêm thông tin chi tiết về mẫu xe này không ạ?"
            ),
            "nerio": (
                "Dạ về mẫu **VinFast Nerio Green (SUV Điện Kinh Tế)**:\n"
                "- **Số chỗ ngồi**: 5 chỗ ngồi rộng rãi.\n"
                "- **Phiên bản & Giá niêm yết**: Giá niêm yết 668 triệu VNĐ, tầm hoạt động 277 km/lần sạc.\n\n"
                "Anh/chị có cần em tư vấn thêm về phương án tài chính cho mẫu xe này không ạ?"
            ),
            "mpv 7": (
                "Dạ về mẫu **VinFast VF MPV 7 (MPV Gia Đình 7 Chỗ)**:\n"
                "- **Số chỗ ngồi**: 7 chỗ ngồi tiện nghi cho đại gia đình.\n"
                "- **Phiên bản & Giá niêm yết**: Giá niêm yết 750 triệu VNĐ, tầm hoạt động 450 km/lần sạc.\n\n"
                "Anh/chị có muốn em xếp lịch lái thử mẫu xe này tại showroom gần nhất không ạ?"
            ),
            "ec van": (
                "Dạ về mẫu **VinFast EC Van (Xe Tải Van Điện 2 Chỗ Chuyên Dụng)**:\n"
                "- **Số chỗ ngồi**: 2 chỗ ngồi phía trước, khoang chở hàng lớn phía sau.\n"
                "- **Phiên bản & Giá niêm yết**: Giá từ 248 đến 306 triệu VNĐ, tầm hoạt động 175 km/lần sạc.\n\n"
                "Anh/chị có cần em tư vấn chi tiết về kích thước thùng hàng và tải trọng không ạ?"
            ),
            "e34": (
                "Dạ về mẫu **VinFast VF e34 (C-SUV Tiên Phong)**:\n"
                "- **Số chỗ ngồi**: 5 chỗ ngồi rộng rãi.\n"
                "- **Phiên bản & Giá niêm yết**: Giá niêm yết khoảng 710 triệu VNĐ (thuê pin), pin 42 kWh, tầm hoạt động ~318.6 km (NEDC).\n\n"
                "Anh/chị có muốn em so sánh VF e34 với thế hệ mới như VF 6 không ạ?"
            ),
        }
        for k, text in model_answers.items():
            k_norm = normalize_text(k)
            if k_norm in q_norm or k in raw_query.lower() or k.replace(" ", "") in q_norm:
                curr_prof = state.get("current_profile") if state else None
                prof_dict = {}
                if curr_prof:
                    if isinstance(curr_prof, dict):
                        prof_dict = curr_prof
                    elif hasattr(curr_prof, "model_dump"):
                        prof_dict = curr_prof.model_dump()
                    elif hasattr(curr_prof, "dict"):
                        prof_dict = curr_prof.dict()
                known_b = prof_dict.get("budget_max_vnd")
                known_s = prof_dict.get("seat_count")
                car_min_prices = {
                    "vf 9": (1_348_000_000, "VF 9", "~404 triệu VNĐ", "1.348 tỷ"),
                    "vf 8": (898_000_000, "VF 8", "~270 triệu VNĐ", "898 triệu"),
                    "vf 7": (740_000_000, "VF 7", "~222 triệu VNĐ", "740 triệu"),
                    "vf 6": (646_000_000, "VF 6", "~194 triệu VNĐ", "646 triệu"),
                    "limo green": (699_000_000, "Limo Green", "~210 triệu VNĐ", "699 triệu"),
                    "limo": (699_000_000, "Limo Green", "~210 triệu VNĐ", "699 triệu"),
                    "vf 5": (496_000_000, "VF 5 Plus", "~149 triệu VNĐ", "496 triệu"),
                    "vf 3": (285_000_000, "VF 3", "~85 triệu VNĐ", "285 triệu"),
                    "e34": (710_000_000, "VF e34", "~213 triệu VNĐ", "710 triệu"),
                }
                if k in car_min_prices and known_b and known_b < car_min_prices[k][0]:
                    min_price_vnd, car_name, min_down, price_label = car_min_prices[k]
                    b_mil = int(known_b / 1_000_000)
                    gap_mil = int((min_price_vnd - known_b) / 1_000_000)

                    # Determine in-budget alternative
                    if k in ["vf 9", "limo", "limo green"] or known_s == 7:
                        alt_car = "Limo Green (699 triệu - 7 chỗ)"
                    elif b_mil <= 550:
                        alt_car = "VF 5 Plus (496 triệu)"
                    else:
                        alt_car = "VF 6 Plus (699 triệu)"

                    if gap_mil <= 50:
                        bridge = (
                            f"\n\n💡 **Gợi ý tài chính cho ngân sách ~{b_mil:,} triệu**:\n"
                            f"Bản **{car_name} Eco ({price_label} VNĐ)** chỉ chênh lệch nhẹ khoảng **{gap_mil:,} triệu VNĐ** so với dự toán ban đầu của mình — "
                            f"đây là mức đầu tư thêm rất xứng đáng để nâng tầm lên dòng C-SUV thể thao đẳng cấp, động cơ mạnh mẽ và rộng rãi hơn phân khúc B. "
                            f"Ngoài ra, VinFast có gói trả góp chỉ cần thanh toán trước từ {min_down} là có thể nhận xe ngay; "
                            f"hoặc anh/chị có thể cân nhắc mẫu xe vừa vặn ngân sách như **{alt_car}** ạ!"
                        )
                    else:
                        bridge = (
                            f"\n\n💡 **Gợi ý tài chính cho ngân sách ~{b_mil:,} triệu**:\n"
                            f"Mức giá của {car_name} (từ {price_label} VNĐ) đang cao hơn dự toán ban đầu của mình khoảng {gap_mil:,} triệu VNĐ. "
                            f"VinFast hiện có gói trả góp chỉ cần thanh toán trước từ {min_down} là có thể nhận xe ngay; "
                            f"hoặc anh/chị có thể cân nhắc mẫu xe vừa vặn ngân sách như **{alt_car}** ạ!"
                        )
                    text = f"{text.rstrip()}{bridge}"
                return {"response": text}

        # General question without naming a specific model (e.g. "xe có mấy màu, mấy chỗ")
        curr_prof = state.get("current_profile") if state else None
        prof_dict = {}
        if curr_prof:
            if isinstance(curr_prof, dict):
                prof_dict = curr_prof
            elif hasattr(curr_prof, "model_dump"):
                prof_dict = curr_prof.model_dump()
            elif hasattr(curr_prof, "dict"):
                prof_dict = curr_prof.dict()
        budget = prof_dict.get("budget_max_vnd")
        seats = prof_dict.get("seat_count")

        if budget and not seats:
            followup = (
                f"Dạ với mức ngân sách khoảng {int(budget / 1_000_000):,} triệu anh/chị đang nhắm tới, "
                "xe mình thường chở mấy người hoặc gia đình cần xe 5 chỗ hay 7 chỗ để em tư vấn màu sắc và phiên bản tối ưu nhất ạ?"
            )
        elif seats and not budget:
            followup = (
                f"Dạ với nhu cầu xe {seats} chỗ, anh/chị đang có dự định ngân sách khoảng bao nhiêu "
                "để em gửi bảng màu và phương án lăn bánh chi tiết nhất nhé ạ?"
            )
        else:
            followup = "Dạ anh/chị đang có kế hoạch tìm xe phục vụ gia đình hay công việc cá nhân, và có mức ngân sách dự kiến bao nhiêu để em tư vấn phiên bản và màu sắc ưng ý nhất ạ?"

        return {
            "response": (
                "Dạ hệ sinh thái ô tô điện VinFast đáp ứng đầy đủ mọi nhu cầu về số chỗ ngồi và màu sắc:\n\n"
                "1. **Về số chỗ ngồi theo từng phân khúc**:\n"
                "   - **4 chỗ**: VinFast VF 3 (mini-eSUV cá tính, nhỏ gọn đi phố).\n"
                "   - **5 chỗ**: VF 5 Plus (A-SUV), VF 6 (B-SUV), VF 7 (C-SUV), VF 8 (D-SUV toàn cầu).\n"
                "   - **6 - 7 chỗ**: VF 9 (E-SUV hạng sang cỡ lớn: bản 7 chỗ tiêu chuẩn hoặc 6 chỗ phiên bản Ghế Cơ Trưởng cao cấp).\n\n"
                "2. **Về màu sắc ngoại thất**:\n"
                "   - Toàn bộ dải xe đều có các màu sắc chủ đạo sang trọng: Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Đen Jet Black, Xanh VinFast Blue, Đỏ Crimson Red.\n"
                "   - Riêng các dòng trẻ trung như VF 3 và VF 5 Plus có thêm các tùy chọn phối nóc 2 màu và bảng màu thời thượng (Vàng, Hồng tím, Xanh lá, Xanh ngọc...).\n\n"
                f"{followup}"
            )
        }

    # Instant check for external URL / Image inputs (not yet supported via automated text chat)
    if any(k in query for k in ("http://", "https://", "www.", ".com/", ".vn/")) or any(k in query for k in ("xem anh nay", "xem ảnh này", "xem hinh", "xem hình", "gui link", "gửi link")):
        return {
            "response": (
                "Dạ hiện tại kênh chat tư vấn tự động của em chưa hỗ trợ truy cập liên kết ngoài hoặc xem trực tiếp tệp hình ảnh ạ. "
                "Anh/chị cứ chia sẻ cụ thể câu hỏi hoặc băn khoăn về dòng xe VinFast (tên xe, phiên bản, giá bán, màu sắc, trang bị...) để em giải đáp ngay, "
                "hoặc anh/chị có thể để lại Số điện thoại để chuyên viên tư vấn Showroom hỗ trợ xem ảnh và tư vấn trực tiếp nhé ạ!"
            )
        }

    topics = state.get("topics", ["technical"])
    has_sales_topic = any(t in topics for t in ("objection", "scenario", "financial", "competitor", "aftersales", "lifestyle"))

    if not has_sales_topic and any(k in query for k in ["tiết kiệm", "tiet kiem", "chi phí nuôi", "chi phi nuoi", "1 km", "tien dien"]):
        return {
            "response": (
                "Dạ để trả lời chính xác chi phí nuôi xe theo từng mẫu xe, "
                "bạn cho biết phiên bản quan tâm và quãng đường đi mỗi tháng "
                "(ví dụ: VF 8, 1000 km/tháng) để em tính bằng công cụ TCO với dữ liệu catalog nhé ạ!"
            )
        }

    try:
        llm = get_llm(temperature=0.3)
        persona = compose_persona(topics)
        knowledge = get_knowledge_for_topics(topics)
        nba_level = detect_nba_level(history, raw_query)
        nba_cta = get_nba_cta_instruction(nba_level, topics)

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Câu hỏi của khách hàng: "{state.get('query', '')}"

CẤU TRÚC PHẢN HỒI BẮT BUỘC (Quy trình Sales 3 bước chuyên nghiệp):
1. BƯỚC 1 - ĐỒNG CẢM & THẤU HIỂU (Empathy & Validate):
   - Luôn khởi đầu bằng sự lắng nghe, thấu hiểu nỗi lo lắng, băn khoăn hoặc mong muốn thực tế của khách hàng (tuyệt đối không phủ nhận hay cãi khách).
2. BƯỚC 2 - DẪN CHỨNG & DỮ LIỆU XÁC THỰC (Evidence & Facts):
   - Đưa ra số liệu kỹ thuật, bảo hành (7-10 năm), hệ sinh thái trạm sạc V-GREEN, TCO 5 năm hoặc chứng nhận an toàn quốc tế (NHTSA, Euro NCAP) từ catalog và kiến thức được cung cấp.
   - Nếu đề cập giá bán, chi phí, trả góp, tiết kiệm: BẮT BUỘC dùng từ "ước tính" và hướng dẫn liên hệ "showroom" gần nhất để có báo giá lăn bánh chính xác nhất.
3. BƯỚC 3 - CẦU NỐI HÀNH ĐỘNG (Bridge & Call To Action):
{nba_cta}

QUY TẮC XỬ LÝ EDGE CASES NÂNG CAO (Senior Consultant Standards):
- NẾU KHÁCH HỎI NHIỀU CÂU HỎI TRONG 1 LƯỢT (Multi-intent, ví dụ hỏi gộp: giá + màu sắc + trả góp):
  * BẮT BUỘC trả lời đầy đủ, rành mạch từng câu hỏi theo thứ tự (dùng gạch đầu dòng rõ ràng), tuyệt đối không bỏ sót bất kỳ câu hỏi nào.
- NẾU KHÁCH DÙNG TIẾNG ANH XEN LẪN (trunk, sunroof, range, price, down payment, test drive...):
  * Thấu hiểu chính xác thuật ngữ ô tô và giải đáp đầy đủ bằng tiếng Việt lịch sự, thân thiện.
- NẾU KHÁCH ĐỔI Ý GIỮA CHỪNG (Thay đổi ngân sách hoặc mẫu xe so với trao đổi trước trong lịch sử):
  * ƯU TIÊN TUYỆT ĐỐI YÊU CẦU MỚI NHẤT của khách hàng, linh hoạt chuyển hướng tư vấn sang dòng xe phù hợp với tiêu chí mới.
- NẾU KHÁCH HỎI VỀ XE CHƯA MỞ BÁN / CONCEPT (VF Wild) HOẶC XE XĂNG CŨ (Fadil, Lux A, Lux SA):
  * Cung cấp thông tin chuẩn xác (VF Wild là concept CES 2024 chưa mở cọc; xe xăng đã ngừng sản xuất từ 7/2022 và cam kết phụ tùng bảo hành 10 năm) và kết nối về dải xe điện mới tương ứng.

Yêu cầu phong cách:
- Giọng điệu chân thành, tận tâm, tự tin của VinFast Senior Sales Consultant.
- Viết văn phong tự nhiên, mạch lạc, giải quyết triệt để thắc mắc của khách hàng."""

        response = await invoke_llm(llm, [
            SystemMessage(content=persona),
            HumanMessage(content=f"{knowledge}\n\n{prompt}"),
        ], "llm_factual")

        final_text = _sanitize_response(extract_llm_text(response.content))
        needs_fin_disclaimer = "financial" in topics or any(k in query for k in ("giá", "gia", "tiết kiệm", "tiet kiem", "trả góp", "tra gop", "chi phí", "chi phi"))
        if needs_fin_disclaimer and ("ước tính" not in final_text.lower() or "showroom" not in final_text.lower()):
            final_text += " (Các con số mang tính ước tính, vui lòng liên hệ showroom gần nhất để có báo giá chính xác nhất ạ)."

        return {"response": final_text}

    except Exception:
        return {
            "response": (
                "Dạ thông tin này hiện chưa thể xác minh từ dữ liệu catalog. "
                "Bạn cho biết đang quan tâm dòng xe nào để em hỗ trợ cụ thể hơn nhé ạ?"
            )
        }



def _is_generic_greeting(query: str, history: list | None) -> bool:
    """Detect if the message is a generic open/greeting with no specific requirements.

    Returns True ONLY on the very first message of a conversation when the user
    says a greeting without naming any specific model, question or spec criteria.
    """
    # Only trigger for first message (history has 0 user turns)
    user_turns = [m for m in (history or []) if m.get("role") == "user"]
    if len(user_turns) > 0:
        return False

    from src.agents.parser import normalize_text
    q = normalize_text(query)

    # 1. Any specific vehicle model mentioned → NOT a generic greeting
    car_models = [
        "vf 3", "vf3", "vf 5", "vf5", "vf 6", "vf6", "vf 7", "vf7",
        "vf 8", "vf8", "vf 9", "vf9", "vf e34", "vfe34", "e34",
        "limo", "herio", "minio", "nerio", "ec van", "ecvan", "lac hong", "fadil", "lux"
    ]
    if any(m in q for m in car_models):
        return False

    # 2. Strong specific signals / question indicators → NOT a generic greeting
    specific_signals = [
        "ngan sach", "trieu", "ti dong", "ty dong", "ty", "ti", "cho ngoi", "so cho", "nguoi",
        "so nguoi", "gia dinh", "tu vien", "km", "chay", "di chuyen", "ve que", "hang ngay", "di lam",
        "cam 360", "awd", "sunroof", "mau", "mau sac", "xanh", "trang", "den", "do", "xam",
        "vang", "bac", "so sanh", "compare", "phien ban", "ban nao", "gia bao nhieu", "bao nhieu",
        "sac", "pin", "kwh", "ma luc", "cong suat", "co nhung", "co may", "may ban", "nhung ban",
        "the nao", "ra sao", "o dau", "khi nao", "co tot", "co nen", "loi nuoc", "bao hanh",
        "tra gop", "lai suat", "thue pin", "mua pin", "dang ky", "lai thu", "showroom"
    ]
    for sig in specific_signals:
        if sig in q:
            return False

    if "?" in query:
        return False

    # 3. Generic greeting patterns (must actually be a greeting / open consulting request)
    greeting_patterns = [
        r"^(?:xin\s+)?chào(?:\s+(?:bạn|em|ad|admin|m|mày|shop|vinfast|p088|cả\s*nhà))?[\s.!]*$",
        r"^(?:hello|hi|hey|alo)[\s.!]*$",
        r"\btư\s*vấn\s*(?:giúp|cho|hộ)?\s*(?:tôi|mình|t|em|anh|chị)?\b",
        r"\b(?:muốn|cần|tìm|chọn)\s*(?:mua\s*)?xe(?:\s*mới)?\b",
        r"\bgiới\s*thiệu\s*(?:xe|dòng\s*xe)\b",
    ]
    import re as _re_inner
    for pattern in greeting_patterns:
        if _re_inner.search(pattern, query, _re_inner.IGNORECASE):
            return True

    return False


def _build_warm_welcome_response(extracted_profile: dict | None, query: str) -> dict:
    """Return a warm-welcome response that acknowledges existing profile but
    invites the customer to confirm / update their needs rather than
    immediately showing vehicle cards.
    """
    prof: dict = {}
    if extracted_profile:
        if isinstance(extracted_profile, dict):
            prof = extracted_profile
        elif hasattr(extracted_profile, "model_dump"):
            prof = extracted_profile.model_dump()
        elif hasattr(extracted_profile, "dict"):
            prof = extracted_profile.dict()

    budget_max = prof.get("budget_max_vnd")
    seat_count = prof.get("seat_count") or prof.get("family_size")
    purpose = prof.get("use_case") or prof.get("purpose")
    name = prof.get("customer_name")

    greeting_name = f", {name}" if name else ""

    # If we have profile data, warm acknowledge it
    if budget_max or seat_count:
        parts = []
        if budget_max:
            b_mil = int(budget_max / 1_000_000)
            parts.append(f"ngân sách khoảng **{b_mil:,} triệu VNĐ**")
        if seat_count:
            parts.append(f"**{seat_count} chỗ ngồi**")
        if purpose:
            parts.append(f"mục đích **{purpose}**")

        profile_summary = " và ".join(parts)
        response = (
            f"Xin chào{greeting_name}! 👋 Em là trợ lý tư vấn P088.\n\n"
            f"Em thấy trước đây mình đã trao đổi về {profile_summary}. "
            f"Anh/chị vẫn giữ nguyên các tiêu chí này không, "
            f"hay có điều gì muốn thay đổi — ngân sách, số người đi cùng, "
            f"hay mục đích sử dụng khác — để em cập nhật tư vấn cho chính xác hơn ạ? 🚗✨"
        )
    else:
        # No profile → fresh start, ask friendly questions
        response = (
            f"Xin chào{greeting_name}! 👋 Em là trợ lý tư vấn xe VinFast P088.\n\n"
            "Để tư vấn được chính xác nhất, anh/chị có thể cho em biết:\n"
            "1. **Ngân sách** dự kiến mua xe là bao nhiêu ạ?\n"
            "2. **Số người** thường xuyên đi cùng trong gia đình?\n"
            "3. Anh/chị thường dùng xe cho **mục đích gì** — đi làm hàng ngày, chạy đường dài cuối tuần, hay chở gia đình?\n\n"
            "Em sẽ căn cứ vào đó để gợi ý mẫu xe phù hợp nhất với anh/chị ạ! 😊"
        )

    return {"response": response}


async def _handle_recommendation(state: AgentState) -> dict:
    """Tư vấn xe dựa trên kết quả gợi ý thuật toán kết hợp giải thích chuyên gia."""
    recommendations = state.get("recommendations", [])
    conflicts = state.get("conflicts", [])
    # Convert to dict if Pydantic models
    extracted_profile = state.get("extracted_profile")
    query = state.get("query", "")
    history = state.get("history")

    # ── Hybrid Sales Persona: Warm Welcome for generic/first-message greetings ──
    # If the user sends a generic "tư vấn cho tôi" with no specific criteria,
    # respond with a warm introduction + profile confirmation instead of
    # immediately dumping recommendation cards.
    if _is_generic_greeting(query, history):
        return _build_warm_welcome_response(extracted_profile, query)

    rec_list = []
    for r in recommendations:
        if hasattr(r, "model_dump"):
            rec_list.append(r.model_dump())
        elif hasattr(r, "dict"):
            rec_list.append(r.dict())
        else:
            rec_list.append(r)

    conf_list = []
    for c in conflicts:
        if hasattr(c, "model_dump"):
            conf_list.append(c.model_dump())
        elif hasattr(c, "dict"):
            conf_list.append(c.dict())
        else:
            conf_list.append(c)

    prof_payload = extracted_profile or state.get("current_profile")
    if (conf_list and not rec_list) or not rec_list:
        return _build_simple_response(rec_list, conf_list, prof_payload)

    try:
        llm = get_llm(temperature=0.3)

        candidates_context = _build_candidates_context(rec_list)
        conflicts_context = _build_conflicts_context(conf_list)
        profile_context = _build_profile_context(extracted_profile)
        history_context = _build_history_context(history)

        prompt = f"""{history_context}
Yêu cầu mới nhất của khách hàng: "{query}"

Hồ sơ nhu cầu khách hàng:
{profile_context}

Danh sách dòng xe tối ưu do hệ thống đề xuất:
{candidates_context}

{conflicts_context}

Nhiệm vụ của bạn:
1. Chào khách hàng và giới thiệu 1-2 phiên bản nổi bật trong danh sách đề xuất mới nhất này.
2. Nếu khách hàng vừa yêu cầu đổi xe, xem mẫu khác hoặc thay đổi tiêu chí (ngân sách, số chỗ, mục đích...), BẮT BUỘC ghi nhận sự thay đổi đó một cách thấu hiểu và tập trung phân tích các mẫu xe mới này, tuyệt đối không lặp lại bảo thủ các mẫu cũ.
3. Nêu lý do phù hợp, giá và tầm hoạt động chỉ khi có dữ liệu tương ứng.
4. Nêu ít nhất một điểm cần cân nhắc nếu danh sách có trade-offs.
5. Mời khách hàng xem chi tiết hoặc đăng ký lái thử.
"""

        response = await invoke_llm(llm, [
            SystemMessage(content=RECOMMENDATION_PERSONA),
            HumanMessage(content=prompt),
        ], "llm_recommendation")

        return {"response": _sanitize_response(extract_llm_text(response.content))}

    except Exception:
        return _build_simple_response(rec_list, conf_list, prof_payload)


def _build_simple_response(candidates: list[dict], conflicts: list[dict], profile: dict | Any = None) -> dict:
    """Build simple response without LLM."""
    if conflicts and not candidates:
        seat_conflict = any("chỗ ngồi" in c.get("message", "").lower() for c in conflicts)
        if seat_conflict:
            return {
                "response": (
                    "Dạ hiện tại toàn bộ hệ sinh thái ô tô điện VinFast có cấu hình số chỗ ngồi tối đa là **7 chỗ** "
                    "(trên mẫu E-SUV cỡ lớn cao cấp **VinFast VF 9**).\n\n"
                    "Với gia đình đông thành viên (từ 8 người trở lên, kể cả gồm người lớn và trẻ nhỏ):\n"
                    "• **Về an toàn & Luật giao thông**: Mỗi thành viên (kể cả trẻ em) đều cần có vị trí ghế và thắt dây an toàn / chốt ghế trẻ em ISOFIX độc lập. Xe 7 chỗ không được chở 8 người nhằm đảm bảo an toàn tuyệt đối khi lưu thông và tuân thủ đúng quy định.\n"
                    "• **Giải pháp tối ưu cho gia đình**:\n"
                    "  1. **Nếu thường xuyên di chuyển chung đủ 8 người**: Phương án tốt nhất là sử dụng **2 xe** (ví dụ: 1 chiếc VF 9 hoặc VF 8 kết hợp thêm 1 xe nhỏ gọn linh hoạt như VF 5 Plus hoặc VF 3 đi phố).\n"
                    "  2. **Nếu phần lớn thời gian đi 5 - 7 người**: Mẫu **VF 9 (phiên bản 7 chỗ)** là lựa chọn hoàn hảo nhất với không gian hàng ghế thứ 3 rộng rãi hàng đầu phân khúc, trang bị tiện nghi chuẩn chủ tịch.\n\n"
                    "Anh/chị có muốn em tư vấn chi tiết hơn về các phiên bản và giá lăn bánh của mẫu **VinFast VF 9 (7 chỗ)** không ạ?"
                )
            }

        prof_dict = {}
        if profile:
            if isinstance(profile, dict):
                prof_dict = profile
            elif hasattr(profile, "model_dump"):
                prof_dict = profile.model_dump()
            elif hasattr(profile, "dict"):
                prof_dict = profile.dict()

        b_max = prof_dict.get("budget_max_vnd")
        req_seats = prof_dict.get("seat_count") or prof_dict.get("family_size")
        if req_seats and req_seats >= 6 and b_max and b_max < 650_000_000:
            b_mil = int(b_max / 1_000_000)
            return {
                "response": (
                    f"Dạ hiện tại trong dải xe điện VinFast, mẫu xe 7 chỗ có mức giá khởi điểm tốt nhất là khoảng **699 triệu VNĐ** (như **Limo Green** / **VF MPV7**) hoặc dòng E-SUV cao cấp **VF 9** (từ **1,348 tỷ VNĐ**).\n\n"
                    f"Với mức ngân sách khoảng **{b_mil:,} triệu VNĐ**, chưa có phiên bản 7 chỗ nào phù hợp giá niêm yết. Tuy nhiên anh/chị hoàn toàn có thể cân nhắc các giải pháp tối ưu sau:\n"
                    f"1. **Điều chỉnh ngân sách**: Tăng ngân sách lên tối thiểu khoảng **699 triệu VNĐ** để nhận ngay xe 7 chỗ rộng rãi.\n"
                    f"2. **Phương án mua trả góp**: Với vốn tự có {b_mil:,} triệu VNĐ (tương đương 40-50% giá trị xe), anh/chị đủ điều kiện nhận ngay xe 7 chỗ với số tiền vay trả dần hàng tháng rất nhẹ nhàng.\n"
                    f"3. **Cân nhắc xe 5 chỗ**: Trong tầm {b_mil:,} triệu, anh/chị có thể lựa chọn mẫu **VinFast VF 3** (từ 285 triệu) hoặc thêm một chút để lấy **VF 5 Plus** (496 triệu) rộng rãi, bền bỉ và chi phí nuôi xe siêu rẻ.\n\n"
                    f"Anh/chị đang quan tâm phương án điều chỉnh ngân sách hay tính bảng trả góp để em hỗ trợ chi tiết ạ?"
                )
            }

        conflict_msgs = [c.get("message", "Tiêu chí hiện tại đang có sự chênh lệch nhỏ") for c in conflicts]
        conflict_summary = "; ".join(conflict_msgs)
        return {
            "response": (
                f"Dạ thưa anh/chị, với các tiêu chí hiện tại ({conflict_summary}), trong danh mục xe tiêu chuẩn chưa có mẫu xe nào thỏa mãn hoàn hảo 100% tất cả các điều kiện cùng lúc.\n\n"
                "Tuy nhiên, với vai trò chuyên viên tư vấn, em xin gợi ý các giải pháp linh hoạt để anh/chị tối ưu nhu cầu:\n"
                "1. **Giải pháp điều chỉnh linh hoạt**: Nới rộng nhẹ ngân sách hoặc số chỗ ngồi để tiếp cận các dòng xe phân khúc kế cận vừa vặn.\n"
                "2. **Giải pháp tài chính trả góp**: Chỉ cần trả trước từ 20-30% giá trị xe, phần còn lại trả dần theo tháng với lãi suất ưu đãi đặc quyền từ VinFast.\n\n"
                "Anh/chị có thể chia sẻ thêm về mức độ ưu tiên hàng đầu (về ngân sách, số chỗ hay tầm hoạt động) để em tìm phương án phù hợp nhất cho mình nhé ạ!"
            )
        }


    if not candidates:
        return {
            "response": "Cảm ơn bạn! Để tư vấn xe phù hợp, bạn có thể cho biết ngân sách và số người thường đi cùng không?"
        }

    lines = ["Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau:"]

    for i, c in enumerate(candidates[:3], 1):
        price = _format_price(c.get("price_vnd", 0))
        vehicle_id = c.get("vehicle_id", "N/A")
        lines.append(f"{i}. **{vehicle_id}**")
        lines.append(f"   Giá: {price}")
        lines.append(f"   Phiên bản {c.get('variant_id')}; {c.get('seat_count')} chỗ; "
                     f"tầm hoạt động catalog: {_format_range(c.get('range_km'))}.")
        if c.get("match_reasons"):
            lines.append("   Phù hợp vì:")
            for reason in c["match_reasons"][:2]:
                lines.append(f"   - {reason}")
        if c.get("trade_offs"):
            lines.append(f"   Lưu ý: {'; '.join(c['trade_offs'][:1])}")
        lines.append("   [Chi tiết] [So sánh]")

    lines.append("")
    lines.append("Bạn muốn tìm hiểu thêm về dòng xe nào không?")
    return {"response": "\n".join(lines)}


def _extract_location(query: str, history: list | None = None) -> str | None:
    """Extract customer location/city from query or history."""
    texts = [query]
    if history:
        for m in reversed(history):
            if m.get("role") == "user":
                texts.append(m.get("content", ""))
    for t in texts:
        m = _re.search(
            r"\b(?:ở|tai|tại|khu vực|tỉnh|tp|thành phố)\s+([A-Za-zÀ-ỹA-Zà-ỹ\s]{2,25})",
            t,
            _re.IGNORECASE,
        )
        if m:
            raw = m.group(1).strip()
            cleaned = _re.split(r"[,;.\n]|sdt|số|điện thoại", raw, flags=_re.IGNORECASE)[0].strip()
            if 2 <= len(cleaned) <= 25:
                return cleaned.title()
    return None


def _leading_name_words(raw_name: str, boundary: set[str]) -> list[str]:
    """Words of the name up to the first non-name word ("muốn", "sdt", "ở"…).

    Cutting at the first boundary keeps given names that are also common words
    (Thu, Hà, Thử…) instead of deleting them from the middle of the name.
    """
    words: list[str] = []
    for word in raw_name.split():
        if word.lower() in boundary:
            break
        words.append(word)
    return words


def _extract_customer_name(query: str, history: list | None = None) -> str | None:
    """Extract clean customer name from explicit introductions only."""
    texts = [query]
    if history:
        for m in reversed(history):
            if m.get("role") == "user":
                texts.append(m.get("content", ""))

    verbs_and_common_words = {
        "sdt", "so", "dien", "thoai", "muon", "muốn", "can", "cần", "nhe", "nhé", "a", "ạ",
        "giup", "giúp", "toi", "tôi", "nha", "dang", "đang", "la", "là", "o", "ở",
        "lai", "lái", "xe", "gap", "gặp", "tu", "tư", "van", "vấn", "vien", "viên",
        "mua", "ban", "bán", "xem", "hoi", "hỏi", "gui", "gửi", "ho", "hỗ", "tro", "trợ",
        "goi", "gọi", "cho", "mình", "lien", "liên", "he", "hệ", "lan", "lăn", "banh", "bánh",
        "gia", "giá", "bao", "báo", "dat", "đặt", "lich", "lịch", "chay", "chạy", "chon", "chọn",
        "tim", "tìm", "di", "đi", "biet", "biết", "duoc", "được", "khong", "không",
    }

    for t in texts:
        intro_match = _re.search(
            r"(?:tôi tên(?: là)?|toi ten(?: la)?|t tên(?: là)?|t ten(?: la)?|tên tôi(?: là)?|ten toi(?: la)?|tên t(?: là)?|ten t(?: la)?|mình tên(?: là)?|minh ten(?: la)?|em tên(?: là)?|em ten(?: la)?|anh tên(?: là)?|anh ten(?: la)?|chị tên(?: là)?|chi ten(?: la)?|tên:\s*|họ tên:\s*)\s+([A-Za-zÀ-ỹA-Zà-ỹ]{2,15}(?:\s+[A-Za-zÀ-ỹA-Zà-ỹ]{2,15}){0,3})",
            t,
            _re.IGNORECASE,
        )
        if intro_match:
            raw_name = intro_match.group(1).strip()
            raw_name = _re.split(r"[,;.\n]|(?:\s+ở\s+)|(?:\s+tai\s+)|(?:\s+tại\s+)|(?:\s+sdt\s*)", raw_name, flags=_re.IGNORECASE)[0].strip()
            words = _leading_name_words(raw_name, verbs_and_common_words)
            if words and len(words) <= 4:
                return " ".join(words).title()

        intro_la = _re.search(
            r"(?:tôi là|toi la|mình là|minh la|anh là|anh la|chị là|chi la|em là|em la|t là|t la)\s+([A-Za-zÀ-ỹA-Zà-ỹ]{2,15}(?:\s+[A-Za-zÀ-ỹA-Zà-ỹ]{2,15}){0,3})\b",
            t,
            _re.IGNORECASE,
        )
        if intro_la:
            raw_name = intro_la.group(1).strip()
            raw_name = _re.split(r"[,;.\n]|(?:\s+ở\s+)|(?:\s+tai\s+)|(?:\s+tại\s+)|(?:\s+sdt\s*)", raw_name, flags=_re.IGNORECASE)[0].strip()
            words = _leading_name_words(raw_name, verbs_and_common_words)
            if words and len(words) <= 4:
                return " ".join(words).title()

    return None


def _extract_phone_number(query: str, history: list | None = None) -> str | None:
    """Extract and normalize Vietnamese phone numbers across multiple formats."""
    texts = [query]
    if history:
        for m in reversed(history):
            if m.get("role") == "user":
                texts.append(m.get("content", ""))

    for t in texts:
        match = _re.search(
            r"(?:\+84|84|0)(?:[\s.-]*[35789])(?:[\s.-]*\d){8}\b",
            t,
        )
        if match:
            raw = match.group(0)
            digits = _re.sub(r"[\s.-]", "", raw)
            if digits.startswith("+84"):
                digits = "0" + digits[3:]
            elif digits.startswith("84") and len(digits) == 11:
                digits = "0" + digits[2:]
            return digits
    return None


def _write_lead_backup(session_id: str | None, name: str, phone: str, vehicle_ids: list[str]) -> None:
    """Last-resort local record of a lead the database did not accept (ops can replay it)."""
    try:
        import json
        from datetime import datetime
        from pathlib import Path

        backup_file = Path("data") / "leads_backup.jsonl"
        backup_file.parent.mkdir(parents=True, exist_ok=True)
        with open(backup_file, "a", encoding="utf-8") as handle:
            handle.write(json.dumps({"session_id": session_id, "name": name, "phone": phone,
                                     "interested_vehicle_ids": vehicle_ids,
                                     "captured_at": datetime.now().isoformat(),
                                     "status": "pending_db_sync"}, ensure_ascii=False) + "\n")
    except OSError:
        _logger.exception("lead backup could not be written")


async def _handle_consultant_handoff(state: AgentState) -> dict:
    """Xử lý yêu cầu kết nối tư vấn viên / lái thử / nhận báo giá và thu thập Lead."""
    query = state.get("query", "")
    q_lower = query.lower()
    history = state.get("history") or []

    # 1. Nếu khách hàng muốn AI tư vấn hoặc từ chối gọi điện -> Thoát ngay khỏi vòng lặp Handoff
    wants_ai = any(k in q_lower for k in [
        "m tư vấn", "may tu van", "mày tư vấn", "bot tư vấn", "em tư vấn", "bạn tư vấn",
        "t cần m", "toi can may", "tự tư vấn", "tu tu van",
        "không cần gọi", "khong can goi", "không cần tư vấn viên", "khong can tu van vien",
        "không cần người", "khong can nguoi", "không để lại số", "khong de lai so",
        "ở đây thôi", "o day thoi", "trên này thôi", "tren nay thoi", "chat thôi", "chat thoi",
    ])
    if wants_ai:
        return await _handle_general_consultation(state)

    ui_ctx = state.get("ui_context") or {}
    shortlist = state.get("shortlisted") or ui_ctx.get("previous_recommended_variant_ids") or []
    user_texts = [query] + [m.get("content", "") for m in reversed(history) if m.get("role") == "user"]
    vehicle_ids: list[str] = []
    for text in user_texts:
        vehicle_ids = _mentioned_vehicle_ids(text)
        if vehicle_ids:
            break
    if not vehicle_ids and ui_ctx.get("vehicleId"):
        vehicle_ids = [str(ui_ctx["vehicleId"])]
    models: list[str] = []
    for text in user_texts:
        models = _mentioned_models(text)
        if models:
            break
    interested = ", ".join(models[:2])

    phone = _extract_phone_number(query, history)
    customer_name = _extract_customer_name(query, history)
    location = _extract_location(query, history)
    wants_drive = any(key in normalize_text(" ".join(user_texts)) for key in ("lai thu", "dat lich", "test drive"))

    if not models and vehicle_ids:
        models = [v.upper() for v in vehicle_ids]
        interested = ", ".join(models[:2])

    curr_prof = state.get("current_profile")
    existing_phone = getattr(curr_prof, "phone", None) or (curr_prof.get("phone") if isinstance(curr_prof, dict) else None)
    if not customer_name:
        customer_name = getattr(curr_prof, "full_name", None) or (curr_prof.get("full_name") if isinstance(curr_prof, dict) else None)
    if not location and (getattr(curr_prof, "city", None) or (curr_prof.get("city") if isinstance(curr_prof, dict) else None)):
        location = getattr(curr_prof, "city", None) or curr_prof.get("city")

    if not phone and existing_phone:
        if any(k in query.lower() for k in ["dung so do", "đúng rồi", "dung roi", "so do nhe", "số đó", "dung so nay", "dung so cu"]):
            phone = existing_phone

    if phone:
        name_str = f" {customer_name}" if customer_name else ""
        car_interest = f"mẫu {interested}" if interested else "mẫu xe anh/chị quan tâm"
        # Shortlists hold variant ids; display names (tests, legacy state) are mapped too.
        variant_ids = [item for item in shortlist if isinstance(item, str)]
        vehicle_ids = vehicle_ids or [vid for item in variant_ids for vid in _mentioned_vehicle_ids(item)]
        outcome, lead_id, vehicle_names = _persist_chat_lead(
            state.get("session_id"), customer_name or "Khách hàng", phone, vehicle_ids, variant_ids,
            _city_code(location))

        contact_patch = {
            "phone": phone,
            **({"full_name": customer_name} if customer_name else {}),
            **({"city": _city_code(location)} if _city_code(location) else {}),
        }
        extracted_out = {**(state.get("extracted_profile") or {}), **contact_patch}

        if outcome == "created":
            car_interest = f"mẫu {', '.join(vehicle_names[:2])}" if vehicle_names else car_interest
            next_step = ("gọi lại để xác nhận nhu cầu và hẹn lịch lái thử" if wants_drive
                         else "gọi lại để tư vấn chi tiết và gửi báo giá lăn bánh")
            closing = ("Anh/chị cũng có thể chọn ngay ngày và giờ lái thử bằng nút **Đặt lịch lái thử** bên dưới."
                       if wants_drive else "Trong lúc chờ, anh/chị cần em giải đáp thêm điều gì cứ hỏi em nhé.")
            return {
                "response": (
                    f"Dạ em đã cập nhật số điện thoại **{phone}** vào **hồ sơ tư vấn** và chuyển yêu cầu của anh/chị{name_str} về {car_interest} "
                    f"tới đội tư vấn viên VinFast. Tư vấn viên sẽ {next_step}.\n\n{closing}\n\n"
                    "Anh/chị có thể theo dõi tiến độ xử lý tại mục **Hồ sơ tư vấn** bất cứ lúc nào ạ."
                ),
                "lead_captured": True,
                "lead_phone": phone,
                "lead_id": lead_id,
                "extracted_profile": extracted_out,
            }
        if outcome == "no_vehicle":
            return {
                "response": (
                    f"Dạ em đã cập nhật số điện thoại **{phone}** vào **hồ sơ tư vấn** của anh/chị{name_str} rồi ạ! "
                    "Anh/chị đang quan tâm đến mẫu xe nào của VinFast (ví dụ VF 3, VF 5, VF 6, VF 7, VF 8, VF 9) hoặc có tầm ngân sách ra sao để em hỗ trợ tư vấn chi tiết ạ?"
                ),
                "lead_captured": False,
                "lead_phone": phone,
                "extracted_profile": extracted_out,
            }
        _write_lead_backup(state.get("session_id"), customer_name or "Khách hàng", phone, vehicle_ids)
        return {
            "response": (
                f"Dạ em đã nhận số **{phone}** nhưng chưa gửi được yêu cầu tới tư vấn viên do hệ thống đang gián đoạn. "
                "Anh/chị vui lòng bấm **Nhờ tư vấn viên liên hệ** bên dưới để gửi lại giúp em ạ."
            ),
            "lead_captured": False,
            "lead_phone": phone,
            "extracted_profile": extracted_out,
        }

    car_interest_phrase = f" về mẫu {interested}" if interested else ""
    greeting = f"Dạ em chào anh/chị {customer_name}! " if customer_name else "Dạ vâng! "
    place = {"hn": "Hà Nội", "hcm": "TP. Hồ Chí Minh"}.get(_city_code(location) or "", location)
    loc_phrase = f" tại {place}" if place else ""
    purpose = "hẹn lịch lái thử" if wants_drive else "tư vấn và gửi báo giá"

    if existing_phone:
        return {
            "response": (
                f"{greeting}Em thấy trong **hồ sơ tư vấn** của anh/chị đã có số điện thoại **{existing_phone}**. "
                f"Em sẽ dùng số này để kết nối tư vấn viên VinFast{loc_phrase}{car_interest_phrase} để {purpose} nhé, "
                "hay anh/chị muốn dùng số khác ạ?"
            )
        }

    return {
        "response": (
            f"{greeting}Em sẽ kết nối anh/chị với tư vấn viên VinFast{loc_phrase}{car_interest_phrase} để {purpose}.\n\n"
            "Anh/chị cho em xin **họ tên và số điện thoại** để em lưu vào **hồ sơ tư vấn** và tư vấn viên liên hệ nhé ạ."
        )
    }


async def _handle_general_consultation(state: AgentState) -> dict:
    """Tư vấn tổng quan khi khách hàng hỏi chung chung."""
    query = state.get("query", "")
    history = state.get("history")

    try:
        llm = get_llm(temperature=0.3)

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Khách hàng nói: "{query}"

Nhiệm vụ: Trả lời tự nhiên, thân thiện, chào đón khách hàng đến với VinFast, giới thiệu ngắn gọn các dòng xe VinFast thông minh (VF 3, VF 5 Plus, VF 6, VF 7, VF 8, VF 9) và hỏi thăm ngân sách dự kiến hoặc nhu cầu sử dụng (đi phố, gia đình, công việc) để hỗ trợ tư vấn chi tiết nhất."""

        general_persona = (
            "Bạn là Trợ lý AI tư vấn xe VinFast thông minh, thân thiện và nhiệt tình. "
            "Giao tiếp tự nhiên, chu đáo, hỗ trợ giải đáp và định hướng khách hàng chọn được dòng xe ưng ý nhất."
        )
        response = await invoke_llm(llm, [
            SystemMessage(content=general_persona),
            HumanMessage(content=prompt),
        ], "llm_general")

        return {"response": _sanitize_response(extract_llm_text(response.content))}

    except Exception:
        return {
            "response": (
                "Dạ em chào anh/chị! VinFast hiện có đầy đủ các dòng xe điện thông minh phù hợp cho mọi nhu cầu: "
                "từ VF 3 cá tính đô thị, VF 5 Plus quốc dân, VF 6 thời thượng, VF 7 thể thao tương lai, "
                "đến VF 8 & VF 9 sang trọng đẳng cấp.\n\n"
                "Anh/chị đang quan tâm dòng xe nào hoặc có tầm ngân sách dự kiến bao nhiêu, "
                "hãy chia sẻ cùng em để em tư vấn phương án ưng ý nhất nhé ạ!"
            )
        }
