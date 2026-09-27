# Customization

## Feature Overview

Tính năng **Customization** cho phép người dùng khám phá và hình dung cách cá nhân hóa chiếc xe theo nhu cầu cá nhân. Trọng tâm là trải nghiệm đơn giản: **chọn nhanh → xem preview → lưu cấu hình hoặc gửi yêu cầu tư vấn**.

Tính năng này là một trải nghiệm bổ sung cho MVP tư vấn xe, không thay thế luồng tư vấn xe cốt lõi và không yêu cầu một hệ thống configurator kỹ thuật phức tạp.

---

## User Goal

Người dùng có thể:

- Chọn mẫu xe/variant muốn cá nhân hóa.
- Chọn các nhóm tùy chỉnh phù hợp.
- Xem lại các lựa chọn đã chọn.
- Xem preview trực quan ở mức đơn giản.
- Lưu cấu hình để xem lại.
- Gửi yêu cầu để được tư vấn thêm.

Mục tiêu UX là giúp người dùng hiểu nhanh **“chiếc xe này có thể được tùy chỉnh như thế nào?”** mà không phải xử lý quá nhiều thông tin kỹ thuật.

---

## Customization Categories

### 1. Ngoại thất

Các lựa chọn trực quan, dễ hiểu, ví dụ:

- Màu xe.
- Mâm/lốp hoặc tùy chọn ngoại thất phù hợp.
- Một số phụ kiện ngoại thất được hỗ trợ.

### 2. Nội thất

Các lựa chọn ở mức cơ bản, ví dụ:

- Màu hoặc phối màu nội thất.
- Một số trang bị/nội thất tùy chọn.

### 3. Phụ kiện

Các phụ kiện có thể lựa chọn thêm, ví dụ:

- Phụ kiện tiện ích.
- Phụ kiện bảo vệ.
- Phụ kiện phục vụ nhu cầu sử dụng hằng ngày.

> Chỉ hiển thị những tùy chọn đã được định nghĩa và hỗ trợ trong catalog hoặc dữ liệu sản phẩm. Không tự suy diễn khả năng lắp đặt.

---

## User Flow

### Main Flow

```text
[Chọn xe / variant]
        ↓
[Customization]
        ↓
[Chọn nhóm tùy chỉnh]
   ┌────────┬────────┬──────────┐
   │Ngoại   │Nội     │Phụ kiện  │
   │thất    │thất    │          │
   └────────┴────────┴──────────┘
        ↓
[Chọn option]
        ↓
[Preview + Tóm tắt cấu hình]
        ↓
   ┌───────────────┬──────────────────┐
   │ Lưu cấu hình  │ Đăng ký tư vấn   │
   └───────────────┴──────────────────┘
```

### Alternative Flow: quay lại chỉnh sửa

```text
[Preview]
   ↓
[Chỉnh sửa]
   ↓
[Chọn lại option]
   ↓
[Preview cập nhật]
```

### Alternative Flow: chưa chọn đủ thông tin

```text
[Customization]
      ↓
[Thiếu lựa chọn bắt buộc]
      ↓
[Thông báo ngắn gọn]
      ↓
[Quay lại nhóm cần chọn]
```

---

## Screen List

### Screen 01 — Chọn xe / Variant

**Purpose:** xác định mẫu xe mà người dùng muốn cá nhân hóa.

**Content:**
- Tên xe.
- Variant.
- Hình ảnh xe.
- Nút `Bắt đầu tùy chỉnh`.

**Primary CTA:** `Bắt đầu tùy chỉnh`

---

### Screen 02 — Chọn nhóm tùy chỉnh

**Purpose:** cho người dùng chọn khu vực muốn thay đổi.

**Content:**
- Ngoại thất.
- Nội thất.
- Phụ kiện.
- Hình ảnh/thumbnail minh họa.

**Primary CTA:** `Tiếp tục`

---

### Screen 03 — Chọn option

**Purpose:** cho phép chọn các tùy chọn thuộc nhóm đã chọn.

**Content:**
- Tên option.
- Hình ảnh.
- Mô tả ngắn.
- Trạng thái đã chọn/chưa chọn.

**Primary CTA:** `Áp dụng`

---

### Screen 04 — Preview & Tóm tắt

**Purpose:** giúp người dùng kiểm tra cấu hình trước khi lưu hoặc gửi yêu cầu.

**Content:**
- Preview hình ảnh xe ở mức đơn giản.
- Danh sách các lựa chọn.
- Giá tham khảo nếu dữ liệu có sẵn.
- Ghi chú nếu một option cần xác nhận thêm.

**Primary CTA:** `Lưu cấu hình`

**Secondary CTA:** `Đăng ký tư vấn`

---

### Screen 05 — Xác nhận yêu cầu tư vấn

**Purpose:** thu thập thông tin tối thiểu để gửi yêu cầu.

**Content:**
- Cấu hình đã chọn.
- Thông tin liên hệ cần thiết.
- Ghi chú của người dùng (không bắt buộc).

**Primary CTA:** `Gửi yêu cầu`

---

## Selection Rules

