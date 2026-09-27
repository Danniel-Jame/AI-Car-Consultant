# Feature: Mua trả góp online (Financing)

## 1. Mục đích
Mô tả flow cho phép người dùng tự ước tính chi phí mua xe trả góp hàng tháng một cách nhanh chóng, sau đó để lại yêu cầu tư vấn hoặc đăng ký hồ sơ. Đây là công cụ thu thập thông tin (Lead generation), **không phải** quy trình thẩm định hay phê duyệt tín dụng ngân hàng hoàn chỉnh.

## 2. Entry Point
- Nút **"Mua trả góp"** hoặc **"Dự toán chi phí"** trên trang Chi tiết xe.

## 3. Main User Flow

```text
[Trang chi tiết xe]
   ↓ (Nhấn "Mua trả góp")
[01. Ước tính trả góp (Calculator)] 
   ↓ (Thay đổi Trả trước / Thời hạn ⟳ Tự động tính lại khoản trả/tháng)
   ↓ 
 ┌─────────────────────────────┬─────────────────────────────┐
 │ Chọn "Nhận tư vấn"          │ Chọn "Đăng ký hồ sơ"        │
 └─────────────────────────────┴─────────────────────────────┘
   ↓                             ↓
[02a. Nhập Form liên hệ]      [02b. Nhập Form thông tin vay]
   ↘                             ↙
[03. Xác nhận thông tin]
   ↓ (Nhấn "Gửi yêu cầu")
[04. Trạng thái yêu cầu (Đã tiếp nhận)]
```

## 4. Các quy tắc quan trọng trong Flow (Luồng chức năng)
- **Tương tác trực quan (Auto-update):** Bất cứ khi nào người dùng thay đổi "Khoản trả trước" hoặc "Thời hạn vay", hệ thống phải tự động tính toán lại và hiển thị "Khoản trả hàng tháng" ngay lập tức mà không cần tải lại trang.
- **Input tối thiểu:** 
  - Mức trả trước: Hỗ trợ thanh kéo (Slider) hoặc nhập số trực tiếp (từ 20% đến 80% giá trị xe).
  - Thời hạn vay: Chọn theo mốc cố định (12, 24, 36, 48, 60, 72, 84 tháng).
- **Phân nhánh CTA:**
  - *Nhận tư vấn:* Form ngắn gọn (Tên, SĐT) dành cho người chỉ muốn hỏi thêm.
  - *Đăng ký hồ sơ:* Form có thêm vài trường thông tin (Mức thu nhập, Tỉnh thành) để sale có cơ sở tư vấn gói vay, nhưng không yêu cầu tải lên giấy tờ tuỳ thân (KYC).
- **Disclaimer bắt buộc:** Ở mọi màn hình hiển thị số tiền, phải ghi rõ: *"Khoản thanh toán hiển thị chỉ mang tính ước tính và có thể thay đổi theo điều kiện thực tế."*

## 5. States cơ bản
- **Empty State:** N/A (Màn hình Calculator luôn lấy giá xe mặc định từ trang trước đó để tính toán ngay).
- **Error State:** Nếu nhập khoản trả trước không hợp lệ (bằng chữ, nhỏ hơn 20% hoặc vượt quá hạn mức tối đa 80% giá trị xe), hệ thống tự động đưa về mức giới hạn gần nhất (tối thiểu 20% hoặc tối đa 80%) kèm thông báo gợi ý.

## 6. Out of Scope (Ngoài phạm vi)
- Không yêu cầu định danh khách hàng (KYC) điện tử.
- Không kết nối API trực tiếp với hệ thống phê duyệt của ngân hàng (Core Banking).
- Không yêu cầu người dùng upload ảnh CCCD, Hợp đồng lao động hay Bảng lương.
- Không hiển thị hợp đồng tín dụng.