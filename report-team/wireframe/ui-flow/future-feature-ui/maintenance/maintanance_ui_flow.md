# Feature: Bảo dưỡng & Sửa chữa xe (Maintenance & Repair)

## 1. Mục đích
Mô tả toàn bộ hành trình của người dùng sau khi đã sở hữu xe, cho phép họ dễ dàng yêu cầu các dịch vụ bảo dưỡng, sửa chữa hoặc hỗ trợ sự cố một cách nhanh chóng và thuận tiện.

## 2. Entry Point (Điểm vào)
- Từ màn hình trang chủ (Home), người dùng chọn tab hoặc nút **"My Car" (Xe của tôi)**.

## 3. Main User Flow (Luồng chính)

```text
[Home] 
   ↓ (Nhấn "My Car")
[01. My Car / Chọn xe đang sở hữu]
   ↓ (Nhấn "Dịch vụ xe")
[02. Dịch vụ xe]
   ↓ (Nhấn "Yêu cầu hỗ trợ mới")
[03. Chọn vấn đề + Loại hỗ trợ]
   ↓ 
 ┌─────────────────────────────┬─────────────────────────────┬─────────────────────────────┐
 │ Chọn "Đặt lịch bảo dưỡng"   │ Chọn "Hỗ trợ từ xa"         │ Chọn "Hỗ trợ tận nhà"       │
 └─────────────────────────────┴─────────────────────────────┴─────────────────────────────┘
   ↓                             ↓                             ↓
[04a. Chọn Cơ sở & Thời gian] [04b. Nhập SĐT & Mô tả]       [04c. Nhập Địa chỉ & Thời gian]
   ↘                             ↓                             ↙
[05. Xác nhận yêu cầu]
   ↓ (Nhấn "Xác nhận gửi")
[06. Trạng thái yêu cầu (Đã tiếp nhận)]
```

## 4. Chi tiết các nhánh hỗ trợ
- **Đặt lịch bảo dưỡng/sửa chữa:** Dành cho các mốc bảo dưỡng định kỳ hoặc mang xe tới xưởng. Yêu cầu chọn Showroom/Xưởng dịch vụ và Ngày/Giờ.
- **Hỗ trợ từ xa:** Dành cho các lỗi phần mềm, thắc mắc cách sử dụng hoặc cần tư vấn gấp. Yêu cầu nhập số điện thoại và mô tả lỗi để kỹ thuật viên gọi lại.
- **Hỗ trợ tận nhà (Mobile Service):** Dành cho xe không thể di chuyển (cứu hộ pin, xịt lốp...). Yêu cầu cung cấp vị trí/địa chỉ hiện tại và thời gian mong muốn.

## 5. Điều kiện chuyển màn hình
- **01 -> 02:** Người dùng phải có ít nhất 1 xe đã liên kết/mua.
- **02 -> 03:** Chọn tạo yêu cầu mới.
- **03 -> 04:** Người dùng phải chọn ít nhất 1 nhóm vấn đề (ví dụ: Động cơ, Lốp, Phần mềm) và chọn 1 trong 3 loại hỗ trợ.
- **04 -> 05:** Đã điền đầy đủ các trường thông tin bắt buộc (thời gian, địa điểm hoặc SĐT).
- **05 -> 06:** Nhấn xác nhận.

## 6. Flow khi người dùng quay lại (Returning User)
- Mở **My Car** -> Mở **Dịch vụ xe**.
- Nếu có yêu cầu đang xử lý, hiển thị ngay thẻ "Yêu cầu đang diễn ra" ở đầu trang.
- Nhấn vào thẻ để đi thẳng đến màn hình **[06. Trạng thái yêu cầu]**.

## 7. States cơ bản
- **Empty State:** Tại màn hình [01] nếu chưa có xe, hiển thị "Bạn chưa sở hữu xe nào" kèm nút "Khám phá xe". Tại màn hình [02], nếu chưa từng sửa chữa, hiển thị "Chưa có lịch sử dịch vụ".
- **Error State:** Lỗi mất mạng khi gửi yêu cầu -> "Không thể gửi yêu cầu, vui lòng thử lại"; Lỗi thiếu thông tin -> "Vui lòng chọn ngày giờ".

## 8. Out of Scope (Ngoài phạm vi)
- Không có chẩn đoán kỹ thuật tự động bằng AI (chỉ user tự chọn vấn đề từ list có sẵn).
- Không có luồng thanh toán online cho dịch vụ bảo dưỡng (thanh toán tại xưởng).
- Không thiết kế dashboard quản lý dịch vụ phức tạp.