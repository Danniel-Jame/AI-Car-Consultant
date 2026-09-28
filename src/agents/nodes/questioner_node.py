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

    # Skip questioning for non-recommendation flows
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

    # If we have both budget and seats, no clarification needed
    if budget and seats:
        return {
            "needs_clarification": False,
            "clarification_question": None,
        }

    # Generate expert VinFast clarification question instantly (sub-millisecond)
    # avoiding extra LLM latency/rate-limit bottlenecks
    if budget and not seats:
        budget_in_mil = budget / 1_000_000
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
    elif seats and not budget:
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

