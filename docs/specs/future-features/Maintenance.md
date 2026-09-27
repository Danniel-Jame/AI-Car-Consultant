# Maintenance – Bảo dưỡng và sửa chữa xe

## 1. Feature Overview

**Maintenance** là tính năng hỗ trợ người dùng sau khi đã sở hữu xe, tập trung vào việc báo tình trạng xe, đặt lịch bảo dưỡng/sửa chữa và nhận hỗ trợ khi gặp vấn đề.

Tính năng được thiết kế theo hướng **tối giản, dễ hiểu và ít bước**. Người dùng không cần tự chẩn đoán lỗi kỹ thuật phức tạp; hệ thống chỉ cần thu thập thông tin cơ bản và chuyển yêu cầu đến bộ phận hỗ trợ/dịch vụ phù hợp.

### Giá trị chính

- Giúp người dùng dễ dàng yêu cầu dịch vụ sau bán hàng.
- Giảm số bước khi đặt lịch hoặc cần hỗ trợ.
- Cho người dùng biết yêu cầu của mình đang ở trạng thái nào.
- Tạo nền tảng để mở rộng các dịch vụ hậu mãi trong tương lai.

---

## 2. User Goal

Người dùng có thể nhanh chóng:

1. Chọn chiếc xe đang sử dụng.
2. Mô tả tình trạng hoặc vấn đề gặp phải ở mức đơn giản.
3. Chọn hình thức hỗ trợ phù hợp.
4. Chọn thời gian và địa điểm khi cần.
5. Xác nhận yêu cầu.
6. Theo dõi trạng thái xử lý.

### Nguyên tắc UX

- Ưu tiên thao tác bằng lựa chọn có sẵn thay vì bắt người dùng nhập nhiều thông tin.
- Một màn hình chỉ nên có một mục tiêu chính.
- Nút hành động chính phải rõ ràng và dễ nhận biết.
- Không yêu cầu người dùng hiểu thuật ngữ kỹ thuật.
- Cho phép người dùng quay lại bước trước mà không mất dữ liệu đã nhập.

---

## 3. Target User

### Primary User

Chủ xe hoặc người đang trực tiếp sử dụng xe VinFast và cần hỗ trợ sau khi mua xe.

### Common Scenarios

- Xe đến kỳ bảo dưỡng.
- Người dùng phát hiện một vấn đề bất thường nhưng không biết nguyên nhân.
- Xe cần được kiểm tra hoặc sửa chữa.
- Người dùng muốn được tư vấn từ xa.
- Xe gặp sự cố và người dùng cần hỗ trợ tại địa điểm hiện tại.

---

## 4. Entry Point

Người dùng có thể truy cập Maintenance từ các vị trí chính:

### Entry Point A – Xe của tôi

`Xe của tôi` → Chọn xe → `Dịch vụ`

### Entry Point B – Trang chủ

`Trang chủ` → `Bảo dưỡng & Sửa chữa`

### Entry Point C – Sau khi phát hiện vấn đề

Một thông báo hoặc bài viết hướng dẫn có thể dẫn người dùng tới:

`Cần hỗ trợ?` → `Báo vấn đề`

### Entry Point D – Hỗ trợ khẩn cấp

Khi người dùng đang gặp sự cố:

`Hỗ trợ` → `Hỗ trợ xe`

> Entry point có thể khác nhau tùy UI hiện tại của MVP, nhưng tất cả nên đưa về cùng một Maintenance flow để tránh tạo nhiều luồng xử lý riêng biệt.

---

## 5. Main User Flow

### Flow tổng quát

`Maintenance`
→ `Chọn xe`
→ `Chọn vấn đề`
→ `Chọn hình thức hỗ trợ`
→ `Chọn thời gian / địa điểm`
→ `Xác nhận`
→ `Gửi yêu cầu`
→ `Theo dõi trạng thái`

### Bước 1 – Chọn xe

Hiển thị các xe người dùng đang sở hữu hoặc đã liên kết với tài khoản.

Thông tin tối thiểu:

