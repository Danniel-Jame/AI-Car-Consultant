# Kịch bản test tay — nhánh `stran` (sau merge chatbot từ `main`)

Mục tiêu: kiểm tra bằng tay toàn bộ hệ thống trên Docker sạch, theo ba vai trò
**khách hàng**, **tư vấn viên** và **quản trị viên**, cùng chatbot P088 mới từ `main`.

## 0. Chuẩn bị

### 0.1 Dựng môi trường sạch

```bash
docker compose --profile frontend --profile demo down -v --remove-orphans
docker compose --profile frontend --profile demo up -d --build
```

Chờ `backend` và `frontend` ở trạng thái `healthy`
(`docker compose ps`). Các container `migrate`, `seed`, `seed-demo-users`,
`seed-leads` chạy một lần rồi `Exited (0)`; đó là bình thường.

### 0.2 Tạo tài khoản demo (khách hàng, admin, đội 6 tư vấn viên)

Mật khẩu nằm trong `.local/demo-accounts.json` (đã gitignore, không chia sẻ ra ngoài).
Bước 1 chỉ ghi file trên máy (bổ sung tài khoản còn thiếu, giữ nguyên mật khẩu cũ);
bước 2 tạo user trong DB Docker và chia đều lead demo cho đội tư vấn:

```bash
python -c "from scripts.create_demo_accounts import _load_or_create_credentials as f; f()"
docker compose exec -T backend mkdir -p /app/.local
docker compose cp .local/demo-accounts.json backend:/app/.local/demo-accounts.json
docker compose exec -T backend python -m scripts.create_demo_accounts
docker compose exec -T -u root backend rm -f /app/.local/demo-accounts.json
```

Kết quả mong đợi: `Demo leads assigned to the consultant team: 30`.

| Vai trò | Tên đăng nhập | Trang đăng nhập |
|---|---|---|
| Khách hàng | `customer.demo@p088.local` | http://localhost:3000/login |
| Quản trị viên | `admin.demo@p088.local` | http://localhost:3000/admin/login |
| Tư vấn viên (6) | `consultant.demo@p088.local`, `tvv.lan@…`, `tvv.minh@…`, `tvv.hoa@…`, `tvv.tuan@…`, `tvv.linh@…` (đuôi `@p088.local`) | http://localhost:3000/consultant/login |

Dữ liệu demo:
- 30 lead tổng hợp (không phải người thật) rải trong 30 ngày: 9 mới, 7 đã liên hệ,
  6 tiềm năng, 4 đã chuyển đổi, 4 đã mất; 13 lịch lái thử (chờ xác nhận, đã xếp lịch,
  hoàn thành, đã hủy). Mỗi tư vấn viên phụ trách 5 lead.
- Lead **mới do khách tạo** (mục 3) tự gán cho tư vấn viên được tạo sớm nhất,
  thường là `consultant.demo`.
- Không chạy `seed_playwright_users` (E2E) trên DB dùng để test tay, nếu không
  lead mới sẽ về `pw_consultant`.
- Dùng cửa sổ ẩn danh riêng cho mỗi vai trò để tránh lẫn phiên.

### 0.3 Kiểm tra nhanh

| Bước | Kỳ vọng |
|---|---|
| Mở http://localhost:8000/health | `"status":"ok"`, `"database":"ok"` |
| Mở http://localhost:3000 | Trang chủ V-Showroom, nút chat tròn góc phải dưới |

Ghi kết quả từng bước vào cột **KQ** (Đạt / Lỗi + ghi chú, ảnh chụp nếu lỗi).

---

