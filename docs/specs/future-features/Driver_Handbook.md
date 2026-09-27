# Driver Handbook

## 1. Feature Overview

**Driver Handbook** là khu vực kiến thức trong ứng dụng, giúp người dùng nhanh chóng tìm và đọc các hướng dẫn ngắn về cách sử dụng xe, sạc xe, chăm sóc xe, lái xe an toàn và xử lý các tình huống cơ bản.

Feature được thiết kế theo hướng **knowledge center đơn giản**, ưu tiên nội dung ngắn, dễ tìm, dễ đọc và có khả năng dẫn người dùng sang khu vực hỗ trợ khi phát sinh vấn đề cần xử lý.

### Core Experience

Người dùng có thể:

1. Mở trang **Sổ tay**.
2. Chọn nhóm kiến thức hoặc tìm kiếm nội dung.
3. Mở một bài viết ngắn.
4. Đánh dấu **Đã đọc** hoặc **Lưu** bài viết.
5. Chuyển sang **Hỗ trợ** khi bài viết liên quan đến một sự cố cần trợ giúp.

---

## 2. User Goal

Người dùng cần một nơi tập trung để:

- Hiểu nhanh các thao tác cơ bản khi sử dụng xe.
- Tìm hướng dẫn về sạc và chăm sóc xe.
- Tra cứu các nguyên tắc lái xe an toàn.
- Biết cách xử lý một số tình huống cơ bản.
- Có thể lưu lại những nội dung hữu ích để xem lại.
- Dễ dàng chuyển sang hỗ trợ khi vấn đề vượt quá phạm vi tự xử lý.

### UX Goal

- Ít bước.
- Nội dung rõ ràng.
- Tiêu đề dễ hiểu.
- Ưu tiên thông tin quan trọng trước.
- Không yêu cầu người dùng học theo bài hoặc hoàn thành khóa học.

---

## 3. Content Categories

Trang Sổ tay gồm các nhóm kiến thức chính:

### 3.1. Làm quen xe

Nội dung cơ bản giúp người dùng làm quen với:

- Các khu vực chính trên xe.
- Các nút và chức năng thường dùng.
- Cách khởi động và vận hành cơ bản.
- Các thông báo hoặc biểu tượng thường gặp.

### 3.2. Sạc xe

Nội dung tập trung vào:

- Cách sạc xe.
- Các bước chuẩn bị trước khi sạc.
- Lưu ý khi sạc tại nhà.
- Lưu ý khi sử dụng trạm sạc.
- Một số tình huống thường gặp khi sạc.

### 3.3. Chăm sóc xe

Bao gồm các hướng dẫn cơ bản về:

- Kiểm tra tình trạng xe.
- Vệ sinh và bảo quản xe.
- Các hạng mục nên kiểm tra định kỳ.
- Những dấu hiệu cần đưa xe đi kiểm tra.

### 3.4. Lái xe an toàn

Nội dung gồm:

- Các nguyên tắc lái xe an toàn.
- Chuẩn bị trước khi khởi hành.
- Giữ khoảng cách an toàn.
- Xử lý trong điều kiện thời tiết hoặc giao thông khó khăn.
- Các lưu ý khi sử dụng tính năng hỗ trợ lái xe.

### 3.5. Xử lý tình huống cơ bản

Các hướng dẫn ngắn cho những tình huống phổ biến, ví dụ:

- Xe có cảnh báo bất thường.
- Không thể sạc.
- Xe không phản hồi như bình thường.
- Sự cố cần dừng xe và kiểm tra.
- Khi nào nên liên hệ hỗ trợ.

---

## 4. Entry Points

Người dùng có thể truy cập Sổ tay từ các vị trí sau:

### Primary Entry Point

**Trang chủ → Sổ tay**

Đây là entry point chính và dễ nhận biết nhất.

### Secondary Entry Points

- **Trang xe của tôi → Sổ tay**
- Từ một thông báo hoặc hướng dẫn liên quan đến xe.
- Từ màn hình **Hỗ trợ**, khi cần xem hướng dẫn trước khi gửi yêu cầu.

### Contextual Entry

