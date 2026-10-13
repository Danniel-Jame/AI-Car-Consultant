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

### 0.2 Tạo thế giới demo (4 showroom, 1 admin, 8 tư vấn viên, 10 khách hàng)

Mật khẩu và bảng tóm tắt dữ liệu đã seed nằm trong `.local/demo-accounts.json` và
`.local/demo-accounts.md` (cả thư mục `.local/` đã gitignore, không chia sẻ ra ngoài).

Seed chạy **qua API thật** của ứng dụng (FastAPI TestClient trong tiến trình), không
chèn tay bản ghi tài khoản hay lead: admin tạo tư vấn viên rồi gán showroom; từng
khách tự đăng ký, đăng nhập, xác nhận nhu cầu, so sánh xe, chat với AI (4 khách),
rồi đặt lịch lái thử hoặc gửi yêu cầu tư vấn; hệ thống tự phân bổ lead; tư vấn viên
được phân bổ tự xử lý lead (liên hệ, duyệt đề xuất AI, xác nhận/hoàn thành lái thử,
chuyển đổi hoặc đóng); admin phân công lại một lead. Chỉ showroom (dữ liệu tham chiếu,
không có API tạo) và admin đầu tiên (chỉ admin mới tạo được admin) được tạo trực tiếp.

```bash
python -m scripts.create_demo_accounts --reset            # xóa toàn bộ tài khoản + dữ liệu của họ rồi dựng lại
python -m scripts.create_demo_accounts --reset --no-chat  # như trên nhưng bỏ lượt chat AI (không gọi LLM)
python -m scripts.create_demo_accounts                    # chỉ bổ sung phần còn thiếu, giữ dữ liệu hiện có
```

Trên Docker, chép file mật khẩu vào container rồi chạy script tương tự:

```bash
python -c "from scripts.create_demo_accounts import _load_or_create_credentials as f; f()"
docker compose exec -T backend mkdir -p /app/.local
docker compose cp .local/demo-accounts.json backend:/app/.local/demo-accounts.json
docker compose exec -T backend python -m scripts.create_demo_accounts --reset
docker compose cp backend:/app/.local/demo-accounts.md .local/demo-accounts.md
docker compose exec -T -u root backend rm -rf /app/.local
```

`--reset` xóa người dùng, lead, lịch lái thử, phiên chat và hồ sơ nhu cầu; catalog và
4 showroom được giữ. Mật khẩu của tên đăng nhập đã có trong file được giữ nguyên.

| Vai trò | Tên đăng nhập | Showroom / khu vực |
|---|---|---|
| Quản trị viên | `admin.demo@p088.local` | Toàn hệ thống — `/staff/login`, chọn “Quản trị viên” |
| Tư vấn viên | `tvv.lan@p088.local`, `tvv.khoa@p088.local` | VinFast Landmark 81 (HCM) |
| Tư vấn viên | `tvv.minh@p088.local`, `tvv.thao@p088.local` | VFXanh Thủ Đức (HCM) |
| Tư vấn viên | `tvv.hoa@p088.local`, `tvv.nam@p088.local` | VinFast Phạm Văn Đồng (HN) |
| Tư vấn viên | `tvv.tuan@p088.local`, `tvv.ngoc@p088.local` | VinFast Long Biên (HN) |
| Khách hàng (HCM) | `customer.demo`, `khach.huy`, `khach.mai`, `khach.phong`, `khach.vy` (`@p088.local`) | `/login` |
| Khách hàng (HN) | `khach.trang`, `khach.ducanh`, `khach.quan`, `khach.ha`, `khach.son` (`@p088.local`) | `/login` |

Khách hàng đăng nhập được bằng tên đăng nhập, email hoặc số điện thoại. Tài khoản
nhân viên bị từ chối ở trang khách hàng và ngược lại (backend kiểm tra `portal`/`role`).

Dữ liệu demo (chi tiết từng khách trong `.local/demo-accounts.md`):
- Mỗi khách một hành trình, đủ các trạng thái: mới, đã liên hệ, tiềm năng (đã xác
  nhận lịch), đã chuyển đổi (lái thử xong), đã đóng; một yêu cầu không chọn showroom
  (phân bổ theo thành phố) và một lead admin phân công lại.
- Lead được **phân bổ theo showroom khách chọn**: tư vấn viên của showroom đó, người
  ít lead đang mở nhất được ưu tiên; showroom chưa có người → tư vấn viên cùng thành
  phố; không có showroom/thành phố → toàn hệ thống. Lý do phân bổ hiện ở chi tiết lead.
- Lead từ chat AI có danh sách đề xuất của AI để tư vấn viên duyệt; lead từ form không
  qua chat thì không có (đúng như trên web).
- Mọi dữ liệu được tạo tại thời điểm chạy seed nên biểu đồ xu hướng dồn vào ngày seed.
- Không chạy `seed_playwright_users` (E2E) hay `load_leads` trên DB dùng để test tay:
  chúng thêm tài khoản/lead tổng hợp ngoài đội hình này.
