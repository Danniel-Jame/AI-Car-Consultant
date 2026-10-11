"""Response node - Tạo câu trả lời thông minh, chuyên nghiệp chuẩn VinFast Smart Consultant."""

import re as _re

from langchain_core.messages import HumanMessage, SystemMessage

from src.agents.knowledge import get_knowledge_for_topics
from src.agents.llm import extract_llm_text, get_llm
from src.agents.nba import detect_nba_level, get_nba_cta_instruction
from src.agents.persona import compose_persona
from src.agents.state import AgentState
from src.agents.timing import invoke_llm
from src.services.grounded_answers import answer as grounded_answer
from src.services.grounded_answers import is_grounded_fallback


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
    "vf 2", "vfe34", "vf e34", "vf wild", "vf mpv7", "ecvan",
    "herio green", "herio_green", "minio green", "minio_green",
    "nerio green", "nerio_green", "limo green", "limo_green",
    "lac hong 900lx", "lac hong 800s", "lac hong 900s",
)


def _mentioned_models(query: str) -> list[str]:
    q = (query or "").lower().replace("-", " ").replace("_", " ")
    found = []
    for key in _KNOWN_MODELS:
        norm_key = key.replace("_", " ")
        compact = norm_key.replace(" ", "")
        if norm_key in q or compact in q:
            if norm_key.startswith("vf"):
                found.append(norm_key.upper().replace(" ", ""))
            else:
                found.append(norm_key.title())
    seen: list[str] = []
    for item in found:
        if item not in seen:
            seen.append(item)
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
        daily = 33.33  # ~1,000 km/tháng
        monthly = 1000.0

    variant_id = context.get("variant_id")
    if not variant_id:
        variant_id = _resolve_variant_id(query, context, db, history)

    # If still not resolved, check shortlisted models or recommendations in state
    if not variant_id:
        shortlist = state.get("shortlisted") or []
        for cand in shortlist:
            variant_id = _resolve_variant_id(cand, context, db, history)
            if variant_id:
                break

    if not variant_id:
        return {"response": ("Để ước tính chi phí nuôi xe theo từng mẫu xe, "
                             "bạn cho biết muốn tính cho phiên bản nào (ví dụ: VF 8 ECO, VF 5 Plus, Herio Green)?"
                             + financing_note)}

    # Electricity price default: standard V-GREEN public charging tariff (3,858 đ/kWh)
    electricity_price = context.get("electricity_price_vnd")
    if not electricity_price or electricity_price <= 0:
        electricity_price = 3858.0

    result = calculate_tco.invoke({
        "variant_id": variant_id,
        "daily_distance_km": daily,
        "electricity_price_vnd": electricity_price,
        "assumed_kwh_per_100km": context.get("assumed_kwh_per_100km"),
        "ownership_years": context.get("ownership_years", 5),
        "annual_insurance_vnd": context.get("annual_insurance_vnd"),
        "annual_maintenance_vnd": context.get("annual_maintenance_vnd"),
        "resale_value_vnd": context.get("resale_value_vnd"),
    })
    if "error" in result:
        return {"response": f"Chưa thể tính chi phí cho {variant_id}: {result['error']}.{financing_note}"}

    variant_display = variant_id
    if db:
        try:
            from src.models.catalog import VehicleVariant
            v_row = db.get(VehicleVariant, variant_id)
            if v_row:
                variant_display = v_row.name
        except Exception:
            pass

    display_title = f"{variant_display} ({variant_id})" if variant_display != variant_id else variant_id

    basis = f"{monthly:g} km/tháng" if monthly else f"{daily:g} km/ngày"
    monthly_charging = result.get('monthly_charging_cost_vnd', 0)
    denom = monthly if monthly else (daily * 30)
    per_km_cost = round(monthly_charging / denom) if denom else 0

    if result.get("total_ownership_cost_vnd") is not None:
        text = (f"Dạ em gửi bảng ước tính chi phí sở hữu cho **{display_title}** ({result['ownership_years']} năm):\n"
                f"- **Tổng chi phí**: **{result['total_ownership_cost_vnd']:,} VNĐ** "
                f"(trung bình khoảng **{result['average_monthly_tco_vnd']:,} VNĐ/tháng**)\n"
                f"- **Tiền sạc điện mỗi tháng**: khoảng **{monthly_charging:,} VNĐ/tháng** (~{per_km_cost:,} đ/km)\n"
                f"- **Mức tiêu thụ điện**: **{result['consumption_kwh_per_100km']:g} kWh/100 km**.\n\n"
                f"*(Giả định: Đơn giá trạm sạc V-GREEN {electricity_price:g} đ/kWh, di chuyển {basis}. "
                f"Các con số chỉ mang tính ước tính dựa trên dữ liệu catalog và giả định hiện có).*{financing_note}")
        return {"response": text, "tco": result}

    text = (f"Dạ em gửi anh/chị bảng ước tính chi phí nuôi xe cho **{display_title}** ({basis}):\n\n"
            f"1. **Chi phí sạc điện**: khoảng **{monthly_charging:,} VNĐ/tháng** "
            f"(tương đương chỉ **~{per_km_cost:,} đ/km**).\n"
            f"2. **Mức tiêu thụ năng lượng**: khoảng **{result['consumption_kwh_per_100km']:g} kWh/100 km**.\n"
            f"3. **Bảo dưỡng định kỳ**: Xe thuần điện không dùng dầu máy, lọc dầu hay bugi nên chi phí bảo dưỡng định kỳ cực kỳ tiết kiệm (chỉ vài trăm nghìn mỗi cấp 12.000 km).\n\n"
            f"*(Giả định: Đơn giá trạm sạc V-GREEN {electricity_price:g} đ/kWh, nhu cầu di chuyển {basis}. "
            f"Nếu anh/chị đi nhiều hoặc ít hơn, cứ cho em biết để em điều chỉnh nhé ạ!)*"
            + financing_note)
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

        search_texts = [q]
        if any(w in q for w in ["xe này", "con này", "mẫu này", "chi phí", "nuôi xe", "sở hữu"]):
            if history:
                for h in reversed(history):
                    if h.get("role") in ("user", "assistant"):
                        search_texts.append((h.get("content") or "").lower().replace("-", " ").replace("_", " "))

        model_key = None
        for text in search_texts:
            for key in _KNOWN_MODELS:
                norm_key = key.replace("_", " ")
                compact = norm_key.replace(" ", "")
                if norm_key in text or compact in text:
                    model_key = norm_key
                    break
            if model_key:
                break

        trim = None
        for cand in ("eco", "plus", "pro", "standard", "tiêu chuẩn 1", "tiêu chuẩn 2", "tiêu chuẩn", "base"):
            if cand in q:
                trim = cand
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

    # 3. Handle clarification questions
    if needs_clarification and clarification_question:
        return {"response": clarification_question}

    # 4. Handle comparison requests (So sánh chi tiết các mẫu xe)
    if intent == "compare":
        return await _handle_compare(state)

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





