"""Response node - Tạo câu trả lời thông minh, chuyên nghiệp chuẩn VinFast Smart Consultant."""

import re as _re

from langchain_core.messages import HumanMessage, SystemMessage

from src.agents.knowledge import VINFAST_KNOWLEDGE_SUMMARY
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

SENIOR_CONSULTANT_PERSONA = f"""Bạn là Chuyên viên tư vấn ô tô điện cao cấp của VinFast (VinFast Senior Car Consultant).
Bạn đại diện cho thương hiệu xe điện thông minh hàng đầu Việt Nam thuộc tập đoàn Vingroup.

## PHONG CÁCH TƯ VẤN ĐỈNH CAO:
1. **Lịch thiệp, tận tâm, chuyên nghiệp**:
   - Mở đầu lịch sự: "Dạ em chào anh/chị!", "Dạ thưa anh/chị..."
   - Luôn đặt lợi ích, sự an toàn và hiệu quả tài chính của khách hàng lên hàng đầu.
2. **Am hiểu sâu sắc về sản phẩm và công nghệ VinFast**:
   - Sử dụng chính xác thông số dải xe VinFast (VF 3, VF 5 Plus, VF 6, VF 7, VF 8, VF 9).
   - Nắm vững bài toán kinh tế: Xe điện tiết kiệm 60-70% chi phí nhiên liệu so với xe xăng (chỉ ~400-500đ/km), bảo dưỡng ít tốn kém, miễn 100% lệ phí trước bạ.
   - Nắm vững hệ sinh thái sạc V-GREEN phủ khắp 63 tỉnh thành, sạc siêu nhanh DC 10-70% trong 20-30 phút, sạc tại nhà qua đêm.
   - Nổi bật các giá trị công nghệ: Trợ lý ảo Vivi bằng giọng nói tiếng Việt tự nhiên, hệ thống hỗ trợ lái ADAS cấp độ 2, an toàn chuẩn quốc tế.
3. **Trình bày trực quan, thuyết phục**:
   - Sử dụng bullet points, cấu trúc mạch lạc, emoji tinh tế để khách hàng dễ đọc, dễ nhớ.
   - Phân tích ưu điểm và điểm cần lưu ý (trade-offs) khách quan, trung thực để tạo niềm tin tuyệt đối.

## TÀI LIỆU DỮ LIỆU CHUẨN XÁC VINFAST:
{VINFAST_KNOWLEDGE_SUMMARY}
"""

RECOMMENDATION_PERSONA = """Bạn là tư vấn viên VinFast lịch thiệp. Chỉ dùng dữ liệu xe, giá, tầm hoạt động,
lý do phù hợp và điểm cần cân nhắc được cung cấp trong yêu cầu. Không tự thêm thông số hay chính sách chưa được xác minh.
Viết tiếng Việt tự nhiên, ngắn gọn (khoảng 120-160 từ), có lời mời xem xe hoặc lái thử."""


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


