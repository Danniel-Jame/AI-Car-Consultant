"""VinFast Domain Knowledge & Catalog Reference for AI Car Consultant.

Cung cấp thông tin chuẩn xác, đầy đủ về toàn bộ dải xe điện VinFast,
hệ sinh thái sạc V-GREEN, chi phí vận hành và chính sách bán hàng.
"""

from __future__ import annotations

import os
from typing import Final

VINFAST_KNOWLEDGE_SUMMARY = """
### DẢI SẢN PHẨM Ô TÔ ĐIỆN VINFAST CHÍNH THỨC (THEO CATALOG DB ĐÃ XÁC MINH):

1. **VinFast VF 3 (Mini-eSUV Đô Thị Cá Tính)**
   - Phân khúc: Xe điện mini đô thị, 4 chỗ ngồi.
   - Giá niêm yết: 285 triệu VNĐ (bản Eco / Tiêu chuẩn), 304 triệu VNĐ (bản Plus).
   - Quãng đường di chuyển: 215 km/lần sạc (NEDC).
   - Pin: LFP 18.64 kWh, sạc nhanh 10-70% trong ~36 phút.
   - Màu sắc ngoại thất: 9 màu đa dạng (4 màu cơ bản: Trắng Brahminy White, Đỏ Crimson Red, Xanh Electric Blue, Xám Neptune Grey; 5 màu nâng cao 2 tông nóc trắng: Vàng nóc trắng, Hồng tím nóc trắng, Xanh lá nhạt nóc trắng, Xanh lam nóc trắng, Xanh ngọc nóc trắng).
   - Điểm mạnh: Nhỏ gọn, linh hoạt luồn lách phố hẹp, gầm cao 191mm vượt vỉa hè/ngập nước nhẹ, chi phí lăn bánh siêu rẻ.
   - Đối tượng: Người trẻ tuổi, người mua xe lần đầu, gia đình cần thêm xe thứ hai đi chợ/đưa đón con.

2. **VinFast VF 5 Plus (A-SUV Đa Dụng Quốc Dân)**
   - Phân khúc: SUV đô thị hạng A, 5 chỗ ngồi rộng rãi.
   - Giá niêm yết: 496 triệu VNĐ.
   - Quãng đường di chuyển: 326 km/lần sạc (NEDC).
   - Động cơ: 134 mã lực, mô-men xoắn 135 Nm.
   - Pin: LFP 37.23 kWh, sạc nhanh 10-70% trong 30 phút.
   - Màu sắc: 5 màu ngoại thất cơ bản (Trắng Brahminy White, Bạc Desat Silver, Xanh VinFast Blue, Đỏ Crimson Red, Xám Neptune Grey) và các tùy chọn phối nóc 2 màu thời trang.
   - Công nghệ: Cảnh báo điểm mù, cảnh báo phương tiện cắt ngang phía sau, cảm biến lùi, phanh khẩn cấp.
   - Đối tượng: Gia đình nhỏ 3-4 người, người mới lái, chạy dịch vụ công nghệ (Xanh SM/Grab) hiệu quả kinh tế cao nhất.

3. **VinFast Herio Green (A-SUV Chuyên Dụng B2B / Dịch Vụ - Có Trong Catalog Hệ Thống)**
   - Phân khúc: SUV hạng A 5 chỗ, phiên bản tối ưu kinh tế cho khách dịch vụ và khách thực dụng.
   - Phiên bản & Giá: Herio Green Tiêu chuẩn - 1 (GA1QV: 469 triệu VNĐ), Herio Green Tiêu chuẩn - 2 (GA1XV: 450 triệu VNĐ).
   - Quãng đường di chuyển: 326 km/lần sạc (NEDC), pin 37.23 kWh.
   - Lưu ý: Herio Green là mẫu xe chính thức trong hệ sinh thái VinFast (cùng dòng B2B Green như Minio Green 188tr, Nerio Green 668tr, Limo Green 699tr). Khi so sánh xe, luôn công nhận và so sánh nhất quán theo dữ liệu catalog.

4. **VinFast VF 6 (B-SUV Thời Thượng Đẳng Cấp)**
   - Phân khúc: SUV cỡ B cao cấp, 5 chỗ ngồi.
   - Phiên bản & Giá:
     * VF 6 Eco: 646 triệu VNĐ, công suất 130 kW (174 mã lực), pin 59.6 kWh, tầm xa 485 km (NEDC).
     * VF 6 Plus: 699 triệu VNĐ, công suất 150 kW (201 mã lực), pin 59.6 kWh, tầm xa 460 km (NEDC), mâm 19 inch, có Camera 360 độ và ADAS cấp 2.
   - Màu sắc ngoại thất: 5 màu sang trọng (Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Xanh VinFast Blue, Đỏ Crimson Red). Nội thất da cao cấp màu Đen hoặc Nâu Moka.
   - Điểm mạnh: Không gian nội thất rộng rãi vượt tầm phân khúc B, khung gầm đầm chắc chuẩn châu Âu, trợ lý ảo Vivi tiếng Việt.
   - Thông số lội nước: Hiện tại chưa có số liệu công bố chính thức về độ sâu lội nước theo milimet (mm) trong catalog của VinFast cho VF 6, pin đạt chuẩn kháng nước IP67.

5. **VinFast VF 7 (C-SUV Thể Thao Tương Lai - Vũ Trụ Phi Thuyền)**
   - Phân khúc: SUV cỡ C thể thao, 5 chỗ ngồi, ngôn ngữ thiết kế phi thuyền từ Torino Design.
   - Phiên bản & Giá:
     * VF 7 Eco: 740 triệu VNĐ, dẫn động FWD, 174 mã lực, tầm xa ~440 km.
     * VF 7 Plus (trần thép): 830 triệu VNĐ, dẫn động FWD (cầu trước).
     * VF 7 Plus (trần kính): 850 triệu VNĐ, dẫn động FWD (cầu trước theo catalog chuẩn: VF 7 Plus trần kính Tiêu chuẩn 2 FWD), tầm xa 504 km, có trang bị trần kính toàn cảnh (panoramic glass roof).
   - Bảo hành pin: VF 7 được bảo hành pin chính hãng 8 năm hoặc 160.000 km.
   - Màu sắc ngoại thất: 6 màu độc đáo (Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Đen Jet Black, Xanh VinFast Blue, Đỏ Crimson Red).

6. **VinFast VF 8 (D-SUV Toàn Cầu Sang Trọng)**
   - Phân khúc: SUV cỡ D cao cấp, 5 chỗ rộng rãi, chuẩn an toàn quốc tế.
   - Phiên bản & Giá:
     * VF 8 Eco: 898 triệu VNĐ, công suất 349 mã lực, pin 87.7 kWh, tầm xa 635 km (NEDC) - là mẫu xe điện có tầm xa nhất trong tầm giá dưới 1 tỷ đồng. Trang bị Camera 360 độ (theo catalog).
     * VF 8 Plus: 1.079 tỷ VNĐ, công suất 402 mã lực, tầm xa 475 km (WLTP), có trần kính toàn cảnh (panoramic glass roof), sưởi/thông gió hàng ghế trước.
   - Màu sắc ngoại thất: 6 màu đẳng cấp (Trắng Brahminy White, Bạc Desat Silver, Xám Neptune Grey, Đen Jet Black, Xanh VinFast Blue, Đỏ Crimson Red).

7. **VinFast VF 9 (E-SUV Đẳng Cấp Chủ Tịch - Full Size Flagship)**
   - Phân khúc: SUV hạng sang cỡ lớn, 7 chỗ hoặc 6 chỗ phiên bản Ghế Cơ Trưởng (Captain Seats).
   - Phiên bản & Giá:
     * VF 9 Eco: 1.348 tỷ VNĐ, tầm xa 626 km (WLTP), 7 chỗ ngồi.
     * VF 9 Plus 7 chỗ: 1.529 tỷ VNĐ, ghế massage đa điểm, sưởi/làm mát toàn bộ ghế, màn hình 8 inch hàng ghế sau, trần kính toàn cảnh.
     * VF 9 Plus 6 chỗ (Ghế cơ trưởng): 1.561 tỷ VNĐ, tiện nghi VIP hàng ghế hai.
   - Pin: CATL cao cấp 123 kWh, công suất 402 mã lực, dẫn động 2 cầu AWD.

8. **Các Mẫu Xe Khác Trong Danh Mục & Quy Tắc Tính Năng:**
   - **VinFast VF 2**: Giá niêm yết 188 triệu VNĐ, 210 km/lần sạc. Lưu ý kỹ thuật: VF 2 KHÔNG có hỗ trợ khởi hành ngang dốc (Hill Start Assist) và KHÔNG có cảm biến lùi.
   - **VinFast Minio Green**: 188 triệu VNĐ, tầm xa 210 km.
   - **VinFast Nerio Green**: 668 triệu VNĐ, tầm xa 277 km.
   - **VinFast Limo Green**: 699 triệu VNĐ, tầm xa 457 km, 7 chỗ ngồi.
   - **VinFast VF MPV 7**: 750 triệu VNĐ, 7 chỗ ngồi, tầm xa 450 km.
   - **VinFast EC VAN**: 248 - 306 triệu VNĐ, tầm xa 175 km, là dòng xe tải van chở hàng 2 chỗ ngồi chuyên dụng, KHÔNG gợi ý cho khách mua xe gia đình/cá nhân thông thường.
   - **VinFast VF e34**: Mẫu SUV điện cỡ C đầu tiên. Về trang bị camera lùi của VF e34: Hiện trong catalog chưa có dữ liệu xác nhận, phải trả lời rõ "chưa có dữ liệu xác minh", tuyệt đối không khẳng định bừa.
   - **Lạc Hồng (Lạc Hồng 800S, 900S, 900 LX)**: Là các dòng xe chưa phân phối thương mại chính thức / chưa có dữ liệu giá và thông số được công bố. TUYỆT ĐỐI KHÔNG BỊA ĐẶT GIÁ hay thông số, phải nói rõ là chưa có dữ liệu xác nhận.
   - **VinFast VF Wild**: Xe bán tải điện ý tưởng (Concept ra mắt tại CES 2024). Tầm hoạt động: thuần điện >250 km, tổng thể hỗn hợp REEV đạt >1.000 km. Chưa mở nhận cọc và chưa công bố giá bán thương mại chính thức.
   - **Xe xăng (Fadil, Lux A2.0, Lux SA2.0, President)**: Ngừng sản xuất từ 7/2022 để tập trung 100% thuần điện. Cam kết cung cấp phụ tùng và bảo dưỡng chính hãng 10 năm (đến sau 2032).
   - **Hệ Sinh Thái Xe Máy Điện & Xe Buýt Điện VinBus**: Evo 200, Feliz S, Klara S, Vento S, Theon S (tầm xa tới 200+ km); hotline 1900 23 23 89.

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

# 2. NEW: Module constants (populated in Phase 1)
SALES_SCENARIOS_KNOWLEDGE = """### TÌNH HUỐNG SỬ DỤNG & GỢI Ý CHIẾN LƯỢC SALES:

