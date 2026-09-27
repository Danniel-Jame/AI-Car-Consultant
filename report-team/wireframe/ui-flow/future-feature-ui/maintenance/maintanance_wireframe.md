# Wireframe: Bảo dưỡng & Sửa chữa xe

*Lưu ý: Thiết kế theo chuẩn Mobile-first, layout đơn giản.*

## Screen 01: My Car / Chọn xe

* **Purpose:** Hiển thị danh sách xe khách hàng đang sở hữu để chọn thao tác.
* **Header:** "Xe của tôi"
* **Main content:**
  * Card hiển thị xe (Hình ảnh xe, Tên xe, Biển số/VIN).
  * Trạng thái xe cơ bản (ví dụ: Số km đã đi).
* **Primary CTA:** Nút "Dịch vụ xe" (Đi tới Screen 02).
* **Secondary CTA:** Không có.
* **Navigation:** Bottom Tab Bar (Home / My Car / Profile).
* **Empty state:** "Bạn chưa sở hữu chiếc xe nào." + Nút [Xem danh mục xe].
* **Error state:** N/A.

## Screen 02: Dịch vụ xe

* **Purpose:** Hiển thị lịch sử dịch vụ và điểm bắt đầu để tạo yêu cầu mới.
* **Header:** "Dịch vụ xe"
* **Main content:**
  * Thông tin xe đang chọn (thu nhỏ).
  * Danh sách các yêu cầu gần đây (Lịch sử).
* **Primary CTA:** Nút lớn "Yêu cầu hỗ trợ mới" (Đi tới Screen 03).
* **Secondary CTA:** "Xem toàn bộ lịch sử".
* **Navigation:** Nút Back (Quay lại Screen 01: My Car).
* **Empty state:** "Xe của bạn chưa có lịch sử dịch vụ nào."
* **Error state:** N/A.

## Screen 03: Chọn vấn đề + Loại hỗ trợ

* **Purpose:** Giúp người dùng phân loại lỗi và chọn hình thức xử lý.
* **Header:** "Yêu cầu hỗ trợ"
* **Main content:**
  * Text: "Xe của bạn đang gặp vấn đề gì?"
  * List dạng Chip/Tag để chọn vấn đề: [Bảo dưỡng định kỳ], [Lốp/Phanh], [Pin/Động cơ], [Khác].
  * Text: "Bạn muốn chúng tôi hỗ trợ như thế nào?"
  * 3 Thẻ lựa chọn (Radio cards):
    1. Đặt lịch đến xưởng
    2. Hỗ trợ từ xa (Gọi điện)
    3. Hỗ trợ tận nhà
* **Primary CTA:** Nút "Tiếp tục".
* **Secondary CTA:** Không có.
* **Navigation:** Nút Back (Quay lại Screen 02) / Nút Close (Hủy).
* **Empty state:** N/A.
* **Error state:** Cảnh báo đỏ "Vui lòng chọn loại hỗ trợ" nếu nhấn Tiếp tục mà chưa chọn.

## Screen 04: Chọn thời gian / Địa điểm

* **Purpose:** Thu thập thông tin thực thi dựa trên lựa chọn ở Screen 03.
* **Header:** "Thông tin dịch vụ"
* **Main content:** *(Các trường có dấu * là bắt buộc)*
  * *Nếu Đặt lịch:*
    * Trung tâm dịch vụ *
    * Ngày *
    * Giờ *
  * *Nếu Tận nhà:*
    * Địa chỉ *
    * Thời gian mong muốn *
  * *Nếu Từ xa:*
    * Số điện thoại *
    * Mô tả vấn đề *
* **Primary CTA:** Nút "Tiếp tục".
* **Secondary CTA:** Không có.
* **Navigation:** Nút Back (Quay lại Screen 03).
* **Empty state:** N/A.
* **Error state:** Highlight đỏ các trường bắt buộc chưa điền.

## Screen 05: Xác nhận yêu cầu

* **Purpose:** Cho phép người dùng kiểm tra lại thông tin lần cuối trước khi gửi.
* **Header:** "Xác nhận yêu cầu"
* **Main content:**
  * Tóm tắt thông tin: Tên xe, Vấn đề gặp phải, Hình thức hỗ trợ.
  * Chi tiết Thời gian & Địa điểm / SĐT liên hệ.
  * Text ghi chú: "VinFast sẽ tiếp nhận và liên hệ với bạn theo thông tin đã đăng ký."
* **Primary CTA:** Nút "Xác nhận yêu cầu".
* **Secondary CTA:** Nút "Sửa thông tin".
* **Navigation:** Nút Back (Quay lại Screen 04).
* **Empty state:** N/A.
* **Error state:** "Kết nối thất bại, vui lòng thử lại".

## Screen 06: Trạng thái yêu cầu

* **Purpose:** Thông báo thành công và cho phép theo dõi tiến độ.
* **Header:** "Trạng thái dịch vụ"
* **Main content:**
  * Icon Success (Tick xanh lớn) + "Đã tiếp nhận yêu cầu".
  * Timeline trạng thái dọc:
    * [x] Đã tiếp nhận
    * [ ] Đang xử lý
    * [ ] Hoàn thành
  * Card thông tin kỹ thuật viên (Tên, SĐT) - *hiển thị nếu đã có người nhận*.
* **Primary CTA:** Nút "Về trang chủ".
* **Secondary CTA:** Nút "Hủy yêu cầu" (nếu trạng thái mới chỉ là tiếp nhận).
* **Navigation:** Nút Home.
* **Empty state:** N/A.
* **Error state:** N/A.