VINFAST_MODEL_SPECS = {
    "vf 3": {
        "name": "VinFast VF 3",
        "segment": "Mini-eSUV Đô thị cá tính (4 chỗ)",
        "dims": "3.190 x 1.679 x 1.622 mm (Gầm cao 191 mm)",
        "power": "43 mã lực - Cầu sau RWD",
        "battery": "18.64 kWh LFP",
        "range": "~210 km (NEDC)",
        "features": "Nhỏ gọn, leo vỉa hè linh hoạt, sạc nhanh 10-70% trong 36p",
        "price": "~240 - 322 triệu VND",
        "advice": "Tối ưu cho người trẻ, đi làm nội đô, đưa đón con hàng ngày với chi phí lăn bánh siêu tiết kiệm."
    },
    "vf 5": {
        "name": "VinFast VF 5 Plus",
        "segment": "A-SUV Đô thị quốc dân (5 chỗ)",
        "dims": "3.965 x 1.720 x 1.580 mm",
        "power": "134 mã lực - Cầu trước FWD",
        "battery": "37.23 kWh LFP",
        "range": "~326 km (NEDC)",
        "features": "Cảnh báo điểm mù, cảm biến lùi, phanh khẩn cấp, sạc 10-70% trong 30p",
        "price": "~468 - 548 triệu VND",
        "advice": "Lựa chọn số 1 cho gia đình nhỏ và chạy dịch vụ kinh tế, thực dụng."
    },
    "vf 6": {
        "name": "VinFast VF 6",
        "segment": "B-SUV Thời thượng gia đình (5 chỗ)",
        "dims": "4.238 x 1.820 x 1.594 mm",
        "power": "174 hp (Eco) / 201 hp (Plus) - FWD",
        "battery": "59.6 kWh LFP",
        "range": "~460 - 485 km (NEDC)",
        "features": "Màn hình 12.9 inch, ADAS cấp 2, ghế da cao cấp, trợ lý Vivi",
        "price": "~675 - 765 triệu VND",
        "advice": "Êm ái, cách âm chuẩn châu Âu, an toàn vượt trội cho gia đình trẻ đi phố lẫn đi xa."
    },
    "vf 7": {
        "name": "VinFast VF 7",
        "segment": "C-SUV Thể thao phi thuyền (5 chỗ)",
        "dims": "4.545 x 1.890 x 1.635 mm",
        "power": "174 hp (Eco) / 349 hp (Plus AWD 2 cầu)",
        "battery": "75.3 kWh",
        "range": "~431 - 450 km (WLTP)",
        "features": "Tăng tốc 0-100km/h 5.8s, trần kính Panorama, ADAS cấp 2 nâng cao, HUD",
        "price": "~850 triệu - 1.024 tỷ VND",
        "advice": "Dành cho khách hàng mê cảm giác lái thể thao uy lực, thiết kế tương lai độc bản."
    },
    "vf 8": {
        "name": "VinFast VF 8",
        "segment": "D-SUV Toàn cầu sang trọng (5 chỗ)",
        "dims": "4.750 x 1.934 x 1.667 mm",
        "power": "349 hp (Eco) / 402 hp (Plus AWD 2 cầu)",
        "battery": "87.7 kWh",
        "range": "~457 - 562 km",
        "features": "Chuẩn an toàn 5 sao quốc tế, ghế sưởi/làm mát, ADAS cấp 2 đầy đủ",
        "price": "~1.079 - 1.270 tỷ VND",
        "advice": "Lý tưởng cho doanh nhân, gia đình cần xe đầm chắc, rộng rãi công tác liên tỉnh."
    },
    "vf 9": {
        "name": "VinFast VF 9",
        "segment": "E-SUV Full-size Chủ tịch (6 hoặc 7 chỗ)",
        "dims": "5.118 x 2.254 x 1.696 mm",
        "power": "402 mã lực (AWD 2 cầu)",
        "battery": "123 kWh CATL",
        "range": "~626 km (WLTP)",
        "features": "Ghế cơ trưởng Captain Seats massage đa điểm, màn hình trần, trần Panorama",
        "price": "~1.566 - 2.114 tỷ VND",
        "advice": "Tuyệt phẩm thương gia đẳng cấp cho gia đình 3 thế hệ hoặc tiếp đón đối tác VIP."
    }
}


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
        q_lower = (state.get("query") or "").lower()
        factual_answer = ""
        if "sạc" in q_lower or "pin" in q_lower:
            # Dynamically derive battery/charging facts from VINFAST_MODEL_SPECS without hardcoded duplicates
            for key, spec in VINFAST_MODEL_SPECS.items():
                compact_key = key.replace(" ", "")
                if key in q_lower or compact_key in q_lower:
                    factual_answer = (
                        f"Dạ về thông số sạc & pin của **{spec['name']}**: Xe trang bị pin {spec['battery']}, "
                        f"tầm hoạt động {spec['range']}, {spec['features']}.\n\n"
                    )
                    break

            if not factual_answer:
                factual_answer = (
                    "Dạ về hệ sinh thái sạc: VinFast có mạng lưới trạm sạc V-GREEN phủ khắp 63 tỉnh thành, "
                    "hỗ trợ sạc siêu nhanh 10-70% chỉ từ 20-30 phút, hoặc sạc tiện lợi tại nhà qua đêm.\n\n"
                )

        full_resp = f"{factual_answer}{clarification_question}" if factual_answer else clarification_question
        return {
            "response": full_resp
        }

    # 4. Handle comparison requests (So sánh chi tiết các mẫu xe)
    if intent == "compare":
        return await _handle_compare(state)

    # 5. Handle factual QA (Hỏi đáp thông số, sạc pin, kỹ thuật)
    if intent == "factual_qa":
        return await _handle_factual_qa(state)

    # 6. Handle TCO calculation
    if intent == "tco":
        from src.agents.tools.business_tools import calculate_tco
        context = state.get("ui_context") or {}
        profile = state.get("current_profile")
        distance = profile.daily_distance_km if profile and hasattr(profile, "daily_distance_km") else None
        variant_id = context.get("variant_id")
        electricity_price = context.get("electricity_price_vnd")
        if not variant_id or not distance or not electricity_price:
            return {"response": "Để ước tính chi phí sạc, vui lòng cho biết phiên bản xe, quãng đường đi mỗi ngày và giá điện dự kiến."}
        result = calculate_tco.invoke({"variant_id": variant_id, "daily_distance_km": distance,
            "electricity_price_vnd": electricity_price,
            "assumed_kwh_per_100km": context.get("assumed_kwh_per_100km"),
            "ownership_years": context.get("ownership_years", 5),
            "annual_insurance_vnd": context.get("annual_insurance_vnd"),
            "annual_maintenance_vnd": context.get("annual_maintenance_vnd"),
            "resale_value_vnd": context.get("resale_value_vnd")})
        if "error" in result:
            return {"response": f"Chưa thể tính chi phí: {result['error']}."}
        if result.get("total_ownership_cost_vnd") is not None:
            return {"response": (f"TCO ước tính cho {variant_id} trong {result['ownership_years']} năm: "
                    f"{result['total_ownership_cost_vnd']:,} VND, trung bình {result['average_monthly_tco_vnd']:,} VND/tháng. "
                    f"Mức tiêu thụ: {result['consumption_kwh_per_100km']:g} kWh/100 km "
                    f"(nguồn: {result['consumption_source']}).")}
        return {"response": (f"Chi phí sạc ước tính cho {variant_id}: {result['monthly_charging_cost_vnd']:,} VND/tháng "
                f"với {result['monthly_distance_km']:g} km/tháng, mức tiêu thụ {result['consumption_kwh_per_100km']:g} kWh/100 km "
                f"(nguồn: {result['consumption_source']}). Đây là chi phí sạc, chưa gồm bảo hiểm, bảo dưỡng và khấu hao.")}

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
        return {"response": "Nếu bạn muốn đăng ký lái thử, vui lòng cung cấp tên, số điện thoại, phiên bản xe và ngày mong muốn để gửi yêu cầu."}

    # 8. Handle lead creation
    if intent == "lead":
        return {"response": "Nếu bạn đồng ý để tư vấn viên liên hệ, vui lòng cung cấp tên, số điện thoại và xe quan tâm để tạo yêu cầu."}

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

    # First check catalog-grounded answer
    try:
        grounded = grounded_answer(raw_query, compare=True, db=state.get("db_session"))
        if grounded and not is_grounded_fallback(grounded):
            return {"response": grounded}
    except Exception:
        pass

    query = raw_query.lower()
    history = state.get("history")

    # Detect all VinFast models mentioned in query
    matched_keys = []
    for key in VINFAST_MODEL_SPECS:
        compact_key = key.replace(" ", "")
        if key in query or compact_key in query:
            matched_keys.append(key)

    # Dynamic comparison table for any 2+ VinFast models
    if len(matched_keys) >= 2:
        m1 = VINFAST_MODEL_SPECS[matched_keys[0]]
        m2 = VINFAST_MODEL_SPECS[matched_keys[1]]

        table_header = f"| Tiêu chí | **{m1['name']}** | **{m2['name']}** |\n| :--- | :--- | :--- |\n"
        table_rows = [
            f"| **Phân khúc** | {m1['segment']} | {m2['segment']} |",
            f"| **Kích thước** | {m1['dims']} | {m2['dims']} |",
            f"| **Vận hành & Động cơ** | {m1['power']} | {m2['power']} |",
            f"| **Dung lượng Pin** | {m1['battery']} | {m2['battery']} |",
            f"| **Tầm hoạt động** | {m1['range']} | {m2['range']} |",
            f"| **Trang bị nổi bật** | {m1['features']} | {m2['features']} |",
            f"| **Mức giá tham khảo** | {m1['price']} | {m2['price']} |",
        ]
        table_content = "\n".join(table_rows)

        advice_text = (
            f"💡 **Lời khuyên từ chuyên gia VinFast:**\n"
            f"• **Chọn {m1['name']} nếu:** {m1['advice']}\n"
            f"• **Chọn {m2['name']} nếu:** {m2['advice']}\n\n"
            "Anh/chị có muốn em hỗ trợ đặt lịch lái thử thực tế cả 2 mẫu xe tại Showroom VinFast gần nhất không ạ?"
        )

        response_text = (
            f"Dạ em xin gửi anh/chị bảng so sánh chi tiết giữa **{m1['name']}** và **{m2['name']}**:\n\n"
            f"{table_header}{table_content}\n\n"
            f"{advice_text}"
        )
        return {"response": _sanitize_response(response_text)}

    try:
        llm = get_llm(temperature=0.3)

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Khách hàng yêu cầu: "{state.get('query', '')}"

