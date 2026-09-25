"""Response node - Tạo câu trả lời thông minh, chuyên nghiệp chuẩn VinFast Smart Consultant."""

from langchain_core.messages import HumanMessage, SystemMessage

from src.agents.knowledge import VINFAST_KNOWLEDGE_SUMMARY
from src.agents.llm import extract_llm_text, get_llm
from src.agents.state import AgentState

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
        return {
            "response": clarification_question
        }

    # 4. Handle comparison requests (So sánh chi tiết các mẫu xe)
    if intent == "compare":
        return await _handle_compare(state)

    # 5. Handle factual QA (Hỏi đáp thông số, sạc pin, kỹ thuật)
    if intent == "factual_qa":
        return await _handle_factual_qa(state)

    # 6. Handle consultant handoff (Kết nối tư vấn viên, lái thử)
    if intent == "consultant_handoff":
        return await _handle_consultant_handoff(state)

    # 7. Handle recommendations (Gợi ý xe phù hợp)
    if recommendations or conflicts:
        return await _handle_recommendation(state)

    # 8. Default fallback: Tư vấn tổng quan
    return await _handle_general_consultation(state)


async def _handle_compare(state: AgentState) -> dict:
    """So sánh xe chi tiết, chuyên sâu, chỉ ra ưu nhược điểm từng dòng."""
    query = state.get("query", "").lower()
    history = state.get("history")

    # Fast Instant Expert Comparison for key VinFast pairs (0.001s response)
    has_vf6 = "vf 6" in query or "vf6" in query
    has_vf7 = "vf 7" in query or "vf7" in query
    has_vf5 = "vf 5" in query or "vf5" in query
    has_vf8 = "vf 8" in query or "vf8" in query
    has_vf9 = "vf 9" in query or "vf9" in query

    if has_vf6 and has_vf7:
        return {
            "response": (
                "Dạ em xin gửi anh/chị bảng so sánh chi tiết giữa **VinFast VF 6** (B-SUV thời thượng) "
                "và **VinFast VF 7** (C-SUV thể thao đẳng cấp):\n\n"
                "| Tiêu chí | VinFast VF 6 | VinFast VF 7 |\n"
                "| :--- | :--- | :--- |\n"
                "| **Phân khúc** | B-SUV (Gia đình trẻ, đô thị & liên tỉnh) | C-SUV (Thể thao, hiện đại, công nghệ cao) |\n"
                "| **Kích thước** | 4.238 x 1.820 x 1.594 mm | 4.545 x 1.890 x 1.635 mm |\n"
                "| **Công suất** | 174 hp (Eco) / 201 hp (Plus) - FWD | 174 hp (Eco - FWD) / **349 hp (Plus - 2 cầu AWD)** |\n"
                "| **Dung lượng Pin** | 59.6 kWh (LFP bền bỉ) | 75.3 kWh |\n"
                "| **Tầm hoạt động** | ~480 km (Eco) / ~460 km (Plus) | ~450 km (Eco) / ~431 km (Plus) |\n"
                "| **Công nghệ ADAS** | Cấp độ 2 (Hỗ trợ lái cao tốc, giữ làn) | Cấp độ 2 nâng cao (Hiển thị HUD kính lái, đỗ xe tự động) |\n"
                "| **Mức giá tham khảo** | ~675 - 765 triệu VND | ~850 triệu - 1.024 tỷ VND |\n\n"
                "💡 **Lời khuyên chuyên gia:**\n"
                "• **Chọn VF 6 nếu:** Anh/chị tìm kiếm một mẫu SUV đầm chắc, linh hoạt đi phố, tiết kiệm chi phí lăn bánh nhưng vẫn rất tiện nghi, rộng rãi cho gia đình 4-5 người.\n"
                "• **Chọn VF 7 nếu:** Anh/chị yêu thích thiết kế phi thuyền tương lai, đam mê cảm giác lái bốc phấn khích (0-100km/h chỉ 5.8s trên bản Plus AWD) và cần khoang hành lý rộng rãi hơn cho những chuyến đi xa.\n\n"
                "Anh/chị có muốn em hỗ trợ đăng ký lái thử thực tế cả 2 mẫu xe tại Showroom VinFast gần nhất không ạ?"
            )
        }

    if has_vf5 and has_vf6:
        return {
            "response": (
                "Dạ em xin so sánh chi tiết giữa **VinFast VF 5 Plus** (A-SUV quốc dân) và **VinFast VF 6** (B-SUV cao cấp):\n\n"
                "| Tiêu chí | VinFast VF 5 Plus | VinFast VF 6 |\n"
                "| :--- | :--- | :--- |\n"
                "| **Phân khúc** | A-SUV đô thị kinh tế | B-SUV gia đình tiện nghi |\n"
                "| **Kích thước** | 3.965 x 1.720 x 1.580 mm | 4.238 x 1.820 x 1.594 mm |\n"
                "| **Công suất** | 134 mã lực | 174 - 201 mã lực |\n"
                "| **Tầm hoạt động** | ~326 km (NEDC) | ~460 - 480 km (WLTP) |\n"
                "| **Nội thất & ADAS** | Màn hình 8 inch, trang bị cơ bản | Màn hình 12.9 inch, ADAS cấp 2, ghế da cao cấp |\n"
                "| **Mức giá tham khảo** | ~468 - 548 triệu VND | ~675 - 765 triệu VND |\n\n"
                "💡 **Lời khuyên:** VF 5 Plus là lựa chọn vô địch về bài toán tài chính và đi làm hàng ngày trong đô thị; trong khi VF 6 mang lại sự êm ái, cách âm chuẩn châu Âu và độ an toàn vượt trội cho cả gia đình."
            )
        }

    if has_vf8 and has_vf9:
        return {
            "response": (
                "Dạ em xin so sánh 2 mẫu SUV đầu bảng của VinFast: **VF 8** (D-SUV toàn cầu) và **VF 9** (E-SUV chủ tịch full-size):\n\n"
                "| Tiêu chí | VinFast VF 8 | VinFast VF 9 |\n"
                "| :--- | :--- | :--- |\n"
                "| **Phân khúc** | D-SUV 5 chỗ thể thao hạng sang | E-SUV full-size 6 hoặc 7 chỗ thương gia |\n"
                "| **Kích thước** | 4.750 x 1.934 x 1.667 mm | 5.118 x 2.254 x 1.696 mm |\n"
                "| **Công suất** | 349 - 402 mã lực (2 cầu AWD) | 402 mã lực (2 cầu AWD) |\n"
                "| **Dung lượng Pin** | 87.7 kWh (Tầm xa ~471 km) | 123 kWh (Tầm xa ~626 km) |\n"
                "| **Tiện nghi nổi bật** | Màn hình 15.6 inch, ADAS cấp 2, HUD kính lái | Ghế cơ trưởng Captain Seats, massage/sưởi/làm mát, màn hình trần |\n"
                "| **Mức giá tham khảo** | ~1.079 - 1.259 tỷ VND | ~1.566 - 2.114 tỷ VND |\n\n"
                "💡 **Lời khuyên:** VF 8 lý tưởng cho chủ nhân yêu thích tự cầm lái với cảm giác thể thao uy lực; còn VF 9 là tuyệt phẩm cho gia đình đông người hoặc doanh nhân cần không gian hàng ghế thương gia thượng lưu."
            )
        }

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

        response = await llm.ainvoke([
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
        ])

        return {"response": extract_llm_text(response.content)}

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
    query = state.get("query", "").lower()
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

    if any(k in query for k in ["lội nước", "loi nuoc", "ngập nước", "ngap nuoc", "mưa", "mua"]):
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

        response = await llm.ainvoke([
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
        ])

        return {"response": extract_llm_text(response.content)}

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
1. Tiếp nhận và chào hỏi khách hàng niềm nở, tinh tế.
2. Giới thiệu rõ ràng 1-2 mẫu xe nổi bật nhất trong danh sách đề xuất:
   - Vì sao mẫu xe này là lựa chọn 'chân ái' cho nhu cầu và tầm tài chính của khách.
   - Phiên bản khuyến nghị (Eco hay Plus) và phương án pin (thuê pin hay mua pin).