- Tên mẫu xe.
- Phiên bản nếu có.
- Biển số hoặc tên xe nếu có.
- Trạng thái liên kết xe.

CTA:

`Chọn xe`

Nếu chỉ có một xe, hệ thống có thể tự chọn xe và cho phép người dùng thay đổi.

### Bước 2 – Chọn tình trạng / vấn đề

Hiển thị các nhóm vấn đề đơn giản, ví dụ:

- Bảo dưỡng định kỳ.
- Xe có cảnh báo.
- Pin / sạc.
- Lốp / bánh xe.
- Điều hòa.
- Đèn / kính / gương.
- Vận hành bất thường.
- Vấn đề khác.

Có thể cho phép người dùng thêm mô tả ngắn hoặc hình ảnh nếu cần.

CTA:

`Tiếp tục`

### Bước 3 – Chọn hình thức hỗ trợ

Ba lựa chọn chính:

#### 1. Đặt lịch bảo dưỡng / sửa chữa

Dành cho trường hợp người dùng muốn đưa xe đến cơ sở dịch vụ.

#### 2. Hỗ trợ từ xa

Dành cho trường hợp cần tư vấn hoặc hướng dẫn trước khi đưa xe đi kiểm tra.

#### 3. Hỗ trợ tận nhà

Dành cho trường hợp người dùng muốn nhận hỗ trợ tại địa điểm của mình, khi dịch vụ phù hợp.

CTA:

`Chọn dịch vụ`

### Bước 4 – Chọn thời gian / địa điểm

Thông tin hiển thị tùy loại dịch vụ.

**Đặt lịch bảo dưỡng / sửa chữa:**
- Cơ sở dịch vụ.
- Ngày.
- Khung giờ.

**Hỗ trợ từ xa:**
- Thời gian mong muốn.
- Kênh liên hệ nếu cần.

**Hỗ trợ tận nhà:**
- Địa chỉ.
- Ngày.
- Khung giờ.

CTA:

`Tiếp tục`

### Bước 5 – Xác nhận yêu cầu

Hiển thị một bản tóm tắt ngắn:

- Xe.
- Vấn đề.
- Loại hỗ trợ.
- Thời gian.
- Địa điểm nếu có.
- Ghi chú nếu có.

CTA chính:

`Xác nhận yêu cầu`

CTA phụ:

`Chỉnh sửa`

### Bước 6 – Gửi yêu cầu

Sau khi xác nhận, hệ thống tạo yêu cầu và hiển thị màn hình thành công.

Thông tin nên có:

- Mã yêu cầu.
- Loại dịch vụ.
- Thời gian dự kiến.
- Trạng thái hiện tại.

CTA:

`Theo dõi yêu cầu`

### Bước 7 – Theo dõi trạng thái

Người dùng có thể xem trạng thái yêu cầu mà không phải tạo lại request.

---

## 6. Feature Scope

### In Scope

| Hạng mục | Mô tả |
|---|---|
| Chọn xe | Chọn xe đang sở hữu / liên kết |
| Báo vấn đề | Chọn loại vấn đề đơn giản |
| Mô tả thêm | Nhập ghi chú ngắn, tùy chọn |
| Hình ảnh | Cho phép đính kèm khi cần |
| Đặt lịch | Chọn cơ sở, ngày, giờ |
| Hỗ trợ từ xa | Tạo yêu cầu tư vấn từ xa |
| Hỗ trợ tận nhà | Tạo yêu cầu hỗ trợ tại địa điểm |
| Xác nhận | Kiểm tra thông tin trước khi gửi |
| Theo dõi | Xem trạng thái yêu cầu |

### Out of Immediate Scope

Các khả năng kỹ thuật nâng cao được để dành cho giai đoạn sau và không cần đưa vào MVP của feature này.

---

## 7. Screens Needed

### Screen 01 – Maintenance Home

**Mục đích:** cho người dùng chọn nhanh loại nhu cầu.

Nội dung chính:

