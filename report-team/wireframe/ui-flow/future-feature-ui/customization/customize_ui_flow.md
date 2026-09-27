# Feature: Customize Xe (Cá nhân hóa)

## 1. Mục đích
Mô tả flow khám phá và cá nhân hóa xe theo hướng nhanh, trực quan. Người dùng có thể tự do thay đổi màu sắc, nội thất và phụ kiện mà không bị sa đà vào các cấu hình kỹ thuật hay hệ thống giá phức tạp.

## 2. Entry Point
- Nút **"Customize xe"** hoặc **"Thiết kế xe"** nằm trên trang Chi tiết xe.

## 3. Main User Flow

```text
[Trang chi tiết xe]
   ↓ (Nhấn "Customize xe")
[01. Chọn phiên bản (Variant)]
   ↓ (Nhấn "Tiếp tục thiết kế")
[02. Customize xe] ← (Có thể chuyển đổi giữa 3 Tab: Ngoại thất / Nội thất / Phụ kiện)
   ↓ (Chọn Option: Màu xe, Mâm xe, Bọc ghế...) ⟳ Cập nhật ảnh Preview 2D
   ↓ (Nhấn "Xem trước & Tổng hợp")
[03. Preview & Cấu hình đã chọn]
   ↓ (Nhấn "Đăng ký tư vấn")
[04. Đăng ký tư vấn]
   ↓ (Nhấn "Gửi yêu cầu")
[Hoàn tất & Chờ liên hệ]
```

## 4. Các quy tắc quan trọng trong Flow (Luồng chức năng)
- **Tương tác trực quan:** Hình ảnh xe lớn ở nửa trên màn hình tự động cập nhật ngay lập tức khi người dùng chọn một option bên dưới (không cần reload/3D thật, chỉ cần đổi ảnh 2D).
- **Tính linh hoạt (Skip & Edit):** 
  - Tại Screen 01, người dùng có quyền nhấn "Bỏ qua & Nhận tư vấn" để đi thẳng tới Screen 04.
  - Tại Screen 03 (Tổng hợp), người dùng có thể nhấn nút "Chỉnh sửa" để quay lại Screen 02 tiếp tục thay đổi.
- **Tính lưu trữ (Save state):** 
  - Tại Screen 03 có nút "Lưu cấu hình". Lưu ở đây chỉ là lưu lại bản nháp vào hồ sơ cá nhân để xem lại sau, **không phải là giỏ hàng (Cart) hay Checkout thanh toán**.
  - Sau khi lưu, người dùng có thể thoát ra và quay lại chỉnh sửa sau.

## 5. States cơ bản
- **Empty State:** Tại màn hình Phụ kiện, nếu phiên bản xe không hỗ trợ phụ kiện, hiển thị "Không có phụ kiện khả dụng cho phiên bản này".
- **Selected State:** Option đang được chọn phải có viền sáng (Highlight) và biểu tượng dấu tick rõ ràng.

## 6. Out of Scope (Ngoài phạm vi)
- Không có mô phỏng 3D xoay 360 độ (chỉ dùng ảnh tĩnh 2D chất lượng cao thay đổi theo màu).
- Không có hệ thống giá chi tiết cho từng con ốc/từng option (giữ UI đơn giản).
- Không có thanh trượt (slider) so sánh thông số kỹ thuật ở luồng này.
- Không có chức năng đặt cọc / thanh toán trực tuyến (payment gateway).