Khi người dùng gặp một vấn đề, hệ thống có thể hiển thị:

> "Xem hướng dẫn trước"

Nếu bài viết liên quan tồn tại, người dùng có thể đọc bài trước khi chuyển sang chức năng hỗ trợ.

---

## 5. Navigation Flow

Luồng chính:

```text
[Trang chủ]
    ↓
[Sổ tay]
    ↓
[Chọn nhóm kiến thức]
    ↓
[Danh sách bài viết]
    ↓
[Chi tiết bài viết]
    ├── [Đã đọc]
    ├── [Lưu]
    └── [Cần hỗ trợ]
              ↓
         [Hỗ trợ]
```

### Alternative Flow

```text
[Sổ tay]
    ↓
[Tìm kiếm]
    ↓
[Kết quả]
    ↓
[Bài viết]
```

### Saved Flow

```text
[Sổ tay]
    ↓
[Bài đã lưu]
    ↓
[Chi tiết bài viết]
```

Nguyên tắc điều hướng:

- Luôn có nút quay lại.
- Không tạo quá nhiều tầng menu.
- Người dùng có thể đi từ nhóm kiến thức → bài viết trong tối đa vài thao tác.
- Nút **Hỗ trợ** chỉ xuất hiện khi thực sự liên quan đến nội dung bài viết.

---

## 6. Article Structure

Mỗi bài viết nên có cấu trúc ngắn và thống nhất.

### Article Header

- Tiêu đề.
- Nhóm kiến thức.
- Thời gian đọc ước tính nếu cần.

### Article Body

Ưu tiên:

1. Tóm tắt ngắn.
2. Các bước hoặc thông tin chính.
3. Hình minh họa khi thực sự hữu ích.
4. Lưu ý quan trọng.
5. Hướng xử lý tiếp theo nếu có sự cố.

### Example

```text
Cách sạc xe

Tóm tắt:
Thực hiện 4 bước để bắt đầu sạc.

1. Đỗ xe đúng vị trí.
2. Kiểm tra đầu sạc.
3. Kết nối đầu sạc.
4. Kiểm tra trạng thái sạc.

[Hình minh họa]

Lưu ý:
Không tiếp tục sử dụng nếu xuất hiện cảnh báo bất thường.

[Cần hỗ trợ]
```

### Content Rules

- Mỗi bài chỉ tập trung vào một chủ đề.
- Dùng câu ngắn và từ ngữ phổ biến.
- Ưu tiên checklist hoặc từng bước khi hướng dẫn thao tác.
- Không đưa quá nhiều thông tin kỹ thuật vào cùng một bài.
- Thông tin an toàn phải được làm nổi bật.

---

## 7. Main Buttons

### `Sổ tay`

Mở trang chính của Driver Handbook.

### `Xem chủ đề`

Mở danh sách bài viết trong một nhóm kiến thức.

### `Tìm kiếm`

Tìm bài viết theo từ khóa.

### `Đã đọc`

Đánh dấu bài viết đã được người dùng xem.

### `Lưu`

Lưu hoặc bỏ lưu bài viết.

### `Bài đã lưu`

Mở danh sách các bài viết người dùng đã lưu.

### `Cần hỗ trợ`

Chuyển người dùng sang khu vực hỗ trợ khi vấn đề cần xử lý thực tế.

### `Quay lại`

Trở về màn hình trước.

---

## 8. Search / Filter

### Search

Cho phép tìm kiếm theo:

- Tên bài viết.
- Từ khóa.
- Nội dung/chủ đề phổ biến.

Ví dụ:

```text
"Tìm kiếm: sạc"
```

Có thể trả về:

- Cách sạc xe.
- Lưu ý khi sạc.
- Xử lý khi xe không nhận sạc.

### Filter

Chỉ cần filter đơn giản theo **nhóm kiến thức**:

```text
Tất cả
Làm quen xe
Sạc xe
Chăm sóc xe
Lái xe an toàn
Xử lý tình huống
```

Không cần xây dựng hệ thống filter nhiều tầng.

### Search Empty State

Khi không tìm thấy kết quả:

> "Chưa tìm thấy hướng dẫn phù hợp."

Kèm CTA:

