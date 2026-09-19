# Low-fidelity Wireframe - Xe X AI Agent

## Phạm vi

Bộ wireframe mô tả luồng P0 của web application trên desktop. Mỗi màn hình chỉ thể hiện bố cục, khu vực chức năng, placeholder và vùng thao tác; không sử dụng dữ liệu mẫu, nội dung hội thoại, tên khách hàng, tên xe, giá hoặc số liệu giả lập.

Bộ deliverable gồm 10 màn hình riêng và hai board tổng hợp. Hai board dùng để trình bày tổng quan; các file riêng dùng khi review và triển khai UI.

UI workflow chi tiết nằm tại `03_UI_WORKFLOW.md`.

## Customer flow

File: `01_customer_flow_web.png`

Các màn hình riêng nằm trong thư mục `customer/`.

1. Đăng nhập.
2. Duyệt và lọc danh mục xe.
3. Trao đổi với AI Agent để khai thác nhu cầu.
4. Kiểm tra và xác nhận hồ sơ nhu cầu.
5. Nhận tối đa ba đề xuất có lý do, đánh đổi và nguồn.
6. So sánh xe, xem TCO và yêu cầu tư vấn viên.

## Consultant flow

File: `02_consultant_flow_web.png`

Các màn hình riêng nằm trong thư mục `consultant/`.

1. Đăng nhập với vai trò tư vấn viên.
2. Xem danh sách hội thoại/lead cần xử lý.
3. Xem hồ sơ, lịch sử hội thoại, bản tóm tắt, shortlist và câu hỏi chưa giải quyết.
4. Duyệt, chỉnh sửa hoặc từ chối đề xuất; ghi chú, cập nhật trạng thái và liên hệ khách hàng.

## Trạng thái cần bổ sung khi làm prototype

Không cần tạo thành màn hình wireframe độc lập ở Gate 1, nhưng prototype cần thể hiện:

- AI đang phân tích hoặc gọi công cụ;
- thiếu dữ liệu và cần hỏi thêm;
- không có xe thỏa đồng thời các ràng buộc;
- nguồn dữ liệu chưa được xác minh;
- Agent không khả dụng;
- handoff thành công;
- danh sách trống, lỗi tải dữ liệu và lỗi phân quyền.

## Quan hệ với PRD

Các màn hình bao phủ những capability P0: catalog, page context, requirement extraction, adaptive questioning, requirement confirmation, recommendation có căn cứ, saved/shortlist, compare, TCO, human handoff và consultant review.
