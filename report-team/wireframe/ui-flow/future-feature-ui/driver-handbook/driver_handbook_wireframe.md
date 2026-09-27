# Wireframe: Sổ tay xe & Lái xe an toàn

*Lưu ý: Thiết kế theo chuẩn Mobile-first, layout đơn giản, tập trung vào trải nghiệm đọc (Typography & Whitespace).*

## Screen 01: Sổ tay xe

* **Purpose:** Điểm truy cập chính, cung cấp công cụ tìm kiếm và các nội dung nổi bật.
* **Header:** "Sổ tay xe" + Icon [Bài đã lưu].
* **Main content:**
  * **Search bar:** "Tìm kiếm hướng dẫn, cảnh báo..."
  * **Category Slider:** Danh sách các chủ đề (Sạc xe, Làm quen xe...) cuộn ngang dạng Card nhỏ.
  * **Nội dung nổi bật:** Danh sách 3-5 Article Cards mới nhất hoặc quan trọng nhất. Mỗi card có Thumbnail, Tiêu đề, Tóm tắt 1 dòng.
* **Primary CTA:** Ô nhập liệu Tìm kiếm (Search bar).
* **Secondary CTA:** Nút "Xem tất cả chủ đề" (Đi tới Screen 02).
* **Navigation:** Nút Back (Quay lại Home).
* **Empty/Error state:** N/A.

## Screen 02: Danh mục kiến thức

* **Purpose:** Hiển thị toàn bộ các nhóm chủ đề để người dùng dễ dàng phân loại.
* **Header:** "Chủ đề kiến thức"
* **Main content:**
  * Lưới (Grid) các Category Cards:
    * Sạc xe
    * Làm quen xe
    * Chăm sóc xe
    * Lái xe an toàn
    * Tình huống cơ bản
  * Mỗi card gồm Icon minh họa lớn và Tên chủ đề.
* **Primary CTA:** Bấm vào Card chủ đề (Đi tới Screen 03).
* **Secondary CTA:** Không có.
* **Navigation:** Nút Back (Quay lại Screen 01).
* **Empty/Error state:** N/A.

## Screen 03: Danh sách bài viết

* **Purpose:** Hiển thị danh sách các bài viết thuộc một chủ đề cụ thể hoặc kết quả tìm kiếm.
* **Header:** "[Tên chủ đề]" hoặc "Kết quả tìm kiếm"
* **Main content:**
  * Danh sách Article Cards chiều dọc.
  * Thông tin trên Card: Thumbnail, Tiêu đề, Badge trạng thái (VD: Đã đọc / Mới).
* **Primary CTA:** Bấm vào Card (Đi tới Screen 04).
* **Secondary CTA:** Không có.
* **Navigation:** Nút Back (Quay lại Screen 02 hoặc Screen 01).
* **Empty state:** "Không tìm thấy bài viết nào" + Nút "Quay lại Sổ tay".
* **Error state:** N/A.

## Screen 04: Chi tiết bài viết

* **Purpose:** Trải nghiệm đọc nội dung cốt lõi, rõ ràng và có điểm neo gọi hỗ trợ khi cần thiết.
* **Header:** Tiêu đề rút gọn + Icon [Lưu bài] (Góc phải).
* **Main content:**
  * Tiêu đề bài viết (Font chữ lớn).
  * Tóm tắt (Text in đậm, ngắn gọn).
  * Hình minh họa chính.
  * Nội dung chính (Chia đoạn rõ ràng).
  * **Lưu ý an toàn:** Khối Box nổi bật (Nền vàng/đỏ nhạt, Icon Warning) mô tả các rủi ro hoặc điều cấm kỵ.
* **Primary CTA:** Nút "Đánh dấu đã đọc" (Dưới cùng của bài viết).
* **Secondary CTA:** Nút "Cần hỗ trợ?" (Mở ra luồng Dịch vụ xe / Hỗ trợ).
* **Navigation:** Nút Back (Quay lại Screen 03).
* **Empty/Error state:** Lỗi tải trang: "Không thể tải nội dung, vui lòng kiểm tra kết nối".

## Screen 05: Bài đã lưu

* **Purpose:** Kho lưu trữ cá nhân để truy cập nhanh các bài viết quan trọng (VD: Bảng áp suất lốp).
* **Header:** "Bài đã lưu"
* **Main content:**
  * Danh sách Article Cards giống Screen 03.
  * Có thêm Icon [X] hoặc nút "Bỏ lưu" trên mỗi Card.
* **Primary CTA:** Bấm vào Card (Đi tới Screen 04).
* **Secondary CTA:** Nút "Bỏ lưu" (Xóa khỏi danh sách).
* **Navigation:** Nút Back (Quay lại màn hình trước đó).
* **Empty state:** "Bạn chưa lưu bài viết nào."
* **Error state:** N/A.