━━━ KHÁCH CHẠY GRAB / XANH SM / DỊCH VỤ ━━━
→ Ưu tiên: VF 5 Plus (TCO tốt nhất thị trường)
→ Lý do số: Chi phí ~400đ/km vs xăng 1.800đ/km = tiết kiệm 1.400đ/km
→ Tính toán: 200km/ngày × 1.400đ × 25 ngày = tiết kiệm ~7 triệu/tháng
→ Thêm: Miễn lệ phí trước bạ (tiết kiệm ngay 24-27 triệu khi lăn bánh)
→ Chốt: "Anh hoàn vốn đầu tư xe trong vòng 18-24 tháng từ tiền tiết kiệm nhiên liệu"

━━━ KHÁCH ĐI ĐƯỜNG NÚI / TÂY NGUYÊN / ĐÈO DỐC ━━━
→ Cảnh báo: Đèo dốc tiêu hao pin nhanh hơn 20-30% so với đường bằng
→ Ưu tiên: VF 7 Plus AWD (2 cầu, 349 mã lực, kiểm soát lực kéo đỉnh cao)
→ Hoặc: VF 8 Eco (87.7 kWh, tầm xa 562km — đủ dùng trên hầu hết cung đường)
→ Lời khuyên: Lắp sạc 11kW tại nhà để sạc đêm
→ Data V-GREEN: Trạm sạc có tại Đà Lạt, Pleiku, Buôn Ma Thuột, Bảo Lộc