## 1. Khách (chưa đăng nhập)

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 1.1 | Trang chủ → **Khám phá xe** | Vào `/catalog`, hiện 6 xe/trang, sắp xếp giá thấp → cao | |
| 1.2 | Catalog: bấm **Dưới 900 triệu** | URL có `max_price=900000000`, có chip lọc; duyệt hết các trang **không** có VF 9 | |
| 1.3 | Bấm tab **SUV** | URL có `body_type=SUV`, không còn VF 3 / Minio | |
| 1.4 | Gõ `VF 3` vào ô "Tìm mẫu xe theo tên" | Danh sách lọc tại chỗ, không chuyển trang | |
| 1.5 | Mở `/catalog?max_price=100000000` | Hiện "Không có xe phù hợp" | |
| 1.6 | Chi tiết `/vehicles/vf3` → chọn màu **Solar Ruby** | Ảnh chính và dải ảnh nhỏ đều là xe màu đỏ | |
| 1.7 | Chọn **Summer Yellow**, **Sky Blue** | Dải ảnh đổi theo đúng màu, không lẫn màu khác | |
| 1.8 | Nút **Nội thất** | Hiện ảnh nội thất; ảnh minh họa AI có nhãn "Phác họa AI" | |
| 1.9 | Cuộn xuống → thanh mục bên phải → **Trang bị** | Cuộn tới "Thông số theo nhóm"; đổi tab nhóm thông số được | |
| 1.10 | `/compare` → **Chọn xe** | Mở hộp thoại lưới xe; nút **So sánh** bị khóa khi < 2 xe | |
| 1.11 | Chọn 2 xe → **So sánh** | URL `?ids=...`, 2 cột xe, bảng thông số; ô thiếu ghi "Chưa có thông tin" | |
| 1.12 | Tải lại trang compare | Vẫn giữ 2 xe đã chọn | |
| 1.13 | `/tco?variant=vf8_eco` → **Sử dụng dài hạn** | Có ô km/tháng, giá điện, mức tiêu thụ; nút 3/5/7/10 năm | |
| 1.14 | Nhập km/tháng `1200`, tiêu thụ `16`, giá điện `3000`, chọn **5 năm** | "Bình quân ~576.000 ₫ / tháng"; tổng chi phí sau 5 năm cập nhật ngay | |
| 1.15 | Nhập km/tháng `-5` | Ô tự về `1`, không lỗi trang | |
| 1.16 | Bấm chữ "Thời gian sở hữu" (không bấm nút) | **Không** tự chọn 3 năm (lỗi cũ đã sửa) | |
| 1.17 | Mở `/recommendations` | Chuyển sang `/login` | |
| 1.18 | Mở `/consultant` và `/admin` | Chuyển sang trang đăng nhập tương ứng | |

## 2. Chatbot P088 (khách chưa đăng nhập)

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 2.1 | Bấm nút chat tròn | Hộp thoại "Trợ lý tư vấn P088", lời chào "Xin chào! Em là P088", 3 thẻ gợi ý | |
| 2.2 | Thông báo hạn mức | "Bạn có thể hỏi AI 5 câu trước khi đăng nhập" | |
| 2.3 | Bấm thẻ **Tư vấn theo ngân sách** | AI trả lời bằng tiếng Việt, gợi ý xe trong ngân sách | |
| 2.4 | Hỏi `range 450 km thì có xe nào?` | AI hiểu yêu cầu quãng đường ≥ 450 km (lỗi merge đã sửa) | |
| 2.5 | Hỏi `So sánh VF 6 và VF 7` | Câu trả lời so sánh, có số liệu thật từ catalog | |
| 2.6 | Hỏi tiếp đến hết 5 lượt | Hiện "⚡ Còn N lượt tư vấn miễn phí hôm nay" | |
| 2.7 | Gửi câu thứ 6 | "Bạn đã dùng hết lượt tư vấn miễn phí…", nút **Đăng nhập** / **Đăng ký** / **Đóng thông báo**; ô nhập bị khóa | |
| 2.8 | Ở trang `/vehicles/vf8`, hỏi `Xe này có camera 360 không?` | Trả lời theo đúng xe đang xem | |

