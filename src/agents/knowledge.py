"""VinFast Domain Knowledge & Catalog Reference for AI Car Consultant.

Cung cấp thông tin chuẩn xác, đầy đủ về toàn bộ dải xe điện VinFast,
hệ sinh thái sạc V-GREEN, chi phí vận hành và chính sách bán hàng.
"""

from __future__ import annotations

import os
from typing import Final

VINFAST_KNOWLEDGE_SUMMARY = """
### DẢI SẢN PHẨM Ô TÔ ĐIỆN VINFAST CHÍNH THỨC:

1. **VinFast VF 3 (Mini-eSUV Đô Thị Cá Tính)**
   - Phân khúc: Xe điện mini đô thị, 4 chỗ ngồi.
   - Giá tham khảo: ~240 triệu (thuê pin), ~322 triệu (kèm pin).
   - Phạm vi di chuyển: ~210 km/lần sạc (NEDC).
   - Pin: LFP 18.64 kWh, sạc nhanh 10-70% trong ~36 phút.
   - Điểm mạnh: Nhỏ gọn, linh hoạt luồn lách phố hẹp, gầm cao 191mm vượt vỉa hè/ngập nước nhẹ, chi phí lăn bánh siêu rẻ.
   - Đối tượng: Người trẻ tuổi, người mua xe lần đầu, gia đình cần thêm xe thứ hai đi chợ/đưa đón con.

2. **VinFast VF 5 Plus (A-SUV Đa Dụng Quốc Dân)**
   - Phân khúc: SUV đô thị hạng A, 5 chỗ ngồi rộng rãi.
   - Giá tham khảo: ~468 - 471 triệu (thuê pin), ~548 triệu (kèm pin).
   - Phạm vi di chuyển: ~326 km/lần sạc (NEDC).
   - Động cơ: 134 mã lực, mô-men xoắn 135 Nm.
   - Pin: LFP 37.23 kWh, sạc nhanh 10-70% trong 30 phút.
   - Công nghệ: Cảnh báo điểm mù, cảnh báo phương tiện cắt ngang phía sau, cảm biến lùi, phanh khẩn cấp.
   - Đối tượng: Gia đình nhỏ 3-4 người, người mới lái, chạy dịch vụ công nghệ (Xanh SM/Grab) hiệu quả kinh tế cao nhất.

3. **VinFast VF 6 (B-SUV Thời Thượng Đẳng Cấp)**
   - Phân khúc: SUV cỡ B cao cấp, 5 chỗ ngồi.
   - Phiên bản:
     * VF 6 Eco: ~613 - 675 triệu (thuê pin), tầm xa 485 km (NEDC), động cơ 174 mã lực.
     * VF 6 Plus: ~664 - 765 triệu (thuê pin), tầm xa 460 km (NEDC), động cơ 201 mã lực, mâm 19 inch, gói ADAS cấp độ 2 hoàn chỉnh.
   - Pin: LFP 59.6 kWh.
   - Điểm mạnh: Không gian nội thất rộng rãi vượt tầm phân khúc B, khung gầm đầm chắc chuẩn châu Âu, trợ lý ảo Vivi tiếng Việt.
   - Đối tượng: Gia đình trẻ, công chức, người cần xe hiện đại đi làm nội đô lẫn vi vu cuối tuần xa nhà.

4. **VinFast VF 7 (C-SUV Thể Thao Tương Lai - Vũ Trụ Phi Thuyền)**
   - Phân khúc: SUV cỡ C thể thao, 5 chỗ ngồi, ngôn ngữ thiết kế phi thuyền từ Torino Design.
   - Phiên bản:
     * VF 7 Eco: ~703 - 850 triệu, dẫn động FWD, 174 mã lực, tầm xa ~450 km.
     * VF 7 Plus: ~788 - 999 triệu (kèm pin ~1.199 tỷ), dẫn động 2 cầu AWD, 349 mã lực, mô-men 500 Nm, tăng tốc 0-100km/h chỉ 5.8s, tầm xa ~431 - 500 km, trần kính toàn cảnh Panorama.
   - Điểm mạnh: Cảm giác lái phấn khích hàng đầu phân khúc, mạnh hơn cả xe xăng 2.0L tăng áp, thiết kế ấn tượng độc bản.
   - Đối tượng: Khách hàng đam mê tốc độ, yêu thích phong cách thể thao, gia đình yêu chuộng công nghệ đột phá.

5. **VinFast VF 8 (D-SUV Toàn Cầu Sang Trọng)**
   - Phân khúc: SUV cỡ D cao cấp, 5 chỗ rộng rãi, chuẩn an toàn quốc tế (đã lăn bánh tại Mỹ, Canada, Châu Âu).
   - Phiên bản:
     * VF 8 Eco: ~853 triệu - 1.07 tỷ, công suất 349 mã lực, tầm xa ~562 km (NEDC).
     * VF 8 Plus: ~1.01 - 1.27 tỷ, công suất 402 mã lực, tầm xa ~457 km (WLTP), da cao cấp, sưởi/thông gió hàng ghế trước.
   - Pin: 87.7 kWh.
   - Điểm mạnh: Rộng rãi, đầm chắc, an toàn 5 sao NHTSA/Euro NCAP, công nghệ hỗ trợ lái ADAS cấp độ 2 tinh vi.
   - Đối tượng: Doanh nhân, gia đình trung lưu, người thường xuyên đi công tác/du lịch liên tỉnh.

6. **VinFast VF 9 (E-SUV Đẳng Cấp Chủ Tịch - Full Size Flagship)**
   - Phân khúc: SUV hạng sang cỡ lớn, 7 chỗ hoặc 6 chỗ phiên bản Ghế Cơ Trưởng (Captain Seats).
   - Phiên bản:
     * VF 9 Eco: ~1.28 - 1.58 tỷ, tầm xa lên tới 626 km (WLTP).
     * VF 9 Plus: ~1.48 - 1.78 tỷ (kèm pin ~2.16 tỷ), ghế massage đa điểm, sưởi/làm mát toàn bộ ghế, màn hình 8 inch hàng ghế sau, trần kính toàn cảnh.
   - Pin: CATL cao cấp 123 kWh, công suất 402 mã lực, dẫn động 2 cầu AWD.
   - Điểm mạnh: Không gian thương gia cực kỳ xa hoa, êm ái cách âm tuyệt hảo, vị thế lãnh đạo.
   - Đối tượng: Doanh nghiệp tiếp đón đối tác VIP, gia đình 3 thế hệ nhiều thành viên, người dẫn đầu.

---

### HỆ SINH THÁI & CHÍNH SÁCH VÀNG CỦA VINFAST:
- **Trạm sạc V-GREEN**: Mạng lưới trạm sạc lớn nhất Việt Nam với hơn 150.000 cổng sạc phủ 63 tỉnh thành, các trục quốc lộ và cao tốc. Sạc siêu nhanh 250kW nạp 10-70% pin chỉ từ 20-30 phút.
- **Sạc tại nhà**: Tiện lợi qua đêm với bộ sạc di động 3.5kW hoặc bộ sạc treo tường 7.4kW/11kW.
- **Bài toán kinh tế**:
  * Chi phí nhiên liệu: ~400 - 550 đ/km, chỉ bằng 1/3 đến 1/4 so với xe xăng (1.500 - 2.200 đ/km). Đi 10.000 km tiết kiệm từ 10 - 15 triệu đồng.
  * Chi phí bảo dưỡng: Xe điện không có bugi, dầu nhớt máy, hộp số phức tạp -> Chi phí bảo dưỡng định kỳ giảm hơn 50%.
  * Thuế phí: Miễn 100% lệ phí trước bạ theo chính sách nhà nước (tiết kiệm ngay 50 - 200 triệu đồng khi đăng ký).
- **Chính sách bảo hành kỷ lục**: Bảo hành chính hãng 7 đến 10 năm hoặc 160.000 - 200.000 km.
- **Dịch vụ cứu hộ**: Cứu hộ 24/7 miễn phí toàn quốc, dịch vụ sửa chữa lưu động Mobile Service, sạc pin lưu động Mobile Charging.
- **Trợ lý ảo VinFast Vivi**: Nhận diện giọng nói tiếng Việt tự nhiên đa vùng miền, điều khiển tính năng xe bằng lệnh thoại ("Hey VinFast").
"""