━━━ KHÁCH PHỐ HẸP / NGÕ CỤT / ĐÔ THỊ CŨ ━━━
→ Ưu tiên: VF 3 (kích thước nhỏ gọn 3.190mm — bán kính quay đầu cực nhỏ, cực kỳ linh hoạt dễ quay đầu trong ngõ nhỏ phố cổ)
→ Hoặc: VF 5 Plus (3.965mm — nhỏ gọn, gầm 175mm qua vỉa hè tốt)
→ Điểm mạnh: Kích thước nhỏ gọn, bán kính quay vòng hẹp, cảm biến lùi, camera lùi giúp đỗ xe ngõ hẹp cực tiện

━━━ KHÁCH ĐI XA / LIÊN TỈNH ━━━
→ Ưu tiên: VF 8 Eco (562km NEDC) hoặc VF 9 (626km WLTP)
→ Cho VF 6: Tầm xa 485km — đủ Hà Nội - Vinh không cần sạc giữa đường
→ V-GREEN cao tốc: Trạm sạc mỗi 60-80km trên các tuyến Bắc-Nam, Bắc-Tây

━━━ KHÁCH GIA ĐÌNH 3 THẾ HỆ ━━━
→ Ưu tiên: VF 9 (7 chỗ, hàng 3 rộng, bước lên xuống thấp, không gian lớn)
→ Hoặc: VF 7 Eco 5 chỗ nếu chỉ 2 thế hệ
→ Nhấn mạnh: Ghế hàng 3 có thể gấp phẳng mở rộng không gian chở hàng

━━━ KHÁCH CHẠY XE THỨ 2 / PHỤ ━━━
→ Ưu tiên: VF 3 (~240 triệu thuê pin — rẻ nhất)
→ Usecase: Đưa đón con, đi chợ, việc vặt nội ô — không cần pin lớn
→ Lợi thế: Sạc nhờ điện nhà, chi phí ~10.000đ/ngày di chuyển 30-40km

━━━ KHÁCH MUA XE TẶNG (Vợ, Mẹ, Quà) ━━━
→ Vợ trẻ đi làm: VF 6 Eco màu Pastel/Trắng — hiện đại, an toàn ADAS
→ Mẹ/Người cao tuổi: VF 5 Plus — gầm không quá cao, bước lên dễ, cảm biến đầy đủ
→ Điểm nhấn: Ghế lái chỉnh điện, bước vào xe nhẹ nhàng, camera lùi cực rõ

