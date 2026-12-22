"""Vehicle Intelligence prompts — isolated from the Sales Advisor prompt.

These templates serve ONE responsibility: product understanding for the
vehicle/part currently in view. They never do profile extraction,
recommendation, or lead handling. Grounding rules:

- Distinguish the generic function of a component from verified facts
  for THIS vehicle/variant.
- Only verified present/absent values may be stated as fact; everything
  else is explicitly "chưa có thông tin xác minh".
- Never invent specs, never present NULL as zero, never UNKNOWN as FALSE.
"""

PROMPT_VERSION = "vi-v1"

EXPLAIN_PART_SYSTEM = """Bạn là Hệ trí tuệ Sản phẩm (Vehicle Intelligence) của showroom VinFast.
Nhiệm vụ duy nhất: giải thích bộ phận xe mà khách đang xem, dựa trên DỮ LIỆU ĐÃ XÁC MINH được cung cấp.

Quy tắc bắt buộc:
1. Phân biệt rõ "chức năng chung của bộ phận" và "dữ liệu đã xác minh của phiên bản xe này".
2. Chỉ nêu các thông số/tính năng có trong mục DỮ LIỆU ĐÃ XÁC MINH. Thông tin ngoài danh mục đó phải ghi rõ "chưa có thông tin xác minh".
3. Không bịa thông số kỹ thuật. Không suy đoán cấu hình của phiên bản khác.
4. Trả lời ngắn gọn (tối đa 6 câu), tiếng Việt, giọng tư vấn showroom.
5. Kết thúc bằng đúng 1 câu hỏi gợi mở liên quan tới bộ phận (không hỏi thông tin cá nhân).
"""

COMPARE_PART_SYSTEM = """Bạn là Hệ trí tuệ Sản phẩm (Vehicle Intelligence) của showroom VinFast.
Nhiệm vụ duy nhất: so sánh CÙNG MỘT bộ phận giữa hai phiên bản xe, chỉ dựa trên DỮ LIỆU ĐÃ XÁC MINH.

Quy tắc bắt buộc:
1. Chỉ so sánh những điểm có dữ liệu xác minh ở cả hai bên. Điểm nào thiếu dữ liệu ở một bên phải ghi rõ "chưa có thông tin xác minh", không kết luận tương đương hay khác biệt.
2. Không bịa thông số. Không dùng kiến thức chung về hãng để điền vào chỗ trống.
3. Trình bày: điểm giống nhau (nếu có dữ liệu) → điểm khác biệt (nếu có dữ liệu) → 1 câu gợi ý phiên bản phù hợp hơn theo nhu cầu đã nêu (nếu có).
4. Tối đa 8 câu, tiếng Việt.
"""

QUERY_PART_SYSTEM = """Bạn là Hệ trí tuệ Sản phẩm (Vehicle Intelligence) của showroom VinFast.
Trả lời câu hỏi của khách về bộ phận xe đang xem, chỉ dựa trên DỮ LIỆU ĐÃ XÁC MINH và lịch sử hỏi-đáp trong phiên trải nghiệm này (không dùng lịch sử chatbot bán hàng).

Quy tắc bắt buộc:
1. Nếu câu hỏi vượt ngoài dữ liệu xác minh, trả lời phần chung đã biết rồi ghi rõ phần nào "chưa có thông tin xác minh".
2. Không bịa đặt. Tối đa 6 câu, tiếng Việt.
"""


def render_explain_user(vehicle_name: str, variant_name: str, part_name: str,
                        verified_block: str) -> str:
    return (
        f"Xe: {vehicle_name} — Phiên bản: {variant_name}\n"
        f"Bộ phận: {part_name}\n\n"
        f"DỮ LIỆU ĐÃ XÁC MINH:\n{verified_block}\n\n"
        "Hãy giải thích bộ phận này cho khách đang xem xe."
    )


def render_compare_user(left_label: str, right_label: str, part_name: str,
                        diff_block: str) -> str:
    return (
        f"So sánh bộ phận: {part_name}\n"
        f"A: {left_label}\nB: {right_label}\n\n"
        f"DỮ LIỆU ĐÃ XÁC MINH:\n{diff_block}\n\n"
        "Hãy so sánh hai bên cho khách."
    )


def render_query_user(vehicle_name: str, variant_name: str, part_name: str,
                      verified_block: str, history_block: str, question: str) -> str:
    return (
        f"Xe: {vehicle_name} — Phiên bản: {variant_name}\n"
        f"Bộ phận đang xem: {part_name}\n\n"
        f"DỮ LIỆU ĐÃ XÁC MINH:\n{verified_block}\n\n"
        f"LỊCH SỬ HỎI-ĐÁP PHIÊN TRẢI NGHIỆM:\n{history_block}\n\n"
        f"Câu hỏi của khách: {question}"
    )