- Mỗi nhóm chỉ hiển thị các option phù hợp với mẫu xe/variant đã chọn.
- Không cho phép chọn những option được đánh dấu là không tương thích.
- Khi một lựa chọn mới thay thế lựa chọn cũ trong cùng nhóm, lựa chọn cũ được cập nhật tự động.
- Các option độc lập có thể được chọn đồng thời nếu dữ liệu cho phép.
- Không ép người dùng chọn tất cả nhóm nếu customization không yêu cầu.
- Nếu option có điều kiện hoặc cần xác nhận từ tư vấn viên, hiển thị ghi chú rõ ràng.
- Không tự động khẳng định khả năng lắp đặt, giá cuối cùng hoặc thời gian giao hàng nếu chưa có dữ liệu xác thực.

---

## Buttons / CTA

| Button | Action | Destination / Result |
|---|---|---|
| `Bắt đầu tùy chỉnh` | Tạo phiên customization cho xe/variant đã chọn | Chọn nhóm tùy chỉnh |
| `Ngoại thất` | Mở nhóm tùy chỉnh ngoại thất | Danh sách option ngoại thất |
| `Nội thất` | Mở nhóm tùy chỉnh nội thất | Danh sách option nội thất |
| `Phụ kiện` | Mở nhóm phụ kiện | Danh sách phụ kiện |
| `Áp dụng` | Xác nhận lựa chọn hiện tại | Preview / nhóm tiếp theo |
| `Chỉnh sửa` | Quay lại thay đổi option | Màn hình chọn option |
| `Lưu cấu hình` | Lưu lựa chọn hiện tại | Cấu hình đã lưu |
| `Đăng ký tư vấn` | Chuyển cấu hình thành yêu cầu tư vấn | Form tư vấn |
| `Gửi yêu cầu` | Gửi thông tin liên hệ + cấu hình | Màn hình thành công |

CTA chính luôn cần rõ ràng và ưu tiên một hành động chính trên mỗi màn hình.

---

## Preview Behavior

Preview chỉ cần giúp người dùng **hình dung kết quả lựa chọn**, không cần mô phỏng vật lý hoặc dựng xe 3D thời gian thực.

### Hành vi đề xuất

- Thay ảnh preview theo option đã chọn khi có ảnh tương ứng.
- Nếu chưa có ảnh riêng, dùng ảnh xe mặc định + phần tóm tắt option.
- Cập nhật preview ngay sau khi người dùng áp dụng lựa chọn.
- Hiển thị rõ những phần đã được tùy chỉnh.
- Không cần camera/AR hoặc xoay xe 360° trong giai đoạn đầu.

### Nguyên tắc

**Nhanh, dễ hiểu, đủ để quyết định có muốn tư vấn tiếp hay không.**

---

## Save Configuration

Người dùng có thể lưu cấu hình sau khi hoàn thành hoặc trong quá trình tùy chỉnh.

Thông tin nên lưu ở mức tối thiểu:

- Vehicle ID / Variant ID.
- Các customization option đã chọn.
- Thời điểm lưu.
- Tên cấu hình tùy chọn do người dùng đặt.

### Behavior

- Có thể lưu mà không cần hoàn thành tất cả nhóm tùy chỉnh.
- Sau khi lưu, hiển thị trạng thái `Đã lưu`.
- Người dùng có thể tiếp tục chỉnh sửa cấu hình đã lưu.
- Nếu chưa có cơ chế tài khoản hoàn chỉnh, có thể xem đây là state tạm thời/local draft ở giai đoạn prototype.

---

## Consultation Request

Khi người dùng muốn được hỗ trợ thêm, cấu hình đã chọn được chuyển sang yêu cầu tư vấn.

### Thông tin tối thiểu

- Xe/variant.
- Cấu hình đã chọn.
- Tên người dùng.
- Số điện thoại hoặc phương thức liên hệ được hỗ trợ.
- Ghi chú tùy chọn.

### Flow

```text
[Đăng ký tư vấn]
      ↓
[Kiểm tra cấu hình]
      ↓
[Nhập thông tin liên hệ]
      ↓
[Gửi yêu cầu]
      ↓
[Yêu cầu đã được tiếp nhận]
```

Sau khi gửi, người dùng cần thấy thông báo rõ ràng rằng yêu cầu đã được tiếp nhận và có thể xem trạng thái nếu hệ thống hỗ trợ theo dõi lead.

---

## Out of Scope

Không triển khai trong giai đoạn đầu:

- Configurator 3D thời gian thực.
- Mô phỏng vật lý hoặc render 3D phức tạp.
- Hàng chục hoặc hàng trăm thông số kỹ thuật cho từng option.
- Tính giá động phức tạp theo nhiều điều kiện.
- Checkout và thanh toán phụ kiện.
- Quản lý kho phụ kiện.
- Tự động xác nhận lắp đặt/khả năng tương thích nếu không có dữ liệu nguồn.
- Quy trình đặt hàng hoàn chỉnh sau customization.

---

## Future Extension

Có thể mở rộng sau khi flow cơ bản ổn định:

- Preview 360° hoặc 3D.
- Tính giá cấu hình tự động.
- So sánh các cấu hình đã lưu.
- Chuyển cấu hình sang báo giá.
- Đặt phụ kiện trực tiếp.
- Liên kết với lịch hẹn tư vấn/bảo dưỡng.
- Đồng bộ customization với hồ sơ xe của người dùng.

Các mở rộng này chỉ nên được thực hiện khi có nhu cầu thực tế và dữ liệu hỗ trợ; không làm tăng độ phức tạp của MVP hiện tại.