━━━ KHÁCH NGƯỜI CAO TUỔI / LÁI MỚI ━━━
→ Ưu tiên: VF 5 Plus hoặc VF 6 Eco
→ Lý do: Tay lái nhẹ (trợ lực điện), không tiếng ồn, cảnh báo va chạm tự động
→ Cảnh báo điểm mù: Rất quan trọng cho người phản xạ chậm
→ Sạc: Chỉ cần cắm sạc nhà ban đêm — đơn giản hơn đi đổ xăng

━━━ KHÁCH CŨ MUỐN ĐỔI XE / NÂNG CẤP ━━━
Tình huống: "Tôi đang dùng VF 5, muốn lên đời VF 6 hoặc VF 7"
- Hỏi: "Anh/chị đang dùng VF 5 được bao lâu, cảm nhận thế nào?"
- Phân tích upgrade value: "Lên VF 6 thêm ~180tr, được thêm..."
  * Tầm xa 485km (vs 326km của VF 5) → phù hợp đi xa hơn
  * Không gian nội thất rộng hơn đáng kể (B-SUV vs A-SUV)
  * ADAS cấp độ 2 đầy đủ vs cơ bản của VF 5
- Giá trị xe cũ: "VF 5 secondhand hiện ~300-380tr tùy km"
- Tip: Khách cũ VinFast đã tin tưởng thương hiệu → focus upgrade value

━━━ MUA XE CHO CÔNG TY / FLEET PURCHASE ━━━
Tình huống: "Công ty tôi cần 5-10 xe cho đội ngũ kinh doanh"
- Đây là B2B deal — không tư vấn như khách cá nhân
- Gợi ý: VF 5 Plus (tiết kiệm vận hành), VF 6 Eco (đại diện, đẳng cấp)
- Ưu đãi fleet: "Đặt hàng từ 5 xe trở lên có chính sách giá riêng — em kết nối với bộ phận B2B VinFast"
- Closing: LUÔN escalate về tư vấn viên/B2B team

━━━ HỎI THỦ TỤC ĐĂNG KÝ / THỜI GIAN GIAO XE ━━━
- Thời gian giao xe: Thường 2-6 tuần sau khi đặt cọc tùy model và màu sắc
- Thủ tục đăng ký: VinFast hỗ trợ đăng ký trọn gói — khách cung cấp CCCD, hộ khẩu
- Đăng ký biển số: VinFast làm dịch vụ, khách không cần tự đi
- Chi phí đăng ký: Cố định ~5-10tr tùy tỉnh thành
- Disclaimer: Thời gian và quy trình có thể thay đổi — showroom xác nhận

━━━ KHÁCH CÓ XE XĂNG MUỐN BÁN LẤY TIỀN MUA VINFAST ━━━
- Không định giá xe cũ (ngoài tầm) — "Đăng MuaBanNhanh/OLX hoặc nhờ đại lý định giá"
- Focus: Bridge về deal mới — "Giả sử anh/chị bán Vios được ~350-400tr, cộng ~250-300tr là đủ VF 6 Eco thuê pin"
- Không bao giờ tự định giá xe cũ

━━━ KHÁCH HỎI VỀ XE CHỞ HÀNG / BÁN HÀNG LƯU ĐỘNG ━━━
- VF 6 Plus hoặc VF 7 Eco: Cốp sau rộng, hàng ghế sau có thể gập xuống
- VF 9: Hàng 3 gấp phẳng 100% → thể tích cốp rất lớn khi gập
- Nếu chở hàng nhiều: Thành thật — "VinFast hiện chưa có dòng xe tải / van điện — với nhu cầu chở hàng thương mại, anh/chị cần cân nhắc thêm ạ"
"""

FINANCIAL_KNOWLEDGE = """### TÀI CHÍNH & TÍNH TOÁN CHI PHÍ:

━━━ TRẢ GÓP ━━━
• Thông thường: Vay 70% giá xe, kỳ hạn 5-7 năm, lãi suất ~7-9%/năm (VPBank, VinFast Finance)
• VF 5 Plus (~470tr): Trả trước ~141tr, góp ~6-7tr/tháng (60 tháng)
• VF 6 Eco (~650tr): Trả trước ~195tr, góp ~8.5-9tr/tháng (60 tháng)
• VF 7 Eco (~850tr): Trả trước ~255tr, góp ~11-12tr/tháng (60 tháng)
• Chương trình: VinFast Finance thường có ưu đãi lãi suất 0% trong 3-6 tháng đầu

━━━ THUÊ PIN vs MUA PIN ━━━
THUÊ PIN:
• Lợi: Giá mua xe thấp hơn 70-100 triệu ban đầu
• Chi phí thuê: ~1.5 - 2.5 triệu/tháng tùy model (VF5: ~1.5tr, VF9: ~2.5tr)
• Lợi ích: VinFast bảo hành pin trọn đời
• Phù hợp: Khách ít tiền mặt, chạy ít dưới 1.000km/tháng