- Dùng cửa sổ ẩn danh riêng cho mỗi vai trò để tránh lẫn phiên. “Ghi nhớ đăng nhập”
  tắt thì phiên kết thúc khi đóng trình duyệt; đăng xuất ở một tab áp dụng cho mọi tab.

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
| 1.18 | Mở `/consultant`, `/admin`, `/staff` | Chuyển sang `/staff/login` (Cổng nhân viên) | |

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
| 3.0 | `/register`: nhập họ tên, SĐT, email, khu vực, tên đăng nhập, mật khẩu, nhập lại mật khẩu sai | Báo “Mật khẩu xác nhận không khớp.”; nhập đúng thì chuyển về `/login` với thông báo “Đăng ký thành công” và tên đăng nhập điền sẵn | |
| 3.0b | Trang `/login` | Không còn nút “Tiếp tục với tư cách khách” và “Tôi là tư vấn viên” | |
| 3.1 | Đăng nhập tại `/login` (thử bằng SĐT `0900000201`) | Về **trang chủ**; header hiện menu tài khoản; bấm ra ngoài menu thì menu đóng | |
| 3.2 | Mở chat, gửi lần lượt: `Ngân sách tối đa 900 triệu` → `Gia đình 4 người, cần 5 chỗ` → `Chủ yếu đi trong thành phố` → `Tư vấn xe phù hợp` | Mỗi câu một trả lời; cuối cùng có khối "🎯 Mẫu xe phù hợp nhất (N)" với thẻ xe | |
| 3.3 | Bấm một thẻ xe gợi ý | Mở trang chi tiết xe đó | |
| 3.4 | Hỏi `Tôi muốn gặp sale để lái thử` | AI xác nhận kết nối chuyên viên; có nút **💬 Nhờ tư vấn viên liên hệ** | |
| 3.5 | Hỏi `Mọi người đánh giá tư vấn viên thế nào?` | Trả lời về mức độ hài lòng chung, **không** chuyển sang gặp tư vấn viên (lỗi merge đã sửa) | |
| 3.6 | `/profile` | Hồ sơ nhu cầu có ngân sách 900 triệu, 4 người… | |
| 3.7 | `/recommendations` | "Gợi ý phù hợp với bạn" với danh sách xe | |
| 3.8 | `/contact?vehicle=vf8`: nhập tên `X`, SĐT `123` → **GỬI YÊU CẦU TƯ VẤN** | Báo lỗi "Họ tên từ 2 đến 80 ký tự." và SĐT chưa đúng; không gửi | |
| 3.9 | Họ tên/SĐT/email đã tự điền từ tài khoản; chọn khung giờ + showroom, tick đồng ý → gửi | "Yêu cầu đã được ghi nhận", có mã yêu cầu; chỉ tạo 1 lead | |
| 3.10 | **Hồ sơ tư vấn** (`/my-leads`) | Thông tin liên hệ (sửa được), nhu cầu, mỗi yêu cầu có ảnh xe, tiến độ 4 bước, showroom, tư vấn viên, lịch lái thử; không hiện mã nội bộ dài | |
| 3.11 | `/test-drive?variant=vf8_eco`: chọn ngày **quá khứ** | Bị chặn, báo lỗi ngày | |
| 3.12 | Chọn ngày tương lai, khung giờ, khu vực + **showroom** (bắt buộc), tick đồng ý → gửi | "Mã đặt lịch …" kèm showroom; lead về đúng tư vấn viên của showroom đó (mục 4.3) | |
| 3.13 | Đăng xuất | Header về "Đăng nhập"; mở chat **không** còn hội thoại của customer | |
| 3.14 | Đăng xuất ngay khi vừa tải lại trang (bấm nhanh) | Vẫn đăng xuất hẳn, không tự đăng nhập lại (lỗi đã sửa) | |