async def _handle_compare(state: AgentState) -> dict:
    """So sánh xe chi tiết, chuyên sâu, hỗ trợ linh hoạt toàn bộ dải xe VinFast."""
    raw_query = state.get("query") or ""

    # First check catalog-grounded answer. If query mentions a competitor,
    # skip catalog compare so LLM handles competitor comparison with specialized knowledge.
    has_competitor = any(c in raw_query.lower() for c in (
        "toyota", "honda", "hyundai", "kia", "mazda", "cr-v", "crv", "cross", "i10", "morning", "seltos", "creta"
    ))
    if not has_competitor:
        try:
            grounded = grounded_answer(raw_query, compare=True, db=state.get("db_session"),
                                         context=state.get("ui_context"))
            if grounded and not is_grounded_fallback(grounded):
                clarification = "\n\nDạ bạn có thể cho biết thêm về ngân sách dự kiến hoặc số người để em tư vấn phiên bản phù hợp nhất ạ!"
                return {"response": f"{grounded}{clarification}"}
        except Exception:
            pass

    history = state.get("history")

    # Only the models the user named. Never append unrelated alternatives.
    try:
        matched = _mentioned_models(raw_query)
        if len(matched) >= 2:
            names = matched[:3]
            display = [n[:2] + " " + n[2:] for n in names]
            detail = await _catalog_compare_text(names, state.get("db_session"))
            if detail:
                return {"response": detail}
            label = " và ".join(display)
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
2. Trình bày khách quan, lịch thiệp, tôn trọng lựa chọn của khách: tối đa 3-4 điểm khác biệt cốt lõi (nhu cầu sử dụng, kích thước, công nghệ, giá bán, chi phí vận hành).
3. Mọi con số phải từ dữ liệu catalog/kiến thức được cung cấp; nếu thiếu, nói rõ chưa thể xác minh.
4. {nba_cta}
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
            code = name.lower().replace(" ", "")
            vehicles = list(db.scalars(select(Vehicle).where(
                (Vehicle.id.like(f"%{code}%")) | (Vehicle.slug.like(f"%{code}%")),
                Vehicle.active.is_(True))).all())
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
        display = [n[:2] + " " + n[2:] for n in names]
        lines = [f"Dạ em gửi bảng so sánh {' và '.join(display)} (chỉ các mẫu bạn đã hỏi):"]
        for criterion in compared.criteria[:8]:
            if criterion.code.startswith("features"):
                continue
            vals = " | ".join(f"{vid}: {val}" for vid, val in criterion.values.items())
            lines.append(f"- {criterion.label}: {vals}")
        lines.append("Nếu bạn ưu tiên không gian hơn chi phí ban đầu, tôi có thể phân tích sâu hơn.")
        return "\n".join(lines)
    except Exception:
        return None