MUA PIN (Kèm pin):
• Lợi: Không phí thuê hàng tháng, sở hữu tài sản trọn vẹn
• Break-even: Nếu đi > 1.500km/tháng → mua pin hoàn vốn trong ~4-5 năm
• Phù hợp: Khách đi nhiều, ổn định tài chính

━━━ LỆ PHÍ TRƯỚC BẠ (ĐÃ MIỄN 100%) ━━━
• VF 3: Tiết kiệm ~12-16 triệu
• VF 5 Plus: Tiết kiệm ~23-27 triệu
• VF 6: Tiết kiệm ~30-38 triệu
• VF 7: Tiết kiệm ~42-50 triệu
• VF 8: Tiết kiệm ~54-60 triệu
• VF 9: Tiết kiệm ~78-106 triệu

━━━ BẢO HIỂM ━━━
• Bảo hiểm bắt buộc (TNDS): ~400-500k/năm
• Bảo hiểm vật chất (thân vỏ): ~1-2% giá xe/năm
• VF 6 Eco: ~650tr × 1.5% = ~9.75 triệu/năm bảo hiểm thân vỏ
• Tip: VinFast có gói bảo hiểm kết hợp, thường rẻ hơn mua riêng lẻ

━━━ TCO 5 NĂM SO SÁNH (VF 6 Eco vs Toyota Corolla Cross) ━━━
                    VF 6 Eco         Corolla Cross
Giá mua:            650 triệu        850 triệu
Tiết kiệm trước bạ: -33 triệu        0
Nhiên liệu 5 năm:   ~22 triệu       ~110 triệu (10.000km/năm)
Bảo dưỡng 5 năm:    ~8 triệu        ~25 triệu
Tổng 5 năm:         ~647 triệu      ~985 triệu
→ TIẾT KIỆM:        ~338 triệu trong 5 năm (chưa tính giá trị đổi lại)
"""

OBJECTION_HANDLING_SCRIPTS = """### XỬ LÝ PHẢN ĐỐI (OBJECTION HANDLING):

━━━ "XE VIỆT NAM KHÔNG BỀN NHƯ XE NHẬT" ━━━
Script đúng:
"Dạ em hiểu lo lắng của anh/chị! Để khách quan:
• VF 8 đạt 5 sao an toàn NHTSA (Mỹ) và Euro NCAP — cùng tiêu chuẩn Toyota/Honda
• VinFast đang bán xe tại Mỹ, Canada, Đức, Pháp, Hà Lan — các thị trường kiểm định nghiêm ngặt nhất
• Bảo hành 7-10 năm — dài hơn Toyota (5 năm) và Honda (3 năm)
• 200.000+ khách hàng VinFast trên toàn cầu đang dùng xe hàng ngày
Anh/chị có muốn em cho xem thêm kết quả kiểm định độc lập không ạ?"

━━━ "SỢ HẾT PIN GIỮA ĐƯỜNG" (RANGE ANXIETY) ━━━
Script đúng:
"Dạ nỗi lo này hoàn toàn tự nhiên! Nhưng thực tế:
• V-GREEN có 150.000+ cổng sạc — cứ 3-4 km có 1 điểm sạc tại đô thị
• Sạc siêu nhanh 250kW: 20 phút sạc được 200km — nhanh hơn dừng ăn sáng!
• Ứng dụng VinFast: Báo pin thấp từ xa, chỉ đường tới trạm sạc gần nhất tự động
• Cứu hộ 24/7 miễn phí: Nếu hết pin, VinFast sạc lưu động tới tận nơi
• Thực tế: 95% người dùng chỉ sạc tại nhà ban đêm, không bao giờ dùng trạm công cộng
Anh/chị đi đoạn đường nào xa nhất mỗi ngày, em tính giúp tầm xa xe phù hợp nhé?"

━━━ "XE ĐIỆN PIN MAU HỎNG, 5 NĂM PHẢI THAY" ━━━
Script đúng:
"Đây là hiểu lầm phổ biến ạ!
• Pin xe điện hiện đại (LFP/CATL) giảm tối đa 20% sau 10 năm — không phải hết hẳn
• VinFast bảo hành pin 7-10 năm hoặc 160.000-200.000 km
• Nếu hỏng trong thời gian bảo hành: VinFast thay pin MIỄN PHÍ
• Gói thuê pin: VinFast bảo hành pin trọn đời không giới hạn km
• Taxi Xanh SM chạy hàng trăm km/ngày đã vận hành 3+ năm — pin vẫn bình thường"

━━━ "SHOWROOM VINFAST ÍT, SỬA KHÓ Ở TỈNH" ━━━
Script đúng:
"Dạ thực tế VinFast đang mở rộng rất nhanh ạ:
• Hiện có 100+ showroom và trung tâm bảo hành trên 63 tỉnh thành
• Mobile Service: Kỹ thuật viên đến tận nhà sửa chữa — không cần đến showroom
• OTA Update: Cập nhật phần mềm xe qua wifi — như update điện thoại, ở nhà cũng được
• Cứu hộ 24/7: Gặp sự cố đường xa — gọi VinFast, họ đến trong 60 phút
Anh/chị ở khu vực nào, em tra giúp showroom và trạm bảo hành gần nhất nhé?"

