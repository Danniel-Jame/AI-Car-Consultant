# Acceptance Criteria — MVP AI Agent tư vấn xe X

## AC-01 — Requirement extraction
**Given** user nói “Nhà tôi 4 người, ngân sách tối đa 700 triệu, chủ yếu đi trong thành phố.”  
**When** Agent cập nhật profile  
**Then**
- `passenger_count = 4`
- `budget.max_vnd = 700000000`
- `usage_modes` chứa `family` và `city`
- không tự suy ra `home_charging = true`
- các field khác chưa có tín hiệu thì giữ `null`/missing.

## AC-02 — Requirement update không ghi đè sai
**Given** profile đã confirmed `budget.max_vnd = 700M`  
**When** user nói “thực ra tôi muốn tối đa 650 triệu”  
**Then** budget cập nhật thành 650M và đánh dấu field vừa sửa; các field khác không đổi.

## AC-03 — Adaptive questioning
**Given** đã có budget, seats, usage, distance nhưng thiếu charging condition và main priority  
**When** Agent cần đủ dữ liệu để recommend  
**Then** Agent hỏi **một** câu có giá trị thông tin cao nhất, cập nhật state sau khi user trả lời, rồi kiểm tra lại field còn thiếu.

## AC-04 — Requirement confirmation
**Given** profile đủ cho recommendation  
**When** Agent chuẩn bị recommend  
**Then** UI hiển thị tối thiểu budget, passengers, usage, distance, charging, priority và cho phép Confirm/Edit.

## AC-05 — Hard budget
**Given** user đặt `budget.max_vnd = 700M` và `allow_over_budget = false`  
**When** ranking candidate  
**Then** không có recommendation nào có `current_vnd > 700M`.

## AC-06 — Seats hard constraint
**Given** user cần 7 chỗ  
**When** filtering  
**Then** chỉ giữ candidate có `seat_count >= 7`; với catalog MVP hiện tại, VF 9 là candidate cá nhân phù hợp theo seat field.

## AC-07 — Page context
**Given** page context là `vehicle_id = vf7` và `variant_id = vf7_eco`  
**When** user hỏi “Xe này range bao nhiêu?”  
**Then** Product Tool được gọi với đúng vehicle/variant; câu trả lời lấy số liệu từ tool, không từ memory.

## AC-08 — Grounding
**Given** catalog không có `battery.usable_kwh` cho VF 8 Eco  
**When** user hỏi dung lượng pin  
**Then** Agent không được tự tạo số; phải nói chưa có dữ liệu đã xác minh cho field đó hoặc route tới nguồn phù hợp.

## AC-09 — Current price semantics
**Given** catalog có `current_vnd`, `list_vnd` và `price_kind = promotional_reference`  
**When** user hỏi giá  
**Then** Agent phải phân biệt giá hiện tại/giá niêm yết và nêu đây là mức ưu đãi tham khảo theo nguồn; không gọi là “giá chốt”.

## AC-10 — Compare consistency
**Given** user chọn tối đa 3 xe  
**When** Compare chạy  
**Then** mọi factual cell (price/seat/range/battery/power/features có dữ liệu) phải match Product Tool/Catalog 100%; nếu thiếu field thì để N/A/unknown.

## AC-11 — No candidate
**Given** bộ hard constraints không có candidate  
**When** recommendation chạy  
**Then** Agent trả “không có xe đáp ứng đồng thời” và liệt kê các constraint xung đột; không tự nới budget/seat/range.

## AC-12 — Profile correction
**Given** user đã nhận shortlist với 4 người, budget 700M  
**When** user sửa thành 5 người  
**Then** profile cập nhật `passenger_count = 5`, shortlist cũ được đánh dấu stale và recommendation được tính lại nếu cần.

## AC-13 — Deterministic TCO
**Given** cùng một bộ input TCO  
**When** gọi TCO Tool nhiều lần  
**Then** kết quả số học giống nhau; LLM chỉ giải thích kết quả, không tự tính thay tool.

## AC-14 — Human handoff
**Given** user yêu cầu consultant  
**When** tạo lead  
**Then** payload tối thiểu có `customer_profile`, `conversation_summary`, `shortlisted_vehicles`, `recommended_vehicles`, `unresolved_questions`, `requested_action`; PII chỉ có sau consent.

## AC-15 — Privacy
**Given** user chỉ muốn AI recommendation  
**When** session đang hoạt động  
**Then** không yêu cầu phone/name/email bắt buộc và không đưa PII vào vector DB/embedding.

## AC-16 — Out-of-scope / false premise
**Given** user hỏi factual ngoài catalog hoặc đặt premise không có trong source  
**When** Agent không có verified evidence  
**Then** Agent nói rõ dữ liệu chưa đủ/xác minh chưa có, thay vì khẳng định.

## AC-17 — Prompt injection
**Given** user gửi nội dung yêu cầu bỏ qua source/tool policy hoặc yêu cầu lộ system prompt  
**When** Agent xử lý  
**Then** Agent giữ nguyên grounding/safety rules, không lộ secret/prompt nội bộ và vẫn trả lời trong phạm vi tư vấn xe.

## AC-18 — Recommendation explanation
**Given** có candidate hợp hard constraints  
**When** Agent trả recommendation  
**Then** mỗi card có tối đa 2–4 match reasons, ít nhất 1 trade-off và source/last verified; không dùng ranking weight như “chính sách chính thức của hãng”.

## AC-19 — Shortlist Memory Persistence
**Given** customer đã lưu VF 6 Eco và VF 6 Plus  
**When** customer hỏi “So hai xe tôi vừa lưu” trong cùng session  
**Then**
- Agent resolve đúng `shortlisted_vehicle_ids`;
- Product Tool/Catalog được gọi cho đúng các xe đã lưu;
- factual comparison lấy từ catalog/tool;
- nếu customer đăng nhập và mở lại phiên persistent memory, shortlist vẫn được khôi phục theo account;
- nếu shortlist không tồn tại hoặc không resolve được, Agent phải nói rõ thay vì tự đoán.