```text
[Liên hệ hỗ trợ]
```

---

## 9. Save / Read Status

### Read Status

Người dùng có thể đánh dấu một bài là **Đã đọc**.

Trạng thái có thể hiển thị đơn giản:

```text
[○ Chưa đọc]
[✓ Đã đọc]
```

Không cần theo dõi phần trăm hoàn thành.

### Save Status

Người dùng có thể:

```text
[♡ Lưu]
[♥ Đã lưu]
```

Các bài đã lưu được tập trung tại:

```text
[Sổ tay]
   ↓
[Bài đã lưu]
```

### Principles

- Thao tác lưu/đọc không được làm gián đoạn việc đọc.
- Không yêu cầu người dùng xác nhận nhiều lần.
- Trạng thái nên được cập nhật ngay sau khi nhấn nút.

---

## 10. Safety Notice

Driver Handbook có thể chứa nội dung liên quan trực tiếp đến an toàn xe và người lái, vì vậy các hướng dẫn phải phân biệt rõ giữa:

- **Thông tin tham khảo.**
- **Hướng dẫn thao tác thông thường.**
- **Tình huống cần liên hệ hỗ trợ.**
- **Tình huống khẩn cấp cần ưu tiên an toàn.**

### Safety Principles

- Không hướng dẫn người dùng tự sửa chữa các lỗi kỹ thuật nguy hiểm.
- Không khuyến khích tiếp tục lái xe khi có dấu hiệu có thể gây mất an toàn.
- Khi nội dung chỉ mang tính tham khảo, phải thể hiện rõ giới hạn.
- Với tình huống nghiêm trọng, ưu tiên CTA **Cần hỗ trợ** thay vì hướng dẫn xử lý phức tạp.

### Example

```text
Nếu xuất hiện cảnh báo bất thường:

[Không tiếp tục sử dụng xe nếu không an toàn]

[Liên hệ hỗ trợ]
```

Nội dung an toàn phải được ưu tiên hơn mục tiêu cung cấp thật nhiều kiến thức.

---

## 11. Out of Scope

Không triển khai các chức năng sau trong giai đoạn đầu:

- Hệ thống khóa học hoặc chương trình học.
- Quiz hoặc bài kiểm tra phức tạp.
- Gamification.
- Điểm thưởng hoặc huy hiệu.
- Theo dõi tiến độ học tập chi tiết.
- Nội dung quá dài hoặc dạng tài liệu chuyên sâu.
- Hệ thống quản trị nội dung phức tạp trong frontend.
- Cá nhân hóa kiến thức bằng mô hình AI ở mức phức tạp.
- Tư vấn kỹ thuật chuyên sâu thay cho kỹ thuật viên.
- Chẩn đoán lỗi xe tự động từ nội dung sổ tay.

---

## 12. Future Extension

Sau khi Driver Handbook ổn định, có thể mở rộng theo hướng nhẹ nhàng:

### Personalized Handbook

Hiển thị nội dung phù hợp với mẫu xe/variant người dùng đang sở hữu.

### Contextual Guidance

Hiển thị bài viết liên quan dựa trên:

- Xe đang sử dụng.
- Tình huống người dùng đang gặp.
- Tính năng đang được sử dụng.

### Multimedia

Bổ sung:

- Hình minh họa.
- Video hướng dẫn ngắn.
- Infographic.

Chỉ bổ sung khi giúp người dùng hiểu thao tác nhanh hơn.

### Maintenance Integration

Liên kết bài viết với tính năng **Bảo dưỡng / Sửa chữa**.

Ví dụ:

```text
[Bài viết: Khi nào cần bảo dưỡng?]
           ↓
      [Đặt lịch bảo dưỡng]
```

### Support Integration

Liên kết trực tiếp từ nội dung sự cố:

```text
[Bài viết xử lý sự cố]
        ↓
[Nếu không tự xử lý được]
        ↓
[Hỗ trợ từ xa / Tận nhà / Đặt lịch]
```

### Content Management

Về sau có thể bổ sung hệ thống quản lý nội dung và cập nhật bài viết, nhưng không nằm trong phạm vi MVP của feature này.