- Tiêu đề `Bảo dưỡng & Sửa chữa`.
- Danh sách xe.
- Ba lựa chọn dịch vụ chính.
- Link `Yêu cầu của tôi` để xem các request đã tạo.

CTA chính:

- `Đặt lịch bảo dưỡng / sửa chữa`
- `Hỗ trợ từ xa`
- `Hỗ trợ tận nhà`

### Screen 02 – Select Vehicle

**Mục đích:** xác định xe cần hỗ trợ.

Nội dung:

- Danh sách xe.
- Thông tin nhận diện ngắn gọn.

CTA:

`Tiếp tục`

### Screen 03 – Report Issue

**Mục đích:** thu thập tình trạng ở mức đơn giản.

Nội dung:

- Nhóm vấn đề.
- Mô tả ngắn.
- Thêm ảnh tùy chọn.

CTA:

`Tiếp tục`

### Screen 04 – Service Selection

**Mục đích:** chọn phương thức hỗ trợ.

Ba card lựa chọn:

- `Đặt lịch bảo dưỡng / sửa chữa`
- `Hỗ trợ từ xa`
- `Hỗ trợ tận nhà`

CTA:

`Tiếp tục`

### Screen 05 – Schedule / Location

**Mục đích:** nhập thời gian và địa điểm cần thiết cho dịch vụ đã chọn.

CTA:

`Tiếp tục`

### Screen 06 – Review Request

**Mục đích:** kiểm tra toàn bộ thông tin trước khi gửi.

CTA chính:

`Xác nhận yêu cầu`

CTA phụ:

`Chỉnh sửa`

### Screen 07 – Request Created

**Mục đích:** thông báo yêu cầu đã được tạo.

Nội dung:

- Mã yêu cầu.
- Thông tin dịch vụ.
- Trạng thái ban đầu.

CTA:

`Theo dõi yêu cầu`

### Screen 08 – Request Status

**Mục đích:** cho người dùng biết yêu cầu đang được xử lý tới đâu.

Nội dung:

- Mã yêu cầu.
- Loại dịch vụ.
- Xe.
- Thời gian.
- Trạng thái.
- Thông tin liên hệ khi cần.

---

## 8. Main Actions / CTA

| Button / Action | Khi sử dụng | Kết quả |
|---|---|---|
| `Bảo dưỡng & Sửa chữa` | Từ trang xe / trang chủ | Mở Maintenance Home |
| `Chọn xe` | Xác định xe cần hỗ trợ | Chọn xe |
| `Báo vấn đề` | Người dùng cần mô tả tình trạng | Mở Report Issue |
| `Đặt lịch bảo dưỡng / sửa chữa` | Cần đến cơ sở dịch vụ | Chọn lịch |
| `Hỗ trợ từ xa` | Cần tư vấn trước | Chọn thời gian / kênh hỗ trợ |
| `Hỗ trợ tận nhà` | Cần hỗ trợ tại địa điểm | Nhập địa điểm / lịch |
| `Tiếp tục` | Hoàn thành một bước | Sang bước tiếp theo |
| `Chỉnh sửa` | Muốn thay đổi thông tin | Quay lại bước tương ứng |
| `Xác nhận yêu cầu` | Đã kiểm tra thông tin | Tạo request |
| `Theo dõi yêu cầu` | Request đã được tạo | Mở Request Status |
| `Quay lại` | Không muốn tiếp tục bước hiện tại | Quay lại màn hình trước |

### CTA Priority

Mỗi màn hình nên có tối đa **một CTA chính**. Các hành động phụ dùng kiểu secondary button hoặc link để tránh làm người dùng phân tâm.

---

## 9. Request Status

Request nên có một trạng thái đơn giản, dễ hiểu.

### Trạng thái đề xuất

1. **Đã gửi** – Yêu cầu đã được tạo thành công.
2. **Đang xác nhận** – Bộ phận dịch vụ đang kiểm tra thông tin.
3. **Đã xác nhận** – Lịch / phương án hỗ trợ đã được xác nhận.
4. **Đang xử lý** – Yêu cầu đang được thực hiện.
5. **Hoàn tất** – Dịch vụ đã hoàn thành.
6. **Cần cập nhật** – Cần người dùng bổ sung hoặc thay đổi thông tin.
7. **Đã hủy** – Yêu cầu đã được hủy.

