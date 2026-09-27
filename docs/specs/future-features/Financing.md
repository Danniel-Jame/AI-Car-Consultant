# Financing

## Feature Overview

**Tên tính năng:** Mua xe trả góp online

Tính năng hỗ trợ khách hàng nhanh chóng hình dung phương án mua xe trả góp và để lại yêu cầu tư vấn hoặc đăng ký hồ sơ ban đầu. Luồng được thiết kế theo hướng đơn giản, dễ hiểu và ưu tiên tạo lead thay vì xây dựng một hệ thống tài chính hoàn chỉnh.

## User Goal

Người dùng có thể:

- Đi từ trang thông tin xe đến chức năng mua trả góp.
- Nhập khoản trả trước và thời hạn vay.
- Xem mức trả hàng tháng ước tính.
- Gửi yêu cầu nhận tư vấn.
- Đăng ký hồ sơ ban đầu.
- Theo dõi trạng thái yêu cầu đã gửi.

## Entry Point

Các điểm vào chính:

1. Từ trang chi tiết xe, chọn **Mua trả góp**.
2. Từ kết quả tư vấn xe, chọn **Tìm hiểu trả góp**.
3. Từ khu vực thông tin khách hàng, chọn **Hồ sơ trả góp** để xem yêu cầu đã tạo.

## Required Inputs

Thông tin tối thiểu cần có cho bản MVP:

- Mẫu xe / variant đã chọn.
- Giá xe tham chiếu.
- Khoản trả trước.
- Thời hạn vay.
- Thông tin liên hệ cơ bản khi gửi yêu cầu tư vấn hoặc hồ sơ.

Có thể bổ sung thông tin thu nhập hoặc nhu cầu vay ở bước tiếp theo nếu cần cho quy trình tư vấn, nhưng không bắt buộc trong bước tính toán ban đầu.

## Calculation Concept

Hệ thống chỉ đưa ra **ước tính khoản trả hàng tháng**, không thể hiện đây là kết quả phê duyệt tín dụng.

Nguyên tắc:

- Giá xe lấy từ catalog hoặc giá hiển thị trên trang xe.
- Khoản vay ước tính = giá xe - khoản trả trước.
- Người dùng chọn thời hạn vay từ một số lựa chọn đơn giản.
- Kết quả hàng tháng được hiển thị dưới dạng **ước tính tham khảo**.
- Lãi suất, phí và điều kiện thực tế có thể thay đổi theo đơn vị tài chính và hồ sơ khách hàng.

Trong MVP, chưa cần hỗ trợ nhiều ngân hàng hoặc nhiều gói tín dụng đồng thời.

## Main User Flow

```text
Trang chi tiết xe
    ↓
[Mua trả góp]
    ↓
Nhập khoản trả trước + thời hạn vay
    ↓
Xem khoản trả hàng tháng ước tính
    ↓
┌──────────────────────┬─────────────────────┐
│ [Nhận tư vấn]        │ [Đăng ký hồ sơ]     │
└──────────────────────┴─────────────────────┘
    ↓                         ↓
Gửi thông tin liên hệ     Nhập thông tin cơ bản
    ↓                         ↓
Xác nhận yêu cầu          Xác nhận hồ sơ
    └──────────────┬──────────┘
                   ↓
             Theo dõi trạng thái
```

## Screens

### Screen 01 — Trang trả góp của xe

**Mục đích:** giới thiệu nhanh giá xe và mở công cụ ước tính.

**Nội dung:**
- Tên xe / variant.
- Giá xe.
- Nút **Mua trả góp** hoặc **Tính khoản trả**.
- Thông tin giải thích ngắn về hình thức ước tính.

### Screen 02 — Công cụ ước tính

**Mục đích:** cho người dùng nhập các thông số cơ bản.

**Nội dung:**
- Giá xe.
- Trường khoản trả trước.
- Lựa chọn thời hạn vay.
- Kết quả khoản trả hàng tháng ước tính.
- Ghi chú về tính chất tham khảo.

### Screen 03 — Nhận tư vấn

**Mục đích:** thu lead với số lượng thông tin tối thiểu.

**Nội dung:**
- Họ tên.
- Số điện thoại.
- Kênh liên hệ mong muốn nếu cần.
- Xe đã chọn.
- Phương án trả góp hiện tại.
- Nút **Gửi yêu cầu tư vấn**.

### Screen 04 — Đăng ký hồ sơ

**Mục đích:** tiếp nhận thông tin cơ bản cho bước tư vấn hồ sơ.

**Nội dung:**
- Thông tin cá nhân cơ bản.
- Thông tin liên hệ.
- Xe / variant.
- Phương án trả góp đã chọn.
- Thông báo rằng hồ sơ sẽ được nhân viên/đơn vị phụ trách tiếp nhận và xử lý.
- Nút **Gửi hồ sơ**.

