# Wireframe: Mua trả góp online (Financing)

*Lưu ý: Thiết kế theo chuẩn Mobile-first, layout đơn giản. Gộp các màn hình chọn mức giá/thời hạn vào chung 1 màn hình Calculator để tối ưu số bước (clicks).*

## Screen 01: Ước tính trả góp (Calculator)

* **Purpose:** Công cụ tính toán nhanh để khách hàng tự cân đối tài chính.
* **Header:** "Dự toán trả góp"
* **Main content:**
  * **Thông tin xe:** Hình ảnh xe nhỏ, Tên phiên bản, Giá xe (Giá niêm yết).
  * **Công cụ tính toán (Calculator):**
    * *Khoản trả trước:* Thanh trượt (Slider) hiển thị % (20% - 80%) + Ô nhập số tiền tương ứng.
    * *Thời hạn vay:* Danh sách các nút bấm (Chips) ngang: [12] [24] [36] [48] [60] [72] [84] tháng.
  * **Kết quả:**
    * Text lớn, nổi bật: **"Khoản trả hàng tháng (Ước tính): X.XXX.XXX VNĐ"**
    * Text nhỏ (Disclaimer): *"Khoản thanh toán hiển thị chỉ mang tính ước tính và có thể thay đổi theo điều kiện thực tế."*
* **Primary CTA:** Nút "Đăng ký hồ sơ" (Đi tới Screen 02b - Thể hiện mức độ quan tâm cao).
* **Secondary CTA:** Nút "Nhận tư vấn" (Đi tới Screen 02a - Nút viền, nền trắng).
* **Navigation:** Nút Back (Quay lại Trang chi tiết xe).
* **Empty/Error state:** N/A.

## Screen 02: Nhập thông tin (Lead Form)

* **Purpose:** Thu thập thông tin khách hàng để chuyên viên tài chính liên hệ.
* **Header:** "Thông tin liên hệ"
* **Main content:**
  * Tóm tắt lại khoản vay dự tính (Số tiền cần vay, Thời hạn, Trả mỗi tháng).
  * **Form nhập liệu (chung cho cả 2 nhánh, nhánh Đăng ký hồ sơ thêm 1-2 trường):**
    * Họ và Tên *
    * Số điện thoại *
    * Tỉnh/Thành phố *
    * Mức thu nhập trung bình/tháng (Chỉ hiện nếu chọn "Đăng ký hồ sơ") *
    * Ghi chú thêm (Tùy chọn)
* **Primary CTA:** Nút "Tiếp tục".
* **Secondary CTA:** Không có.
* **Navigation:** Nút Back (Quay lại Screen 01).
* **Error state:** Highlight đỏ nếu bỏ trống các trường đánh dấu *.

## Screen 03: Xác nhận thông tin

* **Purpose:** Review thông tin lần cuối trước khi đẩy lên hệ thống.
* **Header:** "Xác nhận yêu cầu"
* **Main content:**
  * Box 1: Tóm tắt thông tin khoản vay (Mẫu xe, Trả trước, Thời hạn, Trả mỗi tháng).
  * Box 2: Tóm tắt thông tin cá nhân (Họ tên, SĐT, Tỉnh thành...).
  * Text nhỏ (Disclaimer): *"Nhấn gửi yêu cầu đồng nghĩa với việc bạn đồng ý để chuyên viên của chúng tôi liên hệ tư vấn."*
* **Primary CTA:** Nút "Gửi yêu cầu".
* **Secondary CTA:** Nút "Chỉnh sửa" (nằm nhỏ ở góc các Box).
* **Navigation:** Nút Back (Quay lại Screen 02).
* **Error state:** "Kết nối thất bại, vui lòng thử lại."

## Screen 04: Trạng thái yêu cầu

* **Purpose:** Thông báo thành công và cho phép người dùng chủ động theo dõi.
* **Header:** "Trạng thái yêu cầu"
* **Main content:**
  * Icon Success (Tick xanh lớn) + "Đã gửi yêu cầu thành công".
  * Text: "Chuyên viên tư vấn tài chính sẽ liên hệ với bạn trong thời gian sớm nhất."
  * Timeline tiến độ hồ sơ:
    * [x] Đã gửi yêu cầu (Ngày, giờ)
    * [ ] Chờ tư vấn
    * [ ] Đang xử lý hồ sơ
* **Primary CTA:** Nút "Về trang chủ".
* **Secondary CTA:** Không có.
* **Navigation:** Nút Home.
* **Empty/Error state:** N/A.