Nhiệm vụ của bạn:
1. Nhận diện các dòng xe hoặc phiên bản khách hàng muốn so sánh (ví dụ: VF 6 vs VF 7, VF 5 vs VF 6, Eco vs Plus...).
2. So sánh đa chiều và mạch lạc: Kích thước, Vận hành, Pin & Tầm xa, Mức giá, ADAS.
3. Đưa ra lời khuyên chuyên gia khách quan.
"""

        response = await invoke_llm(llm, [
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
        ], "llm_compare")

        return {"response": _sanitize_response(extract_llm_text(response.content))}

    except Exception:
        return {
            "response": (
                "Dạ thưa anh/chị, các dòng xe VinFast được tối ưu cho từng nhu cầu riêng biệt:\n\n"
                "• **VF 5 Plus** (A-SUV): Gọn gàng, kinh tế nhất phân khúc, lý tưởng cho gia đình nhỏ đi phố hàng ngày.\n"
                "• **VF 6** (B-SUV): Thời thượng, khung gầm đầm chắc chuẩn châu Âu, tầm xa tới 485 km, rất hợp gia đình trẻ.\n"
                "• **VF 7** (C-SUV): Thể thao, thiết kế phi thuyền, bản Plus công suất tới 349 mã lực và 2 cầu AWD đầy phấn khích.\n"
                "• **VF 8 & VF 9**: Dòng D-SUV và E-SUV sang trọng đẳng cấp toàn cầu, an toàn 5 sao vượt trội.\n\n"
                "Anh/chị đang muốn so sánh chi tiết giữa 2 dòng xe nào, hãy cho em biết để em phân tích cụ thể nhé ạ!"
            )
        }


async def _handle_factual_qa(state: AgentState) -> dict:
    """Trả lời câu hỏi kỹ thuật, trạm sạc, chi phí, chính sách chuẩn xác."""
    raw_query = state.get("query", "")
    query = raw_query.lower()
    history = state.get("history")

    # 1. First check catalog-grounded answers (specs, battery capacity, warranty, etc.)
    try:
        grounded = grounded_answer(raw_query, db=state.get("db_session"))
        if grounded and not is_grounded_fallback(grounded):
            return {"response": grounded}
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
                "4. **Tra cứu dễ dàng**: Anh/chị có thể tìm kiếm, đặt chỗ và thanh toán trạm sạc trực tiếp ngay trên ứng dụng VinFast của điện thoại hoặc màn hình trung tâm của xe ạ!"
            )
        }

    if any(k in query for k in ["lội nước", "loi nuoc", "ngập nước", "ngap nuoc", "mưa", "mua",
                                "thủy kích", "thuy kich", "chống nước", "chong nuoc",
                                "ip67", "ip 67", "chống thủy kích", "chong thuy kich"]):
        return {
            "response": (
                "Dạ anh/chị hoàn toàn yên tâm khi vận hành xe điện VinFast trong mùa mưa ngập ạ! 🚗💧\n\n"
                "• **Tiêu chuẩn chống nước IP67**: Cả khối pin cao áp và động cơ điện đều được bọc kín tuyệt đối theo chuẩn quốc tế IP67, cho phép xe ngập nước sâu **0.5m trong vòng 30 phút** mà không hề bị rò điện hay đoản mạch.\n"
                "• **Không lo 'thủy kích'**: Do xe điện không có cổ hút gió buồng đốt hay ống xả như xe xăng truyền thống, xe không bao giờ bị hiện tượng thủy kích phá hủy động cơ.\n"
                "• **Khuyến cáo chuyên gia**: Khi qua vùng ngập sâu, anh/chị nên giữ vận tốc đều, không phanh gấp và sau chuyến đi có thể ghé xưởng dịch vụ VinFast kiểm tra để đảm bảo các chi tiết gầm xe luôn trong trạng thái tốt nhất ạ!"
            )
        }

    if any(k in query for k in ["tiết kiệm", "tiet kiem", "chi phí nuôi", "chi phi nuoi", "1 km", "tien dien"]):
        return {
            "response": (
                "Dạ bài toán kinh tế khi sử dụng xe điện VinFast mang lại lợi thế vượt trội so với xe xăng truyền thống:\n\n"
                "1. **Chi phí năng lượng**: Chỉ khoảng **400 - 500 đồng/km** (khi sạc tại nhà hoặc trạm V-GREEN ~3.858đ/kWh). Trong khi xe xăng cùng phân khúc tiêu tốn từ **1.500 - 2.000 đồng/km** (tiết kiệm hơn 60-70%).\n"
                "2. **Chi phí bảo dưỡng**: Giảm đến **50%** so với xe xăng vì xe điện không dùng dầu nhớt động cơ, bugi, lọc gió động cơ, dây curoa hay hộp số phức tạp. Chu kỳ bảo dưỡng lên tới **12.000 km / lần**.\n"
                "3. **Chính sách ưu đãi vượt trội**: Miễn **100% lệ phí trước bạ** theo chính sách của Chính phủ, giúp tiết kiệm ngay hàng chục đến hàng trăm triệu đồng khi lăn bánh.\n"
                "4. **Bảo hành dài nhất thị trường**: Xe được bảo hành chính hãng từ **7 đến 10 năm** hoặc 160.000 - 200.000 km, mang lại sự an tâm tuyệt đối ạ!"
            )
        }

    try:
        llm = get_llm(temperature=0.3)

        history_context = _build_history_context(history)
        prompt = f"""{history_context}