## 3. Khách hàng (đăng nhập `customer.demo@p088.local`)

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 3.1 | Đăng nhập tại `/login` | Header hiện menu tài khoản | |
| 3.2 | Mở chat, gửi lần lượt: `Ngân sách tối đa 900 triệu` → `Gia đình 4 người, cần 5 chỗ` → `Chủ yếu đi trong thành phố` → `Tư vấn xe phù hợp` | Mỗi câu một trả lời; cuối cùng có khối "🎯 Mẫu xe phù hợp nhất (N)" với thẻ xe | |
| 3.3 | Bấm một thẻ xe gợi ý | Mở trang chi tiết xe đó | |
| 3.4 | Hỏi `Tôi muốn gặp sale để lái thử` | AI xác nhận kết nối chuyên viên; có nút **💬 Nhờ tư vấn viên liên hệ** | |
| 3.5 | Hỏi `Mọi người đánh giá tư vấn viên thế nào?` | Trả lời về mức độ hài lòng chung, **không** chuyển sang gặp tư vấn viên (lỗi merge đã sửa) | |
| 3.6 | `/profile` | Hồ sơ nhu cầu có ngân sách 900 triệu, 4 người… | |
| 3.7 | `/recommendations` | "Gợi ý phù hợp với bạn" với danh sách xe | |
| 3.8 | `/contact?vehicle=vf8`: nhập tên `X`, SĐT `123` → **GỬI YÊU CẦU TƯ VẤN** | Báo lỗi "Họ tên từ 2 đến 80 ký tự." và SĐT chưa đúng; không gửi | |
| 3.9 | Nhập tên hợp lệ, SĐT `09xxxxxxxx`, tick đồng ý → gửi | "Yêu cầu đã được ghi nhận", có mã yêu cầu; chỉ tạo 1 lead | |
| 3.10 | **Xem yêu cầu của tôi** (`/my-leads`) | Thấy lead vừa tạo với VF 8 | |
| 3.11 | `/test-drive?variant=vf8_eco`: chọn ngày **quá khứ** | Bị chặn, báo lỗi ngày | |
| 3.12 | Chọn ngày tương lai, tick đồng ý → gửi | "Mã đặt lịch …" | |
| 3.13 | Đăng xuất | Header về "Đăng nhập"; mở chat **không** còn hội thoại của customer | |
| 3.14 | Đăng xuất ngay khi vừa tải lại trang (bấm nhanh) | Vẫn đăng xuất hẳn, không tự đăng nhập lại (lỗi đã sửa) | |