### Screen 05 — Trạng thái yêu cầu

**Mục đích:** giúp người dùng biết yêu cầu đang ở bước nào.

**Các trạng thái tối giản:**
- Đã gửi.
- Đang được tư vấn.
- Cần bổ sung thông tin.
- Đã tiếp nhận / đang xử lý.
- Hoàn tất.

## Buttons / CTA

| Button | Action | Destination |
|---|---|---|
| **Mua trả góp** | Mở luồng trả góp của xe hiện tại | Trang ước tính |
| **Tính khoản trả** | Tính lại theo thông tin người dùng nhập | Kết quả ước tính |
| **Nhận tư vấn** | Mở form thu lead | Form tư vấn |
| **Đăng ký hồ sơ** | Mở form hồ sơ ban đầu | Form hồ sơ |
| **Gửi yêu cầu tư vấn** | Tạo yêu cầu tư vấn | Trạng thái yêu cầu |
| **Gửi hồ sơ** | Tạo yêu cầu hồ sơ | Trạng thái hồ sơ |
| **Theo dõi yêu cầu** | Mở yêu cầu đã tạo | Application Status |
|

## Result Display

Kết quả cần nổi bật và dễ hiểu:

- **Khoản trả hàng tháng ước tính**.
- Khoản trả trước.
- Khoản vay ước tính.
- Thời hạn vay.

Mỗi kết quả phải kèm chú thích rõ rằng đây là **ước tính tham khảo**, không phải cam kết hoặc phê duyệt tín dụng.

Không nên hiển thị quá nhiều bảng biểu hoặc thuật ngữ tài chính trong màn hình đầu tiên.

## Lead Submission

Khi người dùng chọn **Nhận tư vấn** hoặc **Đăng ký hồ sơ**, hệ thống tạo một yêu cầu gắn với:

- Người dùng.
- Xe / variant.
- Phương án trả góp đã nhập.
- Thời điểm gửi.
- Loại yêu cầu.
- Trạng thái hiện tại.

Mục tiêu của MVP là chuyển người dùng từ bước tính toán sang **một lead có thể xử lý được**.

## Application Status

Trạng thái cần được thể hiện rõ bằng nhãn ngắn và mô tả đơn giản.

Ví dụ:

```text
Đã gửi
↓
Đang được tư vấn
↓
Cần bổ sung thông tin
↓
Đang xử lý
↓
Hoàn tất
```

Nếu có yêu cầu bổ sung thông tin, người dùng cần thấy rõ:

- Nội dung cần bổ sung.
- Nút **Bổ sung thông tin**.
- Hạn hoặc ghi chú liên quan nếu có.

## Privacy / Consent

Trước khi gửi thông tin cá nhân, người dùng cần được thông báo ngắn gọn về việc dữ liệu được sử dụng để tiếp nhận và xử lý yêu cầu.

Yêu cầu tối thiểu:

- Có thông tin về mục đích thu thập.
- Người dùng chủ động xác nhận trước khi gửi.
- Không yêu cầu các dữ liệu nhạy cảm hoặc giấy tờ không cần thiết ở giai đoạn MVP.
- Không trình bày rằng người dùng đã được ngân hàng hoặc tổ chức tài chính phê duyệt khi chưa có kết quả chính thức.

## Out of Scope

Không thực hiện trong giai đoạn MVP:

- Phê duyệt tín dụng tự động.
- KYC đầy đủ.
- Xử lý hợp đồng điện tử.
- Kết nối nhiều ngân hàng hoặc nhiều tổ chức tài chính ngay từ đầu.
- So sánh hàng loạt gói vay phức tạp.
- Tự động giải ngân.
- Tích hợp thanh toán online hoàn chỉnh.

## Future Extension

Có thể mở rộng sau khi luồng MVP ổn định:

- Tích hợp một hoặc nhiều đối tác tài chính.
- So sánh các phương án vay.
- Tính toán lãi suất và tổng chi phí theo từng gói.
- Bổ sung KYC và upload hồ sơ.
- Theo dõi tiến trình hồ sơ chi tiết.
- Hỗ trợ ký hợp đồng điện tử.
- Tích hợp thanh toán và các bước hoàn tất giao dịch.

## UX Principles

- **Tối giản:** người dùng chỉ cần nhập những thông tin cần thiết.
- **Minh bạch:** luôn phân biệt rõ giữa số liệu ước tính và kết quả chính thức.
- **CTA rõ ràng:** ưu tiên hai hành động chính là **Nhận tư vấn** và **Đăng ký hồ sơ**.
- **Ít bước:** mục tiêu là hoàn thành phép tính trong một màn hình chính và gửi yêu cầu trong một luồng ngắn.
- **Thân thiện:** sử dụng ngôn ngữ phổ thông, tránh thuật ngữ tài chính không cần thiết.