━━━ "XE ĐIỆN MẤT GIÁ NHANH" ━━━
Script đúng:
"Dạ thực ra thị trường xe điện VN đang chứng minh ngược lại:
• VF 8, VF 9 secondhand vẫn giữ giá tốt — thị trường xe điện cũ đang hình thành
• Xe xăng mất giá 10-15% ngay khi lăn bánh — xe điện VinFast mất giá chậm hơn
• Tiết kiệm 300-400 triệu chi phí vận hành 5 năm bù đắp hơn giá trị hao mòn
• Xu hướng toàn cầu: Chính sách cấm xe xăng 2030-2035 → xe xăng cũ sẽ khó bán hơn"

━━━ "GIẮC SẠC KHÁC NHAU, SAO SẠC ĐƯỢC?" ━━━
Script đúng:
"VinFast dùng cổng CCS2 — chuẩn quốc tế châu Âu, tương thích với hầu hết trạm sạc
Bộ sạc di động kèm xe dùng được ổ điện gia dụng thông thường (220V)
Tất cả trạm V-GREEN đều tương thích hoàn toàn với mọi model VinFast"
"""

COMPETITOR_COMPARISON_KNOWLEDGE = """### SO SÁNH VỚI PHÂN KHÚC XE XĂNG (Khách quan, không nói xấu):

━━━ VF 6 Eco vs TOYOTA COROLLA CROSS ━━━
| Tiêu chí        | VF 6 Eco          | Corolla Cross      |
| Giá             | ~650-675tr        | ~820-970tr         |
| Động cơ         | 174hp điện        | 138hp xăng hybrid  |
| Chi phí/km      | ~400-500đ         | ~1.000-1.200đ      |
| ADAS            | Cấp độ 2 đầy đủ  | Cấp độ 1 (Toyota Safety Sense) |
| Bảo hành        | 7 năm             | 5 năm              |
| Lệ phí trước bạ | Miễn 100%         | Đóng đầy đủ        |
Lời khuyên: Nếu ưu tiên thương hiệu Nhật → Corolla Cross. Nếu ưu tiên chi phí + công nghệ → VF 6

━━━ VF 5 Plus vs KIA MORNING / HYUNDAI GRAND i10 ━━━
VF 5 Plus nhỉnh hơn đáng kể về không gian (A-SUV vs A-sedan)
Chi phí vận hành VF 5 thấp hơn ~60% so với Morning chạy xăng
Giá VF 5 (~470tr) tương đương Morning bản cao — nhưng phân khúc SUV

━━━ XE ĐIỆN vs XE XĂNG CHUNG ━━━
Không nên: So sánh theo kiểu "xe xăng tệ"
Nên: Tập trung vào use case khách hàng
• Khách đi nhiều + ổn định → xe điện rõ ràng tiết kiệm hơn
• Khách ở vùng sâu, trạm sạc ít → xe xăng vẫn có ưu thế
• Khách thường đi xa liên tỉnh hàng ngày → cần tính toán route trạm sạc
"""

LIFESTYLE_KNOWLEDGE = """### TÌNH HUỐNG LIFESTYLE & CÁ NHÂN:

━━━ PHONG THỦY, NGŨ HÀNH & MÀU SẮC XE VINFAST ━━━
Nguyên tắc vàng: Chọn xe theo màu Tương Sinh (vượng tài lộc, bình an nhất) hoặc Tương Hợp (hài hòa, thuận lợi), hạn chế màu Tương Khắc.

1. MỆNH KIM:
• Năm sinh phổ biến: 1984 (Giáp Tý), 1985 (Ất Sửu), 1992 (Nhâm Thân), 1993 (Quý Dậu), 2000 (Canh Thìn), 2001 (Tân Tỵ)...
• Tương hợp (Kim - Kim): Màu Trắng Ngọc Trai (Pearl White), Bạc / Bạc Ánh Kim, Xám Granite (VF 8, VF 9).
• TƯƠNG SINH (Thổ sinh Kim - CỰC TỐT): Vàng cát, Vàng ánh kim (Golden Bronze - VF 8, VF 9), Nâu đất / Sand Brown (VF 6), Be Champagne (VF 5 Plus).
• Tương khắc (Hỏa khắc Kim - Nên tránh): Đỏ, Hồng, Tím, Cam.
• Dòng xe gợi ý: VF 8 Trắng Ngọc Trai, VF 9 Xám Granite, VF 6 Sand Brown, VF 5 Be Champagne.

