"""Write the customer-question coverage matrix from an explicit question bank."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# Status is deliberately conservative: structured values without archived
# source excerpts are partial, never "answerable with source".
QUESTIONS = {
    "giá/cấu hình": [
        "VF 3 có những phiên bản nào?", "VF 6 Eco và Plus giá bao nhiêu?",
        "VF 8 thế hệ mới hiện giá bao nhiêu?", "Giá đã gồm pin chưa?",
        "Ưu đãi hiện tại áp dụng đến ngày nào?", "Có những màu ngoại thất nào theo phiên bản?",
        "VF 7 Plus có cửa sổ trời không?", "VF 9 có mấy chỗ ngồi?",
        "VF 2 có những phiên bản và giá nào?", "VF MPV 7 có những phiên bản nào?",
        "Dung lượng pin VF 5 là bao nhiêu?", "Công suất và mô-men xoắn VF 6 Plus là bao nhiêu?",
        "Động cơ nằm ở đâu và dẫn động cầu nào?", "Click vào pin trên mô hình 3D sẽ thấy thông số nào?",
    ],
    "so sánh": [
        "VF 5 và VF 6 khác nhau về giá và quãng đường thế nào?",
        "VF 6 Eco và Plus khác nhau về tính năng gì?",
        "VF 8 đời cũ và thế hệ mới khác nhau thế nào?",
        "VF 7 và VF 8 xe nào rộng hơn?",
        "Xe nào có pin lớn nhất trong danh mục?",
        "Có thể so quãng đường NEDC với WLTP trực tiếp không?",
    ],
    "sạc": [
        "VF 3 sạc nhanh 10–70% mất bao lâu?", "VF 6 dùng loại cổng sạc nào?",
        "Công suất sạc AC tối đa là bao nhiêu?", "Công suất sạc DC tối đa là bao nhiêu?",
        "Tôi có lắp được sạc tại nhà không?", "Trạm sạc gần tôi đang hoạt động không?",
    ],
    "bảo hành": [
        "Xe được bảo hành bao nhiêu năm?", "Pin được bảo hành theo năm hay km?",
        "Điều kiện loại trừ bảo hành pin là gì?", "Xe mua cũ còn được bảo hành không?",
        "Bảo hành áp dụng với VF 8 thế hệ mới thế nào?",
    ],
    "chi phí sở hữu": [
        "Chi phí sạc mỗi tháng với 1.500 km là bao nhiêu?",
        "Giá lăn bánh tại Hà Nội là bao nhiêu?", "Phí bảo hiểm dự kiến là bao nhiêu?",
        "Lịch và chi phí bảo dưỡng định kỳ là gì?", "Tổng chi phí 5 năm so với xe xăng là bao nhiêu?",
    ],
    "tồn kho": [
        "VF 6 Plus màu trắng còn hàng ở TP.HCM không?",
        "Bao lâu nhận được VF 9?", "Đại lý nào có xe lái thử?",
        "Có thể giữ chỗ phiên bản và màu đã chọn không?",
    ],
    "tư vấn theo nhu cầu": [
        "Ngân sách 700 triệu cần xe 5 chỗ thì chọn xe nào?",
        "Gia đình 7 người nên chọn xe nào?",
        "Đi đường dài thường xuyên nên chọn phiên bản nào?",
        "Chỗ đỗ không có sạc tại nhà thì nên chọn xe nào?",
        "Nếu muốn ADAS và camera 360 thì có lựa chọn nào?",
        "Nếu không có xe thỏa hết điều kiện thì hệ thống giải thích ra sao?",
    ],
}

PARTIAL = {"giá/cấu hình", "so sánh", "tư vấn theo nhu cầu"}


def classify(category, question):
    if "Công suất và mô-men xoắn VF 6 Plus" in question:
        return "trả lời được có nguồn", "Đã đối chiếu FAQ VF 6, mục khả năng vận hành theo phiên bản."
    if "VF 2" in question or "VF MPV 7" in question:
        return "chưa trả lời được", "Mẫu xe xuất hiện trên trang VinFast nhưng chưa có trong catalog chuẩn hóa."
    if category == "bảo hành" and any(fragment in question for fragment in (
        "Xe được bảo hành", "Pin được bảo hành", "VF 8 thế hệ mới")):
        return "trả lời được có nguồn", "Đã lưu trích phần thời hạn bảo hành xe/pin từ trang chính sách VinFast; phải hỏi thêm nếu xe dùng dịch vụ thương mại."
    if category in PARTIAL and not any(term in question.lower() for term in (
        "hiện", "ưu đãi", "đã gồm", "3d", "mua cũ", "sạc tại nhà")):
        return "chỉ trả lời một phần", "Có trường cấu trúc; chưa có bản nguồn và vị trí kiểm chứng đầy đủ."
    if category == "sạc" and "10–70%" in question:
        return "chỉ trả lời một phần", "Có giá trị trong thông số; thiếu bản nguồn lưu trữ và điều kiện đo."
    return "chưa trả lời được", "Thiếu dữ liệu hiện hành hoặc nguồn áp dụng cụ thể."


if __name__ == "__main__":
    rows = []
    for category, questions in QUESTIONS.items():
        for question in questions:
            status, reason = classify(category, question)
            rows.append({"id": f"Q{len(rows)+1:02d}", "category": category,
                         "question": question, "status": status, "reason": reason})
    out = ROOT / "data" / "quality" / "question_coverage.json"
    out.write_text(json.dumps({"method": "Manual coverage audit of repository data and current application paths; statuses require retesting after source review.", "questions": rows}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(rows)} questions to {out}")