### Hiển thị trạng thái

Ưu tiên:

- Tên trạng thái rõ ràng.
- Một câu mô tả ngắn.
- Thời gian cập nhật gần nhất.
- Hành động tiếp theo nếu có.

Không cần hiển thị quy trình nội bộ quá chi tiết.

---

## 10. Simple Error / Empty States

### Chưa có xe

Thông báo:

`Bạn chưa có xe được liên kết.`

CTA:

`Thêm xe`

### Không có lịch phù hợp

Thông báo:

`Chưa có khung giờ phù hợp trong thời gian bạn chọn.`

CTA:

`Chọn thời gian khác`

### Không thể gửi yêu cầu

Thông báo:

`Chưa thể gửi yêu cầu. Vui lòng kiểm tra thông tin và thử lại.`

CTA:

`Thử lại`

### Không có yêu cầu

Thông báo:

`Bạn chưa có yêu cầu dịch vụ nào.`

CTA:

`Tạo yêu cầu`

### Mạng / hệ thống lỗi

Thông báo:

`Có lỗi kết nối. Thông tin bạn đã nhập vẫn được giữ lại.`

CTA:

`Thử lại`

### Thiếu thông tin

Không nên hiển thị lỗi chung chung. Nên đánh dấu trực tiếp trường còn thiếu và hướng dẫn người dùng bổ sung.

---

## 11. Out of Scope

Các hạng mục sau **không triển khai trong giai đoạn đầu**:

- Chẩn đoán lỗi kỹ thuật phức tạp bằng AI.
- Dự đoán chính xác nguyên nhân hỏng hóc chỉ từ mô tả của người dùng.
- Theo dõi phụ tùng chi tiết theo từng bước sửa chữa.
- Quản lý gara, kỹ thuật viên hoặc kho phụ tùng.
- Báo giá sửa chữa đầy đủ và thanh toán trực tiếp trong flow.
- Hệ thống điều phối cứu hộ phức tạp.
- Theo dõi vị trí kỹ thuật viên theo thời gian thực.
- Lịch sử bảo dưỡng chi tiết ở cấp độ hồ sơ kỹ thuật.
- Tự động xử lý khiếu nại hoặc bảo hành phức tạp.

Những khả năng này có thể được bổ sung sau khi luồng cơ bản đã ổn định.

---

## 12. Future Extension

Khi feature được mở rộng, có thể bổ sung theo từng giai đoạn:

### Phase 2 – Service History

- Lịch sử bảo dưỡng.
- Lịch sử sửa chữa.
- Nhắc lịch bảo dưỡng.

### Phase 3 – Smart Assistance

- Hỏi đáp về triệu chứng xe.
- Hướng dẫn xử lý tình huống cơ bản.
- Gợi ý dịch vụ phù hợp dựa trên thông tin người dùng cung cấp.

### Phase 4 – Service Integration

- Theo dõi tiến độ sửa chữa.
- Báo giá và phê duyệt dịch vụ.
- Quản lý phụ tùng.
- Thanh toán.
- Kết nối hệ thống trung tâm dịch vụ.

### Phase 5 – Emergency Support

- Hỗ trợ sự cố khẩn cấp.
- Chia sẻ vị trí.
- Điều phối hỗ trợ tại hiện trường.

---

## Design Principle Summary

Maintenance phải được xây dựng như một **flow dịch vụ đơn giản**, không phải một hệ thống quản lý sửa chữa hoàn chỉnh.

Nguyên tắc cốt lõi:

> **Chọn xe → Nói vấn đề → Chọn cách hỗ trợ → Chọn thời gian / địa điểm → Xác nhận → Theo dõi.**

Mọi màn hình và hành động mới cần ưu tiên sự rõ ràng, ít thao tác và tránh yêu cầu người dùng hiểu kiến thức kỹ thuật.