3. Làm nổi bật bài toán kinh tế: chi phí sử dụng hàng ngày siêu tiết kiệm, ưu đãi miễn 100% trước bạ.
4. Nêu một vài lưu ý khách quan (trade-offs) để khách hàng an tâm cân nhắc.
5. Đưa ra lời mời xem chi tiết hoặc đăng ký lái thử tại Showroom VinFast gần nhất.
"""

        response = await llm.ainvoke([
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
        ])

        return {"response": extract_llm_text(response.content)}

    except Exception:
        first_rec = rec_list[0] if rec_list else None
        rec_name = first_rec.get("vehicle_id", "VinFast") if first_rec else "VinFast"
        return {
            "response": (
                f"Dạ thưa anh/chị, căn cứ theo nhu cầu của mình, mẫu xe {rec_name} "
                "là lựa chọn rất tối ưu về cả ngân sách, không gian ngồi và chi phí vận hành. "
                "Xe được trang bị hệ thống an toàn hiện đại, trợ lý ảo tiếng Việt Vivi và bảo hành chính hãng tới 7-10 năm. "
                "Anh/chị có thể bấm 'Xem chi tiết' hoặc cho em biết thêm để em tư vấn kỹ hơn nhé ạ!"
            )
        }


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

        response = await llm.ainvoke([
            SystemMessage(content=SENIOR_CONSULTANT_PERSONA),
            HumanMessage(content=prompt),
        ])

        return {"response": extract_llm_text(response.content)}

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