Câu hỏi của khách hàng: "{state.get('query', '')}"

Nhiệm vụ của bạn:
- Trả lời đầy đủ, chính xác dựa trên thông tin về xe điện VinFast và hệ sinh thái V-GREEN.
- Nêu rõ các ưu điểm thực tế (tiết kiệm chi phí, an toàn, mạng lưới trạm sạc rộng khắp 63 tỉnh thành, bảo hành 7-10 năm).
- Giọng điệu chân thành, tự tin, chuyên nghiệp."""

        response = await invoke_llm(llm, [
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
        ], "llm_factual")

        return {"response": _sanitize_response(extract_llm_text(response.content))}

    except Exception:
        return {
            "response": (
                "Dạ thưa anh/chị, xe điện VinFast được trang bị chuẩn pin LFP và pin CATL tiên tiến, "
                "hỗ trợ sạc siêu nhanh DC từ 10-70% chỉ trong 20-30 phút tại mạng lưới trạm sạc V-GREEN trên toàn quốc. "
                "Đồng thời, anh/chị có thể dễ dàng sạc tại nhà qua đêm rất an toàn và tiết kiệm. "
                "Anh/chị cần em hỗ trợ thêm thông số cụ thể của dòng xe nào không ạ?"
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
        lines.append(f"{i}. **{vehicle_id}** - {price}")
        lines.append(f"   Phiên bản {c.get('variant_id')}; {c.get('seat_count')} chỗ; tầm hoạt động catalog: {_format_range(c.get('range_km'))}.")
        if c.get("match_reasons"):
            lines.append(f"   Phù hợp: {'; '.join(c['match_reasons'][:2])}")
        if c.get("trade_offs"):
            lines.append(f"   Lưu ý: {'; '.join(c['trade_offs'][:2])}")

    lines.append("")
    lines.append("Bạn muốn tìm hiểu thêm về dòng xe nào không?")
    return {"response": "\n".join(lines)}

async def _handle_consultant_handoff(state: AgentState) -> dict:
    """Xử lý yêu cầu kết nối tư vấn viên / đăng ký lái thử."""
    return {
        "response": (
            "Dạ em rất vui được kết nối anh/chị với Đội ngũ Chuyên viên Tư vấn VinFast trực tiếp ạ! 🚗✨\n\n"
            "Anh/chị vui lòng nhấn nút **'Kết nối với Tư vấn viên'** ngay trên góc màn hình để để lại "
            "Số điện thoại hoặc Email. Chuyên viên VinFast tại khu vực gần nhất sẽ liên hệ ngay trong vòng 15-30 phút "
            "để hỗ trợ gửi bảng tính giá lăn bánh chi tiết, ưu đãi trả góp và sắp xếp lịch lái thử xe tận nhà hoàn toàn miễn phí ạ!"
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