## 4. Tư vấn viên (đăng nhập `consultant.demo@p088.local`)

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 4.1 | Đăng nhập tại `/consultant/login` | Vào `/consultant`; khung giống trang admin (sidebar trắng có icon: Tổng quan, Khách hàng / Leads, Pipeline, Lịch lái thử, Phân tích chuyển đổi) | |
| 4.2 | Dashboard | 5 thẻ KPI có icon; biểu đồ cột "Xu hướng 30 ngày"; donut trạng thái lead; thanh "Dòng xe được quan tâm nhất" hiện tên xe (không phải mã) | |
| 4.2b | Khối **Việc cần làm hôm nay** | 4 nhóm: lead mới quá 24h, lái thử hôm nay & ngày mai, lịch chờ xác nhận, lead tiềm năng 7+ ngày; bấm tên khách mở đúng lead | |
| 4.3 | Mục "Lịch lái thử cần xác nhận" | Thấy lịch lái thử từ bước 3.12, trạng thái "Chờ xác nhận" | |
| 4.4 | Bấm **Xác nhận** | Dòng biến khỏi hàng chờ | |
| 4.5 | **Khách hàng / Leads** | 5 lead demo của mình + lead của customer (từ 3.9); bộ lọc trạng thái bằng tiếng Việt | |
| 4.5b | Đăng nhập `tvv.lan@p088.local` ở cửa sổ khác | Chỉ thấy 5 lead của chính mình, không thấy lead của tư vấn viên khác | |
| 4.6 | Mở lead của customer | Thấy khách hàng, hồ sơ nhu cầu, hội thoại, đề xuất AI, "Ngữ cảnh so sánh / TCO" | |
| 4.7 | Phần **Duyệt đề xuất (HITL)**: ghi chú → **Phê duyệt AI** | Hiện "Đã duyệt:" kèm các phiên bản xe | |
| 4.7b | Thử **Từ chối** khi để trống ghi chú | Báo "Từ chối cần ghi rõ lý do cho khách hàng." | |
| 4.8 | **Trạng thái lead** → "Đã liên hệ" | Nhãn trạng thái ở tiêu đề đổi; dashboard cập nhật số liệu | |
| 4.8b | **Pipeline**: kéo thẻ cột "Mới" sang "Đã liên hệ" | Thẻ chuyển cột, có thông báo "Đã chuyển …"; tải lại trang vẫn giữ | |
| 4.8c | Kéo thẻ "Mới" thả thẳng vào "Đã chuyển đổi" | Cột bị mờ khi kéo, không cho thả; dùng menu "Chuyển sang…" chỉ thấy bước hợp lệ | |
| 4.8d | **Lịch lái thử**: tuần này | 7 cột Thứ 2 → Chủ nhật, hôm nay viền xanh; nút ‹ / Tuần này / › đổi tuần | |
| 4.8e | Bấm **Xác nhận** trên một lịch "Chờ xác nhận", rồi **Hoàn thành** | Trạng thái đổi theo thứ tự; bộ lọc chip trạng thái ẩn/hiện đúng | |
| 4.9 | **Phân tích chuyển đổi** | Thẻ số liệu, 3 tỷ lệ chuyển đổi, cột xu hướng 30 ngày, thanh trạng thái lead (màu theo trạng thái), donut lịch lái thử (có "Đã xếp lịch"), top dòng xe | |
| 4.10 | Mở `/admin` | Bị chuyển về trang chủ (không có quyền) | |
| 4.11 | Thử đăng nhập `/consultant/login` bằng tài khoản **customer** | Báo "Tài khoản này không phải tư vấn viên." | |

## 5. Quản trị viên (đăng nhập `admin.demo@p088.local`)

> Các thao tác sửa/xóa ở mục này ghi thẳng vào DB Docker. Sau khi test xong,
> dựng lại môi trường (bước 0.1) để trả dữ liệu về ban đầu.

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 5.1 | Đăng nhập tại `/admin/login` | Vào `/admin` | |
| 5.2 | Dashboard | 6 thẻ: Dòng xe Catalog (20), Phiên bản, Ảnh/Media, Màu xe, Tổng số Leads (≥ 30), Lịch hẹn Lái thử (≥ 13); bảng lead gần đây có nhãn trạng thái tiếng Việt | |
| 5.3 | **Catalog**: chọn một dòng xe | Thấy mã xe, phân khúc, bảng phiên bản (Tên, Giá niêm yết, Số chỗ, Tầm hoạt động, Trạng thái) | |
| 5.4 | Sửa mô tả/phân khúc dòng xe → **Lưu thay đổi** | "Đã cập nhật thông tin dòng xe."; mở trang chi tiết xe ở cửa sổ khách thấy thay đổi | |
| 5.5 | Bật/tắt trạng thái kinh doanh một phiên bản | Đổi giữa "Đang kinh doanh" / "Tạm dừng" | |
| 5.6 | Thông số kỹ thuật: thêm thuộc tính (vd `length_mm` = `3190`, đơn vị `mm`) → **Cập nhật Thông số** | "Đã lưu thông số kỹ thuật." | |
| 5.7 | Xóa thông số vừa thêm | "Đã xóa thông số kỹ thuật." | |
| 5.8 | **Media**: chọn dòng xe + phiên bản | Bảng màu (Mã màu, Tên màu, Loại) và thư viện ảnh | |
| 5.9 | Thêm màu mới (mã, tên) → **Lưu màu sắc** | "Đã thêm màu xe mới." | |
| 5.10 | Thêm ảnh (đường dẫn `/vehicles/crawl/...webp`) → **Lưu ảnh** | "Đã thêm ảnh media mới."; ảnh hiện trong thư viện | |
| 5.11 | Gán mã màu cho ảnh / đặt làm ảnh chính | "Đã cập nhật mã màu cho ảnh." / "Đã cập nhật ảnh đại diện chính." | |
| 5.12 | Xóa ảnh và màu vừa thêm | "Đã xóa ảnh media." / "Đã xóa màu xe." | |
| 5.13 | **Leads**: lọc theo trạng thái "Mới gửi" | Bảng chỉ còn lead trạng thái mới | |
| 5.14 | Lọc theo từng tư vấn viên | Mỗi người 5 lead demo (+ lead mới của customer ở `consultant.demo`) | |
| 5.15 | Chuyển một lead của `tvv.lan` sang `tvv.minh` | "Đã chuyển lead cho …"; cửa sổ `tvv.minh` thấy thêm lead đó, `tvv.lan` mất lead đó | |
| 5.15b | Đổi một lead về "Chưa phân công", lọc "Chưa phân công" | Lead xuất hiện trong bộ lọc; không còn trong danh sách tư vấn viên cũ | |
| 5.16 | Mở `/profile` | Bị chuyển về `/admin` | |
| 5.17 | Thử đăng nhập `/admin/login` bằng tài khoản **consultant** | Báo "Tài khoản này không có quyền quản trị viên." | |

