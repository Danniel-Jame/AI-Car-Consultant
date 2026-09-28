# Phase 4 — AI Agent core

## Luồng chạy

Customer đăng ký bằng `POST /api/v1/auth/register/customer` với JSON `{"username":"...","password":"..."}`, sau đó đăng nhập qua `POST /api/v1/auth/token` (form `username`, `password`). Mọi endpoint chat, profile, session, lead và lái thử đều cần Bearer token của customer. `GET /api/v1/auth/me` trả về role hiện tại; token của tài khoản bị vô hiệu hóa không còn truy cập được.

Consultant đầu tiên được tạo sau migration bằng `python -m scripts.create_consultant USERNAME` (nhập password qua prompt). Consultant đã đăng nhập có thể tạo consultant khác qua `POST /api/v1/auth/register/consultant`. Lead được gán cho consultant đang hoạt động đầu tiên; lead chưa được gán sẽ được chuyển cho consultant vừa tạo. Consultant chỉ xem/cập nhật lead đã gán qua `/api/v1/consultant/leads`, và chỉ xem profile tương ứng qua `/api/v1/consultant/leads/{lead_id}/customer`.

`POST /api/v1/chat` tạo session khi không truyền `session_id`, đọc profile của customer từ DB, trích xuất thông tin trong câu mới, rồi lưu profile sau lượt chat. Trả về `session_id`, `customer_profile`, `current_state`, câu trả lời và gợi ý. `GET/PATCH /api/v1/profile` đọc/cập nhật profile xuyên session. Session lưu `user_id`, profile snapshot, trạng thái agent và danh sách variant. Customer khác không thể đọc, sửa hay dùng session đó để tạo lead.

Các trường profile tối thiểu dùng trong API là `budget_max_vnd` (budget), `family_size`, `usage`, `daily_distance_km`, `charging_availability` (charging access), `priorities`, `required_features`; `seat_count` lưu thêm yêu cầu số chỗ. Agent thu thập qua hội thoại các cách nói phổ biến cho ngân sách, số người, mục đích, quãng đường, sạc tại nhà/nơi làm việc, ưu tiên và tính năng. Các giá trị không nhận diện được có thể cập nhật rõ ràng bằng `PATCH /api/v1/profile`.

LangGraph đi qua `START → NEED_DISCOVERY → RETRIEVAL → RECOMMENDATION → EXPLANATION → NEXT_ACTION` khi đủ ngân sách và số chỗ. Nếu khách sửa dữ liệu cũ bằng câu correction, graph vào `NEED_CONFIRMATION`; thay đổi chỉ ghi vào profile khi khách trả lời xác nhận. Các yêu cầu riêng đi vào `COMPARE`, `TCO`, `LEAD` hoặc `TEST_DRIVE`. Agent không tự tạo lead từ tin nhắn: customer chủ động gửi `POST /api/v1/leads` hoặc `POST /api/v1/test-drive-requests` kèm thông tin liên hệ và session của mình.

Các tool trong `src/agents/tools` gồm `get_vehicle`, `get_variant`, `get_fact`, `get_features`, `get_vehicle_part`, `recommend_vehicle`, `compare_vehicles`, `search_knowledge`, `calculate_tco`, `create_lead`, `create_test_drive_request`. Factual QA đọc fact và nguồn trong DB; câu gợi ý xe được dựng từ kết quả recommendation của catalog, không điền thông số bằng LLM memory. `search_knowledge` hiện là tìm kiếm từ khóa trên `document_chunks`, có trả nguồn; chưa có vector ranking. TCO dùng giá xe trong catalog và mức tiêu thụ có fact nguồn hoặc giả định do caller cung cấp. Nếu thiếu bảo hiểm, bảo dưỡng và giá bán lại, tool chỉ trả chi phí sạc và chỉ rõ phần còn thiếu. Khi đủ các giả định, tool tính tổng chi phí sở hữu theo số năm.

## Docker và kiểm tra

```sh
docker compose build backend
docker compose up -d backend
python -m scripts.smoke_phase4
```

Compose chạy PostgreSQL, migration và seed trước backend. `GET /health` phải trả `database: ok`. Với database trống, chạy `docker compose run --rm migrate` và `docker compose run --rm seed` trước khi bật backend. Production cần `JWT_SECRET_KEY` riêng dài ít nhất 32 ký tự; app từ chối chạy production với khóa development mặc định.

Kiểm tra local: `python -m pytest -q`. Smoke script tạo một customer và session thử trong DB được cấu hình cho backend đang chạy.