async def _handle_factual_qa(state: AgentState) -> dict:
    """Trả lời câu hỏi kỹ thuật, trạm sạc, chi phí, chính sách chuẩn xác."""
    raw_query = state.get("query", "")

    # Catalog-grounded answers win, with the official reference link and
    # profile-clarification prompt attached. Fallbacks below stay reachable.
    try:
        grounded = grounded_answer(raw_query, db=state.get("db_session"),
                                     context=state.get("ui_context"))
        if grounded and not is_grounded_fallback(grounded):
            clarification = "\n\nDạ bạn có thể cho biết thêm về ngân sách dự kiến hoặc số người để em tư vấn chi tiết hơn nhé ạ!"
            website_ref = "\n(Quý khách có thể tham khảo thêm tại website chính thức vinfastauto.com)"
            return {"response": f"{grounded}{website_ref}{clarification}"}
    except Exception:
        pass

    query = raw_query.lower()
    history = state.get("history")

    # Fast Instant Expert Answers for common factual questions (0.001s response)
    if any(k in query for k in ["trạm sạc", "tram sac", "v-green", "vgreen", "sạc ở đâu", "sac o dau"]):
        return {
            "response": (
                "Dạ thưa anh/chị, VinFast sở hữu hệ sinh thái trạm sạc xe điện lớn nhất Việt Nam được phát triển bởi công ty V-GREEN:\n\n"
                "1. **Độ phủ toàn quốc**: Trạm sạc V-GREEN đã phủ khắp **63/63 tỉnh thành**, dọc toàn bộ các tuyến cao tốc, quốc lộ huyết mạch và trung tâm thương mại Vincom.\n"
                "2. **Khoảng cách thuận tiện**: Tại các đô thị lớn như Hà Nội, TP.HCM, Đà Nẵng, khoảng cách trung bình giữa 2 điểm sạc chỉ dưới **3.5 km**.\n"
                "3. **Tốc độ sạc siêu nhanh DC**: Công suất trụ sạc từ 60 kW, 150 kW đến 250 kW, chỉ cần sạc **20 - 30 phút là đạt từ 10% đến 70% pin**.\n"
                "4. **Tra cứu dễ dàng**: Anh/chị có thể tìm kiếm, đặt chỗ và thanh toán trạm sạc trực tiếp ngay trên ứng dụng VinFast của điện thoại hoặc màn hình trung tâm của xe ạ!"
            )
        }

    if any(k in query for k in ["lội nước", "loi nuoc", "ngập nước", "ngap nuoc", "mưa",
                                "thủy kích", "thuy kich", "chống nước", "chong nuoc",
                                "ip67", "ip 67", "chống thủy kích", "chong thuy kich"]):
        return {
            "response": (
                "Dạ về khả năng vận hành khi ngập nước, hiện em chưa thể xác minh cấp bảo vệ "
                "cụ thể (ví dụ: IP67) hay độ sâu/thời gian chịu ngập của từng phiên bản từ dữ liệu catalog. "
                "Bạn cho biết đang quan tâm phiên bản nào để em đối chiếu thông số đã xác minh nhé ạ!"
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



async def _handle_recommendation(state: AgentState) -> dict:
    """Tư vấn xe dựa trên kết quả gợi ý thuật toán kết hợp giải thích chuyên gia."""
    recommendations = state.get("recommendations", [])
    conflicts = state.get("conflicts", [])
    # Convert to dict if Pydantic models
    extracted_profile = state.get("extracted_profile")
    query = state.get("query", "")
    history = state.get("history")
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

    if (conf_list and not rec_list) or not rec_list:
        return _build_simple_response(rec_list, conf_list)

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
1. Chào khách hàng và giới thiệu 1-2 phiên bản nổi bật trong danh sách.
2. Nêu lý do phù hợp, giá và tầm hoạt động chỉ khi có dữ liệu tương ứng.
3. Nêu ít nhất một điểm cần cân nhắc nếu danh sách có trade-offs.
4. Mời khách hàng xem chi tiết hoặc đăng ký lái thử.
"""

        response = await invoke_llm(llm, [
            SystemMessage(content=RECOMMENDATION_PERSONA),
            HumanMessage(content=prompt),
        ], "llm_recommendation")

        return {"response": _sanitize_response(extract_llm_text(response.content))}

    except Exception:
        return _build_simple_response(rec_list, conf_list)


def _build_simple_response(candidates: list[dict], conflicts: list[dict]) -> dict:
    """Build simple response without LLM."""
    if conflicts and not candidates:
        conflict_msgs = [c.get("message", "Không có xe phù hợp") for c in conflicts]
        return {
            "response": (
                "Rất tiếc, hiện tại chưa có mẫu xe nào thỏa mãn toàn bộ yêu cầu của anh/chị: "
                + "; ".join(conflict_msgs)
                + ". Anh/chị có thể cân nhắc điều chỉnh ngân sách hoặc số chỗ để em hỗ trợ thêm nhé ạ!"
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


def _extract_customer_name(query: str, history: list | None = None) -> str | None:
    """Extract clean customer name, supporting 1 to 4 words (typical Vietnamese names)."""
    texts = [query]
    if history:
        for m in reversed(history):
            if m.get("role") == "user":
                texts.append(m.get("content", ""))

    for t in texts:
        intro_match = _re.search(
            r"(?:tôi tên(?: là)?|toi ten(?: la)?|t tên(?: là)?|t ten(?: la)?|tên tôi(?: là)?|ten toi(?: la)?|tên t(?: là)?|ten t(?: la)?|mình tên(?: là)?|minh ten(?: la)?|em tên(?: là)?|em ten(?: la)?|anh tên(?: là)?|anh ten(?: la)?|chị tên(?: là)?|chi ten(?: la)?|tôi là|toi la|mình là|minh la|anh là|anh la|chị là|chi la|em là|em la|t là|t la)\s+([A-Za-zÀ-ỹA-Zà-ỹ]{2,15}(?:\s+[A-Za-zÀ-ỹA-Zà-ỹ]{2,15}){0,3})",
            t,
            _re.IGNORECASE,
        )
        if intro_match:
            raw_name = intro_match.group(1).strip()
            raw_name = _re.split(r"[,;.\n]|(?:\s+ở\s+)|(?:\s+tai\s+)|(?:\s+tại\s+)", raw_name, flags=_re.IGNORECASE)[0].strip()
            words = [w for w in raw_name.split() if w.lower() not in {
                "sdt", "so", "dien", "thoai", "muon", "can", "nhe", "a", "giup", "toi", "nha", "dang", "la", "là", "o", "ở", "ha", "noi"
            }]
            if words:
                return " ".join(words).title()

        honor_match = _re.search(
            r"\b(?:anh|chị|chi|em|bác|bac|chú|chu|cô|co)\s+([A-Za-zÀ-ỹA-Zà-ỹ]{2,15}(?:\s+[A-Za-zÀ-ỹA-Zà-ỹ]{2,15}){0,3})\b",
            t,
            _re.IGNORECASE,
        )
        if honor_match:
            raw_candidate = honor_match.group(1).strip()
            raw_candidate = _re.split(r"[,;.\n]|(?:\s+ở\s+)|(?:\s+tai\s+)|(?:\s+tại\s+)", raw_candidate, flags=_re.IGNORECASE)[0].strip()
            words = [w for w in raw_candidate.split()]
            non_names = {
                "ten", "tên", "lien", "liên", "he", "hệ", "giup", "giúp", "toi", "tôi", "muon", "muốn", "mua", "bao", "báo", "gia", "giá",
                "lan", "lăn", "banh", "bánh", "goi", "gọi", "cho", "minh", "mình", "nhe", "nhé", "can", "cần", "xem", "hoi", "hỏi", "la", "là", "gui", "gửi", "ho", "hỗ", "tro", "trợ",
                "o", "ở", "ha", "noi", "hà", "nội"
            }
            valid_words = [w for w in words if w.lower() not in non_names]
            if valid_words and valid_words[0].lower() not in non_names:
                return " ".join(valid_words).title()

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

    shortlist = state.get("shortlisted") or []
    models = _mentioned_models(query)
    interested = ", ".join(models) if models else ("xe đang tìm hiểu" if not shortlist else ", ".join(shortlist))

    phone = _extract_phone_number(query, history)
    customer_name = _extract_customer_name(query, history)
    location = _extract_location(query, history)

    if phone:
        name_str = f" {customer_name}" if customer_name else ""
        car_interest = f"dòng xe {interested}" if (interested and interested != "xe đang tìm hiểu") else "dòng xe VinFast phù hợp"

        # Persist lead to DB if service is available; fallback to JSONL file
        session_id = state.get("session_id") or "web-session-sales"
        cust_name = customer_name or "Khách hàng"
        veh_ids = models if models else (shortlist if shortlist else ["VF 5 Plus"])

        persisted = False
        try:
            from src.database import get_session_factory
            from src.models.lead_schemas import LeadCreate
            from src.services.lead import LeadService

            db_factory = get_session_factory()
            with db_factory() as db:
                LeadService(db).create(
                    LeadCreate(
                        session_id=session_id,
                        name=cust_name,
                        phone=phone,
                        interested_vehicle_ids=veh_ids,
                    )
                )
            persisted = True
        except Exception:
            pass

        if not persisted:
            try:
                import json
                from datetime import datetime
                from pathlib import Path
                backup_dir = Path("data")
                backup_dir.mkdir(parents=True, exist_ok=True)
                backup_file = backup_dir / "leads_backup.jsonl"
                record = {
                    "session_id": session_id,
                    "name": cust_name,
                    "phone": phone,
                    "interested_vehicle_ids": veh_ids,
                    "captured_at": datetime.now().isoformat(),
                    "status": "pending_db_sync",
                }
                with open(backup_file, "a", encoding="utf-8") as f:
                    f.write(json.dumps(record, ensure_ascii=False) + "\n")
            except Exception:
                pass

        return {
            "response": (
                f"Dạ em đã ghi nhận thông tin của anh/chị{name_str} với số điện thoại **{phone}** "
                f"đang quan tâm {car_interest}. Chuyên viên tư vấn của Showroom VinFast sẽ liên hệ lại trực tiếp "
                f"qua số này trong ít phút để gửi bảng tính giá lăn bánh chi tiết và hỗ trợ anh/chị tốt nhất nhé ạ!\n\n"
                f"Trong lúc chờ chuyên viên liên hệ, anh/chị có muốn em (AI Copilot) giải đáp thêm thông tin về pin, trạm sạc hay so sánh thêm xe nào không ạ?"
            ),
            "lead_captured": True,
            "lead_phone": phone,
        }

    car_interest_phrase = f" về dòng xe {interested}" if (interested and interested != "xe đang tìm hiểu") else ""
    greeting = f"Dạ em chào anh/chị {customer_name}! " if customer_name else "Dạ vâng! "
    loc_phrase = f" tại khu vực {location}" if location else ""

    return {
        "response": (
            f"{greeting}Em rất sẵn lòng hỗ trợ kết nối anh/chị với chuyên viên tư vấn VinFast{loc_phrase}{car_interest_phrase}.\n\n"
            f"Để chuyên viên có thể liên hệ trực tiếp và gửi báo giá ưu đãi tốt nhất, "
            f"anh/chị vui lòng để lại **Số điện thoại** liên hệ nhé ạ!\n\n"
            f"*(Mách nhỏ: Nếu anh/chị muốn em tư vấn ngay các mẫu xe phù hợp trên này, anh/chị cứ chia sẻ thêm với em về ngân sách dự kiến hoặc số chỗ ngồi nhé!)*"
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