## 5b. Bảo mật đăng nhập / đăng ký (giới hạn bật mặc định)

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 5b.1 | `/register` với mật khẩu 7 ký tự | Báo "Mật khẩu cần ít nhất 8 ký tự."; 8 ký tự thì đăng ký được | |
| 5b.2 | `/consultant/login` nhập sai mật khẩu `tvv.minh@p088.local` 5 lần | Lần sau báo "Tài khoản tạm khóa … Thử lại sau 15 phút", kể cả khi nhập đúng | |
| 5b.3 | Đăng nhập sai liên tục hơn 10 lần/phút (bất kỳ tài khoản) | Báo "Bạn đăng nhập sai quá nhiều lần…" (HTTP 429) | |
| 5b.4 | Khách chưa đăng nhập: xóa localStorage để đổi danh tính khách và chat tiếp | Sau 30 câu/ngày từ cùng mạng vẫn bị chặn ("dùng hết lượt tư vấn miễn phí") | |

> Tài khoản bị khóa ở 5b.2 tự mở sau 15 phút, hoặc khởi động lại backend (`docker compose restart backend`).
> Chạy bộ E2E Playwright phải tắt giới hạn: `RATE_LIMIT_ENABLED=false docker compose --profile frontend up -d`.

## 6. Giao diện & đa thiết bị

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 6.1 | DevTools → điện thoại 390×844: trang chủ, catalog, chi tiết xe, compare, TCO | Không cuộn ngang | |
| 6.2 | Catalog trên điện thoại → nút **Bộ lọc** | Mở hộp thoại "Bộ lọc danh mục" | |
| 6.3 | Đổi ngôn ngữ **EN** / **VI** ở header | Nhãn chính đổi ngôn ngữ | |
| 6.4 | Mở `/khong-ton-tai` | Trang 404 có banner "Đặt lịch lái thử" | |

## 7. Vấn đề đã biết (không chặn test)

- `tests/data_pipeline/test_dataset_readiness.py::test_dataset_audit_reports_real_coverage`
  còn lỗi: catalog đang phục vụ có chỉnh sửa tay chưa đưa về dữ liệu chuẩn hóa.
  Cần quyết định hướng xử lý dữ liệu (PR riêng).
- Một số ảnh configurator có alt text sai tên màu (ảnh và mã màu vẫn đúng).
- Backend chạy 1 worker; khi nhiều người cùng chat với LLM, các trang khác có thể chậm.
