# Wireframe: Customize Xe (Cá nhân hóa)

*Lưu ý: Thiết kế theo chuẩn Mobile-first, layout đơn giản. Gộp các màn hình tuỳ biến thành dạng Tabs.*

## Screen 01: Chọn xe / Variant

* **Purpose:** Bước đầu tiên để xác định nền tảng xe trước khi cá nhân hóa.
* **Header:** "Chọn phiên bản"
* **Main content:**
  * Hình ảnh xe tiêu chuẩn (cỡ vừa).
  * Danh sách phiên bản dạng Card (VD: Base, Plus, Premium).
  * Mỗi card hiển thị: Tên phiên bản, Mô tả ngắn gọn (VD: Tầm hoạt động, Động cơ).
  * Trạng thái Card: Hiển thị viền đậm/tick khi được chọn (Selected state).
* **Primary CTA:** Nút "Tiếp tục thiết kế" (Đi tới Screen 02).
* **Secondary CTA:** Nút "Bỏ qua & Nhận tư vấn" (Đi thẳng tới Screen 04).
* **Navigation:** Nút Back (Quay lại Trang chi tiết xe).
* **Empty/Error state:** N/A.

## Screen 02: Customize (Thiết kế xe)

* **Purpose:** Giao diện cá nhân hóa cốt lõi, thao tác nhanh trên 1 màn hình với Tabs.
* **Header:** "Thiết kế xe của bạn"
* **Main content:**
  * **Top area (Cố định):** Hình xe lớn chiếm 40% màn hình (Hình ảnh 2D thay đổi màu/kiểu dáng ngay khi chọn option bên dưới).
  * **Tabs navigation:** \[Ngoại thất\] | \[Nội thất\] | \[Phụ kiện\]
  * **Bottom area (Nội dung theo Tab):**
    * *Tab Ngoại thất:* Danh sách màu sơn dạng Color Swatch hình tròn. Mâm xe dạng Card hình ảnh.
    * *Tab Nội thất:* Màu ghế/Chất liệu dạng Card.
    * *Tab Phụ kiện:* Danh sách tùy chọn thêm (Thảm lót, Camera hành trình) dạng Checkbox Card.
* **Primary CTA:** Nút "Xem trước & Tổng hợp" (Đi tới Screen 03).
* **Secondary CTA:** Không có.
* **Navigation:** Nút Back (Quay lại Screen 01).
* **Empty state:** "Chưa có tùy chọn nào" (nếu tab Phụ kiện trống).
* **Error state:** N/A.

## Screen 03: Preview + Cấu hình đã chọn

* **Purpose:** Xác nhận lại toàn bộ bản thiết kế, lưu nháp hoặc quyết định liên hệ.
* **Header:** "Cấu hình của bạn"
* **Main content:**
  * Hình xe lớn (Ảnh preview hoàn chỉnh nhất).
  * Danh sách tóm tắt (List view):
    * Phiên bản: [Tên phiên bản]
    * Ngoại thất: [Màu sắc] + [Mâm xe]
    * Nội thất: [Màu sắc]
    * Phụ kiện: [Danh sách]
  * Icon/Nút nhỏ "Chỉnh sửa" bên cạnh mỗi mục.
* **Primary CTA:** Nút "Đăng ký tư vấn" (Đi tới Screen 04).
* **Secondary CTA:** Nút "Lưu cấu hình" (Lưu nháp vào My Profile).
* **Navigation:** Nút Back (Quay lại Screen 02).
* **Empty/Error state:** N/A.

## Screen 04: Đăng ký tư vấn

* **Purpose:** Thu thập thông tin khách hàng để nhân viên tư vấn chốt sale theo đúng cấu hình.
* **Header:** "Đăng ký tư vấn"
* **Main content:**
  * Banner nhỏ: "Đăng ký tư vấn cho: [Tên xe + Phiên bản vừa thiết kế]"
  * Form nhập liệu:
    * Họ và Tên *
    * Số điện thoại *
    * Tỉnh/Thành phố *
    * Ghi chú thêm (Tùy chọn)
* **Primary CTA:** Nút "Gửi yêu cầu".
* **Secondary CTA:** Không có.
* **Navigation:** Nút Back (Quay lại Screen 03).
* **Empty state:** N/A.
* **Error state:** Highlight đỏ các trường bắt buộc nếu để trống khi nhấn "Gửi yêu cầu".