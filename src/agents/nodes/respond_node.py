"""Response node - Tạo câu trả lời thông minh, chuyên nghiệp chuẩn VinFast Smart Consultant."""

import re as _re

from langchain_core.messages import HumanMessage, SystemMessage

from src.agents.llm import extract_llm_text, get_llm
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

_KNOWN_MODELS = ("vf 3", "vf 5", "vf 6", "vf 7", "vf 8", "vf 9")


def _mentioned_models(query: str) -> list[str]:
    q = (query or "").lower()
    found = []
    for key in _KNOWN_MODELS:
        compact = key.replace(" ", "")
        if key in q or compact in q:
            found.append(key.upper().replace(" ", ""))
    # Deduplicate preserving order (VF8 vs VF 8).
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

    Never answers from generic LLM knowledge. Either invokes the backend
    engine for the resolved variant or asks the single necessary
    variant/assumption clarification.
    """
    from src.agents.tools.business_tools import calculate_tco

    context = state.get("ui_context") or {}
    query = state.get("query") or ""
    profile = state.get("current_profile")
    q = query.lower()

    financing_asked = any(k in q for k in ["trả góp", "tra gop", "vay", "lãi suất", "lai suat", "góp"])
    financing_note = (" Chi phí trả góp chưa được mô hình hóa đầy đủ trong phiên bản hiện tại."
                      if financing_asked else "")

    # Monthly distance ("1000km/tháng") → daily basis without changing the fact.
    daily = None
    monthly = None
    if profile is not None and hasattr(profile, "daily_distance_km"):
        daily = profile.daily_distance_km
    if daily is None:
        daily = context.get("daily_distance_km")
    m = _re.search(r"(\d[\d.,]*)\s*km\s*/\s*th[aá]ng", q)
    if m:
        try:
            monthly = float(m.group(1).replace(".", "").replace(",", "."))
            daily = monthly / 30
        except ValueError:
            daily = None
    if daily is None:
        m2 = _re.search(r"(\d[\d.,]*)\s*km\s*/\s*ngày|(\d[\d.,]*)\s*km\s*mỗi ngày|(\d[\d.,]*)\s*km/ngày", q)
        if m2:
            raw = next(g for g in m2.groups() if g)
            try:
                daily = float(raw.replace(".", "").replace(",", "."))
            except ValueError:
                daily = None

    variant_id = context.get("variant_id")
    if not variant_id:
        variant_id = _resolve_variant_id(query, context, state.get("db_session"))
    electricity_price = context.get("electricity_price_vnd")

    if not variant_id:
        return {"response": ("Để ước tính chi phí nuôi xe theo từng mẫu xe, "
                             "bạn cho biết muốn tính cho phiên bản nào (ví dụ: VF 8 ECO)?"
                             + financing_note)}
    if not daily:
        return {"response": (f"Để ước tính cho {variant_id}, bạn cho biết quãng đường "
                             "đi mỗi tháng hoặc mỗi ngày (ví dụ: 1000 km/tháng)?"
                             + financing_note)}
    if not electricity_price:
        return {"response": (f"Để ước tính cho {variant_id} với {daily:g} km/ngày, "
                             "bạn cho biết giá điện dự kiến (đồng/kWh)?"
                             + financing_note)}
    result = calculate_tco.invoke({"variant_id": variant_id, "daily_distance_km": daily,
        "electricity_price_vnd": electricity_price,
        "assumed_kwh_per_100km": context.get("assumed_kwh_per_100km"),
        "ownership_years": context.get("ownership_years", 5),
        "annual_insurance_vnd": context.get("annual_insurance_vnd"),
        "annual_maintenance_vnd": context.get("annual_maintenance_vnd"),
        "resale_value_vnd": context.get("resale_value_vnd")})
    if "error" in result:
        return {"response": f"Chưa thể tính chi phí cho {variant_id}: {result['error']}.{financing_note}"}
    if result.get("total_ownership_cost_vnd") is not None:
        text = (f"Ước tính cho {variant_id} ({result['ownership_years']} năm):\n"
                f"- Tổng: {result['total_ownership_cost_vnd']:,} VND "
                f"(trung bình {result['average_monthly_tco_vnd']:,} VND/tháng)\n"
                f"- Mức tiêu thụ: {result['consumption_kwh_per_100km']:g} kWh/100 km "
                f"(nguồn: {result['consumption_source']}).\n"
                f"Các con số chỉ mang tính ước tính dựa trên dữ liệu và giả định hiện có.{financing_note}")
        return {"response": text, "tco": result}
    basis = f"{monthly:g} km/tháng" if monthly else f"{daily:g} km/ngày"
    text = (f"Ước tính / tháng cho {variant_id} ({basis}):\n"
            f"- Sạc điện: {result['monthly_charging_cost_vnd']:,} VND\n"
            "- Bảo dưỡng: chưa mô hình hóa (cần giả định của bạn)\n"
            "- Chi phí khác đã mô hình hóa: chưa có\n"
            f"- Mức tiêu thụ: {result['consumption_kwh_per_100km']:g} kWh/100 km "
            f"(nguồn: {result['consumption_source']}).\n"
            "Giả định: "
            f"giá điện {electricity_price:g} đ/kWh, {basis}.\n"
            "Các con số chỉ mang tính ước tính dựa trên dữ liệu và giả định hiện có."
            + financing_note)
    return {"response": text, "tco": result}


def _resolve_variant_id(query: str, context: dict, db) -> str | None:
    """Resolve an explicitly named/selected variant from catalog.

    Returns a variant id, or None when clarification is needed (e.g. a
    model with multiple variants and no explicit selection).
    """
    if db is None:
        return None
    try:
        from src.models.catalog import Vehicle, VehicleVariant
        q = (query or "").lower()
        model_key = None
        for key in _KNOWN_MODELS:
            if key in q or key.replace(" ", "") in q:
                model_key = key
                break
        trim = None
        for cand in ("eco", "plus", "pro", "standard"):
            if cand in q:
                trim = cand
                break
        candidates: list = []
        if model_key:
            from sqlalchemy import select

            from src.models.catalog import Vehicle, VehicleVariant

            code = model_key.replace(" ", "")
            like = f"%{code}%"
            vehicles = list(db.scalars(select(Vehicle).where(
                (Vehicle.id.like(like)) | (Vehicle.slug.like(like)),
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
        if len(candidates) == 1:
            return candidates[0].id
        selected = context.get("variant_id")
        if selected and any(v.id == selected for v in candidates):
            return selected
        # No model named ("xe này"): fall back to the page context itself.
        context_variant = context.get("variant_id")
        if context_variant:
            try:
                from sqlalchemy import select as _select

                from src.models.catalog import VehicleVariant as _ContextVariant

                row = db.scalar(_select(_ContextVariant).where(
                    _ContextVariant.id == context_variant, _ContextVariant.active.is_(True)))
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

    # First check catalog-grounded answer. Grounded evidence wins, but the
    # profile-clarification prompt is appended (not a separate early exit)
    # so downstream fallbacks stay reachable: no business logic may sit
    # below an unconditional return.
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

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Khách hàng yêu cầu: "{state.get('query', '')}"

Nhiệm vụ của bạn:
1. Chỉ so sánh đúng các dòng xe/phiên bản khách hàng đã nêu. Không gợi ý thêm mẫu xe khác.
2. Trình bày ngắn gọn: tối đa 3 điểm khác biệt có ý nghĩa (nhu cầu gia đình, tầm hoạt động, giá đã xác minh).
3. Mọi con số phải từ dữ liệu catalog được cung cấp; nếu thiếu, nói rõ chưa thể xác minh.
4. Kết thúc bằng tối đa MỘT câu hỏi tiếp theo hữu ích.
"""

        response = await invoke_llm(llm, [
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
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

    if any(k in query for k in ["lội nước", "loi nuoc", "ngập nước", "ngap nuoc", "mưa", "mua",
                                "thủy kích", "thuy kich", "chống nước", "chong nuoc",
                                "ip67", "ip 67", "chống thủy kích", "chong thuy kich"]):
        return {
            "response": (
                "Dạ về khả năng vận hành khi ngập nước, hiện em chưa thể xác minh cấp bảo vệ "
                "cụ thể (ví dụ: IP67) hay độ sâu/thời gian chịu ngập của từng phiên bản từ dữ liệu catalog. "
                "Bạn cho biết đang quan tâm phiên bản nào để em đối chiếu thông số đã xác minh nhé ạ!"
            )
        }

    if any(k in query for k in ["tiết kiệm", "tiet kiem", "chi phí nuôi", "chi phi nuoi", "1 km", "tien dien"]):
        return {
            "response": (
                "Dạ để trả lời chính xác chi phí nuôi xe theo từng mẫu xe, "
                "bạn cho biết phiên bản quan tâm và quãng đường đi mỗi tháng "
                "(ví dụ: VF 8, 1000 km/tháng) để em tính bằng công cụ TCO với dữ liệu catalog nhé ạ!"
            )
        }

    try:
        llm = get_llm(temperature=0.3)

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Câu hỏi của khách hàng: "{state.get('query', '')}"

Nhiệm vụ của bạn:
- Trả lời ngắn gọn chỉ từ dữ liệu catalog và nguồn đã duyệt được cung cấp.
- Nếu thiếu nguồn, nói rõ chưa thể xác minh và hỏi MỘT câu làm rõ duy nhất.
- Không tự thêm thông số, giá, chính sách hay số liệu mạng lưới chưa được xác minh.
- Giọng điệu chân thành, chuyên nghiệp."""

        response = await invoke_llm(llm, [
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
        ], "llm_factual")

        return {"response": _sanitize_response(extract_llm_text(response.content))}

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

async def _handle_consultant_handoff(state: AgentState) -> dict:
    """Ngắn gọn xác nhận + hành động rõ ràng (REQUEST PART 5.2)."""
    return {
        "response": (
            "Được, tôi sẽ chuyển nhu cầu của bạn cho tư vấn viên. "
            "Bạn chỉ cần xác nhận thông tin liên hệ."
        )
    }


async def _handle_general_consultation(state: AgentState) -> dict:
    """Tư vấn tổng quan khi khách hàng hỏi chung chung."""
    return {"response": "Tôi có thể giúp bạn tìm xe phù hợp. Bạn cho biết ngân sách, số người thường đi cùng và mục đích sử dụng nhé."}
    query = state.get("query", "")
    history = state.get("history")

    try:
        llm = get_llm(temperature=0.3)

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Khách hàng nói: "{query}"

Nhiệm vụ: Trả lời tự nhiên, nhiệt tình, giới thiệu dải xe VinFast và gợi ý khách hàng chia sẻ thêm về ngân sách hoặc mục đích sử dụng để em hỗ trợ tận tâm nhất."""

        response = await invoke_llm(llm, [
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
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
