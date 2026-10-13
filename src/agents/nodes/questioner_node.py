"""Questioner node - Adaptive questioning chuyên nghiệp, thân thiện của chuyên viên VinFast."""

from src.agents.state import AgentState


def _model_to_dict(m) -> dict | None:
    if not m:
        return None
    if isinstance(m, dict):
        return m
    if hasattr(m, "model_dump"):
        return m.model_dump()
    if hasattr(m, "dict"):
        return m.dict()
    return None



async def questioner_node(state: AgentState) -> dict:
    """Xác định xem cần hỏi thêm thông tin không và tạo câu hỏi tự nhiên.

    Args:
        state: Current agent state

    Returns:
        Dict với 'needs_clarification', 'clarification_question'
    """
    intent = state.get("intent")

    # Skip questioning for non-recommendation flows (factual_qa, compare, etc.)
    # Note: "profile_update" and "recommendation" must keep going through questioning
    # when slots are still missing (handled by callers checking the return state).
    if intent in ["factual_qa", "compare", "consultant_handoff"]:
        return {
            "needs_clarification": False,
            "clarification_question": None,
        }

    extracted = state.get("extracted_profile")
    current = state.get("current_profile")

    extracted_dict = _model_to_dict(extracted) if extracted else None
    current_dict = _model_to_dict(current) if current else None

    def _get_seats(d: dict | None) -> int | None:
        if not d:
            return None
        return d.get("seat_count") or d.get("family_size") or d.get("passenger_count")

    budget = None
    if extracted_dict and extracted_dict.get("budget_max_vnd"):
        budget = extracted_dict.get("budget_max_vnd")
    elif current_dict and current_dict.get("budget_max_vnd"):
        budget = current_dict.get("budget_max_vnd")

    seats = _get_seats(extracted_dict) or _get_seats(current_dict)

    # Determine usage_modes from extracted or current profile
    def _get_usage(d: dict | None) -> list[str]:
        if not d:
            return []
        modes = d.get("usage_modes") or []
        if isinstance(modes, str):
            return [modes] if modes else []
        if isinstance(modes, list):
            return [m for m in modes if m]
        legacy = d.get("usage")
        return [legacy] if isinstance(legacy, str) and legacy else []

    usage_modes = _get_usage(extracted_dict) or _get_usage(current_dict)

    # Rule: If budget and seats are both available, proceed directly to recommendation!
    # Factual/compare flows already skipped above.
    if budget and seats:
        return {
            "needs_clarification": False,
            "clarification_question": None,
        }

    # Figure out which slot is missing and craft an appropriate question
    missing: list[str] = []
    if not budget:
        missing.append("budget")
    if not seats:
        missing.append("seats")
    if not usage_modes:
        missing.append("usage")

    # Generate expert VinFast clarification question instantly (sub-millisecond)
    budget_in_mil = (budget / 1_000_000) if budget else None
    seats_known = seats is not None

    raw_query = state.get("query", "")
    from src.agents.parser import normalize_text
    q_norm = normalize_text(raw_query).strip()
    history = state.get("history") or []

    # Check if user query is a greeting / chitchat (e.g. "chào m", "hello", "hi", "alo")
    is_greeting = any(
        g == q_norm or q_norm.startswith(g + " ") or q_norm.endswith(" " + g) or f" {g} " in f" {q_norm} "
        for g in ["chao", "hello", "hi", "alo", "helo", "xin chao"]
    ) and len(q_norm.split()) <= 4

    # Check if user query is a casual / hesitant response (e.g. "ok", "ừ", "thế à", "chưa biết", "từ từ")
    is_casual = (
        q_norm in ["ok", "uk", "u", "da", "the a", "vay a", "the ha", "vay ha", "chua biet", "de xem", "tu tu", "dung roi", "chua ro", "chua tinh"]
        or any(q_norm.startswith(k) for k in ["ok ", "da ", "chua biet", "tu tu ", "de xem"])
    ) and len(q_norm.split()) <= 5

    # Check if user is impatient and wants direct recommendations without answering
    is_force_recommend = any(k in q_norm for k in [
        "cu goi y", "cu de xuat", "tu van luon", "noi luon", "cho xem xe", "xem luon", "goi y luon", "de xuat luon"
    ])
    if is_force_recommend:
        return {
            "needs_clarification": False,
            "clarification_question": None,
        }

    # Check if assistant already asked this clarification question in the previous turn
    last_assistant_msg = ""
    for m in reversed(history):
        if m.get("role") == "assistant":
            last_assistant_msg = m.get("content", "")
            break
    already_asked_same = bool(last_assistant_msg and (
        ("thường chở mấy người" in last_assistant_msg or "mấy chỗ" in last_assistant_msg) if "seats" in missing else
        ("ngân sách" in last_assistant_msg or "khoảng bao nhiêu" in last_assistant_msg)
    ))

    # --- ADAPTIVE CONVERSATIONAL RESPONSES ---

    # 1. User greeted while we have ongoing discovery
    if is_greeting:
        if budget and not seats_known:
            question = (
                f"Dạ em chào anh/chị ạ! Rất vui được tiếp tục đồng hành cùng anh/chị. "
                f"Như em đang tư vấn về tầm ngân sách khoảng {int(budget_in_mil):,} triệu (rất đẹp cho dòng VF 5 Plus hoặc VF 6), "
                f"xe mình thường chở mấy người hoặc anh/chị cần xe 5 chỗ hay 7 chỗ để em tư vấn phiên bản ưng ý nhất nhé ạ?"
            )
        elif seats_known and not budget:
            question = (
                f"Dạ em chào anh/chị ạ! Rất vui được hỗ trợ mình. "
                f"Về nhu cầu xe {seats} chỗ cho gia đình, không biết anh/chị đang dự kiến mức ngân sách khoảng bao nhiêu "
                f"để em lên bảng giá lăn bánh và phiên bản tối ưu nhất ạ?"
            )
        else:
            question = (
                "Dạ em chào anh/chị ạ! Em là chuyên viên tư vấn xe điện VinFast. "
                "Em luôn sẵn sàng hỗ trợ anh/chị tìm hiểu về các dòng xe VF 3 đến VF 9, tính chi phí sạc pin hoặc đăng ký lái thử. "
                "Anh/chị đang quan tâm mẫu xe nào hoặc có dự định ngân sách khoảng bao nhiêu ạ?"
            )
        return {
            "needs_clarification": True,
            "clarification_question": question,
        }

    # 2. User replied casually / hesitantly ("ok", "ừ", "chưa biết", "từ từ")
    if is_casual:
        if budget and not seats_known:
            question = (
                f"Dạ vâng ạ! Với mức ngân sách khoảng {int(budget_in_mil):,} triệu, hiện tại mẫu 5 chỗ VF 5 Plus đang là lựa chọn được ưa chuộng nhất "
                f"nhờ không gian rộng rãi cho gia đình và chi phí nuôi xe siêu rẻ (~440 đ/km). Anh/chị cứ thong thả tham khảo nhé, "
                f"khi nào tiện anh/chị cho em biết số người thường đi cùng để em chốt phiên bản và gửi bảng giá lăn bánh chi tiết ạ!"
            )
        else:
            question = (
                "Dạ vâng ạ! Anh/chị cứ thong thả tham khảo nhé. Khi nào cần em tính bảng giá lăn bánh, "
                "so sánh các dòng xe hoặc hỗ trợ đặt lịch lái thử tận nơi, anh/chị cứ nhắn em nhé ạ!"
            )
        return {
            "needs_clarification": True,
            "clarification_question": question,
        }

    # 3. If we already asked the full boilerplate question right before, use a soft natural reminder
    if already_asked_same and budget and not seats_known:
        question = (
            f"Dạ vâng, để em chọn được dòng xe tối ưu và gửi bảng tính chi phí lăn bánh chính xác nhất cho tầm ngân sách {int(budget_in_mil):,} triệu, "
            "khi nào thuận tiện anh/chị cứ chia sẻ thêm số người thường đi cùng xe hoặc nhu cầu 5 chỗ / 7 chỗ nhé ạ!"
        )
        return {
            "needs_clarification": True,
            "clarification_question": question,
        }

    # === STANDARD FIRST-TIME DISCOVERY QUESTIONS ===

    # === Case A: chỉ thiếu usage_modes (đã có budget + seats) ===
    if budget and seats_known and not usage_modes:
        usage_options = "đi làm hàng ngày trong phố, đi đường dài (cao tốc), hay dùng cho cả gia đình"
        question = (
            f"Dạ với ngân sách {int(budget_in_mil):,} triệu và xe {seats} chỗ, để em chọn chính xác dòng phù hợp nhất, "
            f"anh/chị cho em biết mục đích sử dụng chính là {usage_options} ạ?"
        )
    # === Case B: thiếu seats (có thể có hoặc không budget) ===
    elif "seats" in missing and budget and not seats_known:
        if budget_in_mil < 500:
            question = (
                f"Dạ tuyệt vời ạ! Với tầm ngân sách khoảng {int(budget_in_mil):,} triệu, VinFast có mẫu mini-eSUV VF 3 "
                "cực kỳ cá tính và VF 5 Plus linh hoạt, tiết kiệm vượt trội. Để em chọn giúp anh/chị phiên bản vừa vặn nhất, "
                "xe mình thường chở mấy người và anh/chị ưu tiên đi làm trong phố hay thỉnh thoảng đi xa ạ?"
            )
        elif budget_in_mil <= 800:
            question = (
                f"Dạ với tầm ngân sách khoảng {int(budget_in_mil):,} triệu, đây là phân khúc rất lý tưởng với mẫu SUV đô thị VF 5 Plus "
                "(tiết kiệm bền bỉ, chi phí sạc chỉ ~400đ/km) hoặc SUV hạng B VF 6 (nhiều công nghệ an toàn ADAS, nội thất cao cấp). "
                "Để em tư vấn chính xác phiên bản ưng ý nhất, xe mình thường chở mấy người hoặc anh/chị cần xe 5 chỗ hay 7 chỗ ạ?"
            )
        elif budget_in_mil <= 1300:
            question = (
                f"Dạ với ngân sách khoảng {int(budget_in_mil):,} triệu, anh/chị có thể lựa chọn dòng C-SUV VF 7 thời thượng "
                "đậm chất tương lai hoặc D-SUV VF 8 mạnh mẽ sang trọng. Để em tư vấn chi tiết hơn, gia đình mình thường di chuyển "
                "bao nhiêu người và anh/chị ưu tiên cảm giác lái thể thao hay không gian rộng rãi cho cả nhà ạ?"
            )
        else:
            question = (
                f"Dạ với ngân sách cao cấp từ {int(budget_in_mil):,} triệu trở lên, VinFast có 2 mẫu flagship đỉnh cao là VF 8 "
                "và đặc biệt là E-SUV full-size 7 chỗ VF 9 chủ tịch sang trọng bậc nhất. Anh/chị đang tìm kiếm xe 5 chỗ "
                "hay xe 7 chỗ thương gia cho gia đình và công việc ạ?"
            )
    elif seats_known and not budget:
        if seats <= 5:
            question = (
                f"Dạ với nhu cầu xe {seats} chỗ, VinFast có dải sản phẩm rất phong phú từ VF 3, VF 5 Plus, VF 6, VF 7 tới VF 8. "
                "Để em tính toán chi tiết bài toán lăn bánh và gợi ý phiên bản tối ưu chi phí nhất, anh/chị dự kiến mức ngân sách khoảng bao nhiêu ạ?"
            )
        else:
            question = (
                f"Dạ với nhu cầu xe {seats} chỗ rộng rãi cho gia đình đông người hoặc công tác, VinFast có dòng E-SUV đầu bảng VF 9 "
                "(tuỳ chọn 7 chỗ tiêu chuẩn hoặc 6 chỗ thương gia Captain Seats). Anh/chị dự kiến mức ngân sách khoảng bao nhiêu "
                "để em gửi báo giá kèm phương án pin tối ưu nhất ạ?"
            )
    # === Case C: thiếu budget (đã biết seats + usage) hoặc thiếu cả 2 ===
    elif seats_known and usage_modes and not budget:
        # Co seats + usage, chi thieu budget
        usage_label = ", ".join(usage_modes) if isinstance(usage_modes, list) else str(usage_modes)
        question = (
            f"Dạ với nhu cầu xe {seats} chỗ dùng cho {usage_label}, để em chọn đúng dòng và tính bài toán lăn bánh phù hợp, "
            "anh/chị cho em biết ngân sách dự kiến khoảng bao nhiêu ạ?"
        )
    else:
        question = (
            "Dạ em chào anh/chị! VinFast sở hữu hệ sinh thái xe điện thông minh hoàn chỉnh từ VF 3, VF 5 đô thị tới VF 6, VF 7, "
            "VF 8 và VF 9 cao cấp. Để em có thể chọn giúp anh/chị mẫu xe ưng ý nhất, anh/chị có thể chia sẻ thêm về ngân sách dự kiến "
            "và số thành viên thường xuyên di chuyển cùng xe được không ạ?"
        )

    return {
        "needs_clarification": True,
        "clarification_question": question,
    }