## 4. Tư vấn viên (Cổng nhân viên, đăng nhập `tvv.minh@p088.local`)

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 4.1 | `/staff/login`, chọn **Tư vấn viên**, đăng nhập | Vào `/staff`; sidebar ghi “Tư vấn viên · VFXanh Thủ Đức”; menu: Bảng điều khiển, Lead của tôi, Pipeline, Lịch lái thử, Hiệu suất của tôi (không có mục Quản trị) | |
| 4.1b | Cùng tài khoản nhưng chọn vai trò **Quản trị viên** | Báo “Tài khoản này không có quyền quản trị viên…”, không vào được | |
| 4.2 | Bảng điều khiển | KPI, “Việc cần làm hôm nay”, xu hướng 30 ngày, donut trạng thái, “Lịch lái thử cần xác nhận” | |
| 4.3 | Khách `customer.demo` đặt lịch lái thử tại **VFXanh Thủ Đức** (mục 3) | Trong ≤30 giây có thông báo lead mới; lead hiện trong “Lead của tôi” với showroom VFXanh Thủ Đức | |
| 4.4 | Đăng nhập `tvv.lan` (Landmark 81) ở cửa sổ khác | Không thấy lead vừa đặt ở Thủ Đức | |
| 4.5 | Mở chi tiết lead | Khối: Tiến độ (stepper), Nhu cầu khách hàng, Đề xuất của AI, Lịch lái thử, Hội thoại (thu gọn); cột phải: Liên hệ, Phân bổ (showroom, người phụ trách, cách phân bổ), Dòng thời gian. Không hiện mã session, JSON hay mã phiên bản thô | |
| 4.6 | Khung liên hệ / giờ lái thử | Hiện dạng chuẩn “Buổi sáng (8:00 – 12:00)” hoặc “15:30 – 17:30”, không còn “morning” | |
| 4.7 | Duyệt đề xuất: “Giữ đề xuất” + chọn ghi chú từ dropdown → **Lưu quyết định** | Nhãn “Đã duyệt”, hiện ghi chú đã chọn | |
| 4.7b | “Điều chỉnh”: chọn phiên bản thay thế từ dropdown (tối đa 3) + lý do | Lưu được; thiếu lý do hoặc phiên bản thì báo lỗi rõ | |
| 4.8 | Stepper: bấm “Đã liên hệ” | Lead chuyển trạng thái, dòng thời gian ghi tên tư vấn viên | |
| 4.8b | **Lịch lái thử**: Xác nhận → Hoàn thành | Trạng thái đổi theo thứ tự; hiện tên showroom và khung giờ | |
| 4.9 | Mở `/staff/team` | Bị chuyển về `/staff` (chỉ admin) | |

## 5. Quản trị viên (Cổng nhân viên, đăng nhập `admin.demo@p088.local`)

> Các thao tác sửa ở mục này ghi thẳng vào DB. Sau khi test xong, dựng lại môi
> trường (bước 0.1) hoặc chạy lại `create_demo_accounts --reset` để trả dữ liệu về ban đầu.

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 5.1 | `/staff/login`, chọn **Quản trị viên**, đăng nhập | Vào `/staff`; menu có thêm mục Quản trị: Showroom & đội ngũ, Khách hàng, Dòng xe & thông số, Màu sắc & media | |
| 5.1b | Đăng nhập admin tại `/login` (trang khách hàng) | Bị từ chối, có liên kết “Mở Cổng nhân viên” | |
| 5.2 | Bảng điều khiển hệ thống | KPI (tổng lead, chưa phân bổ, tỷ lệ chuyển đổi, lịch lái thử, khách hàng), xu hướng 30 ngày, phễu xử lý lead, 4 thẻ showroom, bảng xếp hạng tư vấn viên, nguồn lead, cách phân bổ | |
| 5.3 | **Tất cả lead**: lọc theo showroom | Chỉ còn lead của showroom đó | |
| 5.4 | Đổi người phụ trách một lead bằng dropdown | “Đã cập nhật người phụ trách”; cách phân bổ = “Quản trị viên phân công” | |
| 5.5 | **Định tuyến lại** lead đó | Về lại tư vấn viên của showroom khách chọn (cách phân bổ = “Theo showroom khách chọn”) | |
| 5.6 | Chi tiết lead (admin) | Chỉ đọc (không có nút đổi trạng thái/duyệt), có dropdown phân công | |
| 5.7 | **Showroom & đội ngũ**: chuyển `tvv.minh` sang Landmark 81 | Thẻ Thủ Đức báo chưa có tư vấn viên; đặt lịch ở Thủ Đức sẽ về tư vấn viên cùng TP.HCM | |
| 5.8 | Khóa rồi mở lại một tư vấn viên | Tài khoản khóa không nhận lead mới, không đăng nhập được | |
| 5.9 | **Khách hàng** | 4 khách demo kèm SĐT, email, khu vực, số lead, lần đăng nhập gần nhất | |
| 5.10 | **Dòng xe & thông số**, **Màu sắc & media** | Các chức năng catalog/media như trước, nay nằm trong Cổng nhân viên | |
| 5.11 | Mở link cũ `/admin`, `/consultant/leads` | Tự chuyển sang `/staff`, `/staff/leads` | |

## 5b. Bảo mật đăng nhập / đăng ký (giới hạn bật mặc định)

| # | Thao tác | Kỳ vọng | KQ |
|---|---|---|---|
| 5b.1 | `/register` với mật khẩu 7 ký tự | Báo "Mật khẩu cần ít nhất 8 ký tự."; 8 ký tự thì đăng ký được | |
| 5b.2 | `/staff/login` nhập sai mật khẩu `tvv.minh@p088.local` 5 lần | Lần sau báo "Tài khoản tạm khóa … Thử lại sau 15 phút", kể cả khi nhập đúng | |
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
