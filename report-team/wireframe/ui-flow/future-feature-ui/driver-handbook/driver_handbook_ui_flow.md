# Feature: Sổ tay xe & Lái xe an toàn

## 1. Mục đích
Mô tả flow tra cứu kiến thức sử dụng xe và lái xe an toàn theo hướng tối giản, trực quan. Giúp người dùng dễ dàng tìm kiếm, đọc và lưu trữ các hướng dẫn quan trọng (sạc xe, chăm sóc xe, xử lý tình huống). Đặc biệt: không biến hệ thống này thành một nền tảng học trực tuyến (LMS) phức tạp.

## 2. Entry Point
- Nút hoặc Tab **"Sổ tay xe"** (hoặc Kiến thức/Hướng dẫn) nằm trên trang chủ (Home).

## 3. Main User Flow

```text
[Home]
   ↓ (Nhấn "Sổ tay xe")
[01. Sổ tay xe (Trang chủ thư viện)]
   ↓ (Sử dụng Search bar HOẶC Nhấn "Xem tất cả chủ đề")
 ┌─────────────────────────────┐
 │ [02. Danh mục kiến thức]    │ ← (Sạc xe / Làm quen / Chăm sóc / Lái xe an toàn / Tình huống)
 └─────────────┬───────────────┘
   ↓ (Chọn một chủ đề)
[03. Danh sách bài viết]
   ↓ (Chọn một bài viết)
[04. Chi tiết bài viết]
   ↓ 
 ┌─────────────────────────────┬─────────────────────────────┐
 │ (Nhấn "Lưu bài")            │ (Nhấn "Cần hỗ trợ?")        │
 │ Thêm vào [05. Bài đã lưu]   │ Chuyển sang luồng Dịch vụ   │
 └─────────────────────────────┴─────────────────────────────┘
```

## 4. Các quy tắc quan trọng trong Flow (Luồng chức năng)
- **Tra cứu nhanh (Browse & Search):** Người dùng có thể tìm kiếm bằng từ khóa (Search bar) ở màn hình chính hoặc duyệt theo các danh mục tĩnh (Category card).
- **Tương tác đọc (Reading progress):** Chỉ sử dụng thanh cuộn cơ bản. Không có thanh tiến độ học tập phần trăm (%).
- **Lưu trữ & Đánh dấu:** Nút "Lưu bài" (Bookmark) để đọc lại sau. Nút "Đánh dấu đã đọc" để theo dõi cá nhân. Cả hai thao tác đều chỉ thay đổi trạng thái UI của nút mà không đòi hỏi chuyển trang.
- **Cross-linking (Liên kết hỗ trợ):** Cuối mỗi bài viết hướng dẫn xử lý sự cố luôn có CTA chuyển hướng sang tính năng "Yêu cầu hỗ trợ" (luồng Bảo dưỡng/Sửa chữa).

## 5. States cơ bản
- **Empty State:** Tại màn hình "Bài đã lưu", nếu chưa có bài nào, hiển thị "Bạn chưa lưu bài viết nào". Tại màn hình tìm kiếm, nếu không có từ khóa phù hợp, hiển thị "Không tìm thấy bài viết phù hợp".
- **Selected/Active State:** Icon "Lưu bài" chuyển sang màu đậm/đặc (Solid) khi bài đã được lưu.

## 6. Out of Scope (Ngoài phạm vi)
- Không xây dựng thành hệ thống LMS (Learning Management System).
- Không có bài kiểm tra (Quiz), chấm điểm hay cấp chứng chỉ.
- Không có hệ thống bình luận (Comment) hay đánh giá sao (Rating) phức tạp dưới bài viết.
- Không tích hợp Video streaming nặng (chỉ dùng hình ảnh minh họa tĩnh hoặc link video Youtube nếu có).