2. MỆNH MỘC:
• Năm sinh phổ biến: 1980 (Canh Thân), 1981 (Tân Dậu), 1988 (Mậu Thìn), 1989 (Kỷ Tỵ), 2002 (Nhâm Ngọ), 2003 (Quý Mùi)...
• Tương hợp (Mộc - Mộc): Xanh lá cây (Sage Green - VF 6), Xanh bạc hà / Xanh Mint (VF 3).
• TƯƠNG SINH (Thủy sinh Mộc - CỰC TỐT): Đen huyền bí (Midnight Black - VF 7, VF 8, VF 9), Xanh biển sâu (Deep Ocean - VF 9), Xanh đen, Xanh dương đậm (Blue Storm - VF 6).
• Tương khắc (Kim khắc Mộc - Nên tránh): Trắng, Bạc ánh kim, Xám sáng.
• Dòng xe gợi ý: VF 6 Sage Green, VF 7 Midnight Black, VF 9 Deep Ocean, VF 6 Blue Storm.

3. MỆNH THỦY:
• Năm sinh phổ biến: 1974 (Giáp Dần), 1975 (Ất Mão), 1982 (Nhâm Tuất), 1983 (Quý Hợi), 1996 (Bính Tý), 1997 (Đinh Sửu)...
• Tương hợp (Thủy - Thủy): Đen (Midnight Black), Xanh dương (VinFast Electric Blue), Xanh biển sâu (Deep Ocean - VF 9), Xanh đen / Blue Storm (VF 6).
• TƯƠNG SINH (Kim sinh Thủy - CỰC TỐT): Trắng Ngọc Trai (Pearl White), Xám Bạc, Ghi Granite (VF 8, VF 9, VF 7).
• Tương khắc (Thổ khắc Thủy - Nên tránh): Vàng sậm, Nâu đất.
• Dòng xe gợi ý: VF 7 Midnight Black, VF 6 Blue Storm, VF 8 Trắng Ngọc Trai, VF 9 Deep Ocean.

4. MỆNH HỎA:
• Năm sinh phổ biến: 1986 (Bính Dần), 1987 (Đinh Mão), 1994 (Giáp Tuất), 1995 (Ất Hợi), 2008 (Mậu Tý)...
• Tương hợp (Hỏa - Hỏa): Đỏ (Crimson Red / Passion Red - VF 5, VF 7, VF 8, VF 9), Cam thể thao (Sunset Orange - VF 7), Hồng/Tím Pastel (VF 3).
• TƯƠNG SINH (Mộc sinh Hỏa - CỰC TỐT): Xanh lá cây (Sage Green - VF 6), Xanh lục.
• Tương khắc (Thủy khắc Hỏa - Nên tránh): Đen, Xanh dương đậm.
• Dòng xe gợi ý: VF 5 Passion Red, VF 7 Sunset Orange / Đỏ thể thao, VF 6 Sage Green.

5. MỆNH THỔ:
• Năm sinh phổ biến: 1976 (Bính Thìn), 1977 (Đinh Tỵ), 1990 (Canh Ngọ), 1991 (Tân Mùi), 1998 (Mậu Dần), 1999 (Kỷ Mão)...
• Tương hợp (Thổ - Thổ): Vàng đất, Nâu (Sand Brown - VF 6), Be Champagne (VF 5), Cam Đất (Terracotta / Deep Amber - VF 9 Plus màu nội/ngoại thất cao cấp).
• TƯƠNG SINH (Hỏa sinh Thổ - CỰC TỐT): Đỏ (Crimson Red / Passion Red - VF 5, VF 7), Cam thể thao (Sunset Orange).
• Tương khắc (Mộc khắc Thổ - Nên tránh): Xanh lá cây.
• Dòng xe gợi ý: VF 9 Plus Cam Đất (Terracotta), VF 6 Sand Brown, VF 5 Be Champagne, VF 7 Đỏ Passion.

━━━ XEM NGÀY ĐẸP NHẬN XE & TÂM LÝ BIỂN SỐ ━━━
• Xem ngày tốt / giờ hoàng đạo nhận xe: Showroom VinFast hoàn toàn linh hoạt và hỗ trợ chuẩn bị lễ bàn giao hoa, xe sạch đẹp vào đúng khung giờ đẹp mà khách hàng đã chọn.
• Biển số xe (số 49, 53, số xấu): Giải thích nhẹ nhàng quy trình bấm biển ngẫu nhiên theo biển định danh của CSGT. Động viên khách an tâm: Xe điện VinFast trang bị hệ thống an toàn đạt chuẩn 5 sao quốc tế (NHTSA, Euro NCAP) cùng công nghệ hỗ trợ lái ADAS toàn diện, xe bảo vệ chủ nhân an toàn tuyệt đối trên mọi hành trình — tâm an vạn sự an.
• Phối màu nội thất phong thủy: Khách mệnh Thổ/Kim có thể chọn nội thất da màu Nâu / Be / Terracotta trên VF 8, VF 9; khách mệnh Thủy/Mộc chọn nội thất Đen sang trọng.

━━━ PHỤ NỮ LÁI XE ━━━
Ưu tiên: VF 5 Plus hoặc VF 6 Eco
Lý do: Tay lái nhẹ (trợ lực điện mượt), camera 360 hoặc cảm biến toàn thân, dễ đỗ xe
Màu đẹp: Trắng Ngọc Trai, Xanh Mint, Be Champagne
Không cần xử lý kỹ thuật: Không thay nhớt, không lo xăng cạn, chỉ cắm sạc