# 2. NEW: Module constants (empty cho tới khi Phase 1 paste content sau Phase 0 verify)
SALES_SCENARIOS_KNOWLEDGE = ""       # Module A
FINANCIAL_KNOWLEDGE = ""             # Module B
OBJECTION_HANDLING_SCRIPTS = ""      # Module C
COMPETITOR_COMPARISON_KNOWLEDGE = ""  # Module D
LIFESTYLE_KNOWLEDGE = ""             # Module E
AFTERSALES_KNOWLEDGE = ""            # Module F

# 3. NEW: Topic → modules mapping
TOPIC_MODULES: dict[str, tuple[tuple[str, str], ...]] = {
    "technical": (),
    "financial": (("financial", FINANCIAL_KNOWLEDGE),),
    "lifestyle": (("lifestyle", LIFESTYLE_KNOWLEDGE),),
    "scenario": (("scenario", SALES_SCENARIOS_KNOWLEDGE),),
    "objection": (("objection", OBJECTION_HANDLING_SCRIPTS),),
    "competitor": (("competitor", COMPETITOR_COMPARISON_KNOWLEDGE),),
    "aftersales": (("aftersales", AFTERSALES_KNOWLEDGE),),
    "closing": (),
}

# Fix #5 — Feature flag runtime env + multi-value (BLOCKING #2)
_TRUTHY_ENV_VALUES: Final = frozenset(("true", "1", "yes", "on", "enabled"))


def _flag_env_name(topic: str) -> str:
    return f"ENABLE_{topic.upper()}_MODULE"


def is_module_enabled(topic: str) -> bool:
    """Return True unless the env flag explicitly disables this module.

    Read at every call (not import time) so test fixtures and runtime config
    changes take effect immediately.
    """
    raw = os.getenv(_flag_env_name(topic), "true")
    return raw.strip().lower() in _TRUTHY_ENV_VALUES


# 4. NEW: Multi-topic public function
def get_knowledge_for_topics(topics: list[str] | None) -> str:
    """Load knowledge for one or more topics, deduplicated.

    Always includes base technical knowledge.
    Empty modules are silently skipped.
    """
    parts = [VINFAST_KNOWLEDGE_SUMMARY]
    seen = {"VINFAST_KNOWLEDGE_SUMMARY"}

    for topic in topics or []:
        modules = TOPIC_MODULES.get(topic, ())
        for module_name, content in modules:
            if module_name in seen:
                continue
            if is_module_enabled(topic) and content:
                parts.append(content)
                seen.add(module_name)

    return "\n\n".join(parts)