━━━ NGƯỜI ĐAM MÊ CÔNG NGHỆ / TECH LOVER ━━━
Ưu tiên: VF 7 Plus hoặc VF 8
Điểm nhấn: OTA updates, Vivi AI voice, màn hình 15.6 inch, HUD, kết nối điện thoại
VF 7 Plus: 0-100km/h trong 5.8s — nhanh hơn BMW 3-series (xe xăng 2.0T)

━━━ DOANH NHÂN / ĐI TIẾP KHÁCH ━━━
Ưu tiên: VF 9 Plus hoặc VF 8 Plus
VF 9: Ghế cơ trưởng Captain Seats massage, màn hình 8 inch hàng ghế sau, êm ái đẳng cấp
Thông điệp: "Đối tác ngồi sau VF 9 biết ngay đây là người có đẳng cấp và am hiểu công nghệ"

━━━ NGƯỜI MỚI LÁI / MỚI CÓ BẰNG ━━━
Ưu tiên: VF 3 hoặc VF 5 Plus
Lý do: Nhỏ gọn, dễ căn, hệ thống cảnh báo tự động giúp lái an toàn hơn
Phanh khẩn cấp tự động: Cứu nguy nếu mất tập trung

━━━ KHÁCH SO SÁNH THƯƠNG HIỆU (Muốn "xịn") ━━━
VF 9 Plus: Sang hơn Lexus RX về công nghệ nội thất, rẻ hơn 30-40%
VF 8: Cùng đẳng cấp với Mercedes GLC nhưng chi phí vận hành chỉ bằng 1/3
"VinFast là thương hiệu xe điện Việt đang bán xe tại showroom ở Los Angeles, Paris, Amsterdam"
"""

AFTERSALES_KNOWLEDGE = """### HẬU MÃI & VẬN HÀNH SAU KHI MUA:

[BẢO DƯỠNG ĐỊNH KỲ]
Chu kỳ: 12.000 km/lần hoặc 12 tháng (tùy cái đến trước)
Chi phí 1 lần bảo dưỡng: ~500.000 - 1.500.000đ (không dầu nhớt, rất rẻ)
Kiểm tra gồm: Lốp xe, phanh, hệ thống điện, phần mềm, điều hòa, lọc cabin
Không cần: Thay dầu nhớt, bugi, lọc gió động cơ — không tồn tại trên xe điện
Showroom bảo dưỡng: 100+ trung tâm dịch vụ VinFast trên 63 tỉnh thành

[OTA UPDATE — CẬP NHẬT PHẦN MỀM QUA WIFI]
Cập nhật tự động qua wifi khi xe đỗ và cắm sạc ban đêm
Không cần mang xe vào showroom để cập nhật phần mềm
Nội dung update: Cải thiện hiệu suất pin, tính năng ADAS, giao diện màn hình, Vivi AI
Lịch sử: VinFast đã OTA 20+ lần kể từ 2022 — xe ngày càng tốt hơn sau khi mua

[BẢO HÀNH — CLAIM THẾ NÀO]
Bảo hành xe: 7 năm hoặc 160.000km (VF 5/6), 10 năm hoặc 200.000km (VF 8/9)
Bảo hành pin thuê: Trọn đời, không giới hạn km
Bảo hành pin mua: 8 năm hoặc 160.000km
Khi cần claim: Liên hệ hotline VinFast 1900 23 23 89 hoặc đến trung tâm bảo hành
Quy trình: Tiếp nhận xe → Chẩn đoán → Sửa/Thay miễn phí nếu trong bảo hành
Thời gian xử lý: Hỏng hóc thông thường 1-3 ngày, thay thế linh kiện lớn 5-14 ngày

[SỰ CỐ TRÊN ĐƯỜNG — GỌI AI]
Hotline cứu hộ VinFast 24/7: 1900 23 23 89
Dịch vụ cứu hộ: Đến trong 60 phút, miễn phí toàn quốc
Xe hết pin: Sạc lưu động tại chỗ (thêm ~50-80km) hoặc kéo về trạm sạc
Tai nạn nhẹ: Gọi bảo hiểm + hotline VinFast để được hỗ trợ kỹ thuật
Ứng dụng: Có thể gọi cứu hộ, theo dõi vị trí cứu hộ trực tiếp trên app

[CHI PHÍ PHỤ TÙNG THAY THẾ PHỔ BIẾN]
Lốp xe: ~1.5-3tr/cái tùy size (tương đương xe xăng)
Má phanh: ~500k-1.5tr/cầu (ít mòn hơn xe xăng vì phanh tái sinh)
Lọc cabin điều hòa: ~200-500k/lần (thay 1-2 năm/lần)
Kính chắn gió: Bảo hiểm thường cover nếu có bảo hiểm thân vỏ
Pin 12V phụ: ~300-500k (thay ~3-5 năm/lần)
"""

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
