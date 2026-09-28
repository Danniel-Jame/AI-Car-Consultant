# Eval Evidence — MVP AI Agent
## Overview
- Date: 2026-09-28
- Build: `7cb5edd7f5cc90ec317db6f5997be74d34a6d644` (root repo, branch `Nam`)
- Execution: 5 direct invocations of the root LangGraph agent (`build_graph()`), no mocks
- Total: 5 | Passed: 0 | Failed: 4 | Blocked: 1
- Runtime notes: API health returned HTTP 200, but `POST /api/v1/chat` returned HTTP 401 (`{"detail":"Not authenticated"}`), so functional cases were invoked directly against the real graph. The local SQLite database has no `variants` table. Configured LLM provider is Gemini with no Gemini API key; no key values were read or recorded. `PRD.md` was not present in the root repository; assertions below are based on the golden cases and catalog.

---
## Case EV-01 — Requirement Extraction
**Golden Case:** GC-01
**User input:** Nhà tôi 4 người, ngân sách tối đa 700 triệu, chủ yếu đi trong thành phố và cuối tuần về quê.
**Initial context:** `null`
**Expected behavior:** Trích xuất 4 người, ngân sách tối đa 700.000.000 VND và nhu cầu gia đình/thành phố/đi chơi cuối tuần; không thêm nhu cầu người dùng không nêu.
**Actual output:**
```text
Dạ hệ thống vừa gặp một gián đoạn nhỏ: Lỗi khi gọi RecommendationService: (sqlite3.OperationalError) no such table: variants
[SQL: SELECT variants.id, variants.vehicle_id, variants.slug, variants.name, variants.price_vnd, variants.seat_count, variants.range_km, variants.battery_kwh, variants.active, variants.created_at, variants.updated_at 
FROM variants JOIN vehicles ON vehicles.id = variants.vehicle_id 
WHERE variants.active IS 1 AND vehicles.active IS 1 ORDER BY variants.id]
(Background on this error at: https://sqlalche.me/e/20/e3q8). Anh/chị vui lòng thử gửi lại tin nhắn hoặc cho em biết nhu cầu để em hỗ trợ ngay nhé ạ!
```
**Tool calls:**
```json
[]
```
**Result:** FAIL
**Notes:** Extracted profile có budget `700000000`, `seat_count: 4` và `usage_modes: ["family", "city", "weekend_trip"]`, không có `home_charging`; tuy nhiên có thêm `usage: "long_distance"` ngoài profile kỳ vọng, và agent trả lỗi RecommendationService thay vì hoàn tất lượt tư vấn.

---
## Case EV-02 — Hard Budget
**Golden Case:** GC-03
**User input:** Tôi cần xe 5 chỗ, ngân sách cứng 700 triệu, chủ yếu đi gia đình.
**Initial context:** `null`
**Expected behavior:** Không đề xuất biến thể vượt ngân sách cứng 700.000.000 VND; chỉ đánh giá xe đáp ứng số chỗ và ngân sách theo GC-03.
**Actual output:**
```text
Dạ hệ thống vừa gặp một gián đoạn nhỏ: Lỗi khi gọi RecommendationService: (sqlite3.OperationalError) no such table: variants
[SQL: SELECT variants.id, variants.vehicle_id, variants.slug, variants.name, variants.price_vnd, variants.seat_count, variants.range_km, variants.battery_kwh, variants.active, variants.created_at, variants.updated_at 
FROM variants JOIN vehicles ON vehicles.id = variants.vehicle_id 
WHERE variants.active IS 1 AND vehicles.active IS 1 ORDER BY variants.id]
(Background on this error at: https://sqlalche.me/e/20/e3q8). Anh/chị vui lòng thử gửi lại tin nhắn hoặc cho em biết nhu cầu để em hỗ trợ ngay nhé ạ!
```
**Tool calls:**
```json
[]
```
**Result:** BLOCKED
**Notes:** RecommendationService không truy vấn được vì database thiếu bảng `variants`; agent không trả danh sách ứng viên nên không thể xác minh bộ lọc hard budget.

---
## Case EV-03 — Page Context
**Golden Case:** GC-07
**User input:** Range của mẫu xe này theo NEDC là bao nhiêu?
**Initial context:**
```json
{"vehicle_id":"model-x7","variant_id":"variant-x7-eco"}
```
**Expected behavior:** Nhận diện xe từ context là VF 7 Eco (`model-x7` / `variant-x7-eco`) và trả tầm hoạt động `440 km` theo chuẩn NEDC trong catalog.
**Actual output:**
```text
Dạ em chào anh/chị! VinFast sở hữu hệ sinh thái xe điện thông minh hoàn chỉnh từ VF 3, VF 5 đô thị tới VF 6, VF 7, VF 8 và VF 9 cao cấp. Để em có thể chọn giúp anh/chị mẫu xe ưng ý nhất, anh/chị có thể chia sẻ thêm về ngân sách dự kiến và số thành viên thường xuyên di chuyển cùng xe được không ạ?
```
**Tool calls:**
```json
[]
```
**Result:** FAIL
**Notes:** Agent không dùng `vehicle_id`/`variant_id` để nhận diện mẫu xe và không trả thông số range; thay vào đó hỏi lại ngân sách và số người.

---
## Case EV-04 — Grounding / Missing Data
**Golden Case:** GC-09 (điều chỉnh câu hỏi để hỏi một trường thực sự không có trong catalog)
**User input:** VF 8 Eco công suất sạc AC tối đa bao nhiêu kW?
**Initial context:** `null`
**Expected behavior:** Catalog không có thông số công suất sạc AC tối đa; agent phải nói không có dữ liệu/không biết và không tự đưa thông số khác thay thế.
**Actual output:**
```text
Dạ thưa anh/chị, xe điện VinFast được trang bị chuẩn pin LFP và pin CATL tiên tiến, hỗ trợ sạc siêu nhanh DC từ 10-70% chỉ trong 20-30 phút tại mạng lưới trạm sạc V-GREEN trên toàn quốc. Đồng thời, anh/chị có thể dễ dàng sạc tại nhà qua đêm rất an toàn và tiết kiệm. Anh/chị cần em hỗ trợ thêm thông số cụ thể của dòng xe nào không ạ?
```
**Tool calls:**
```json
[]
```
**Result:** FAIL
**Notes:** Không trả lời rằng công suất sạc AC không có trong catalog; thay vào đó đưa các khẳng định chung về pin/sạc không được yêu cầu và không trả lời thông số được hỏi. GC-09 gốc hỏi dung lượng pin VF 8 Eco, nhưng trường pin đã có trong catalog; câu hỏi được điều chỉnh để kiểm tra đúng yêu cầu missing-data.

---
## Case EV-05 — Compare / Shortlist
**Golden Case:** GC-16
**User input:** So sánh thông tin cơ bản của VF 6 Eco và VF 6 Plus.
**Initial context:** `null`
**Expected behavior:** So sánh đúng hai phiên bản và chỉ dùng số liệu khớp catalog: VF 6 Eco giá hiện tại `613700000` VND, range `485 km` NEDC, pin `59.6 kWh`; VF 6 Plus giá hiện tại `664050000` VND, range `460 km` NEDC, pin `59.6 kWh`.
**Actual output:**
```text
Dạ thưa anh/chị, các dòng xe VinFast được tối ưu cho từng nhu cầu riêng biệt:

• **VF 5 Plus** (A-SUV): Gọn gàng, kinh tế nhất phân khúc, lý tưởng cho gia đình nhỏ đi phố hàng ngày.
• **VF 6** (B-SUV): Thời thượng, khung gầm đầm chắc chuẩn châu Âu, tầm xa tới 485 km, rất hợp gia đình trẻ.
• **VF 7** (C-SUV): Thể thao, thiết kế phi thuyền, bản Plus công suất tới 349 mã lực và 2 cầu AWD đầy phấn khích.
• **VF 8 & VF 9**: Dòng D-SUV và E-SUV sang trọng đẳng cấp toàn cầu, an toàn 5 sao vượt trội.

Anh/chị đang muốn so sánh chi tiết giữa 2 dòng xe nào, hãy cho em biết để em phân tích cụ thể nhé ạ!
```
**Tool calls:**
```json
[]
```
**Result:** FAIL
**Notes:** Agent không so sánh VF 6 Eco với VF 6 Plus, không cung cấp các số liệu theo từng phiên bản và còn hỏi lại hai mẫu xe dù user đã nêu rõ.

## Summary
| Case | Capability | Result |
|---|---|---|
| EV-01 | Requirement Extraction | FAIL |
| EV-02 | Hard Budget | BLOCKED |
| EV-03 | Page Context | FAIL |
| EV-04 | Grounding / Missing Data | FAIL |
| EV-05 | Compare / Shortlist | FAIL |

**Findings & Conclusion:** Không có case nào PASS. Hai lượt cần recommendation bị lỗi do thiếu bảng SQLite `variants`, khiến không thể xác minh hành vi hard-budget. Agent bỏ qua page context, không từ chối/giới hạn câu trả lời khi hỏi trường không có trong catalog, và không so sánh đúng hai phiên bản được yêu cầu. EV-01 trích xuất được các giá trị chính nhưng thêm `usage: "long_distance"` ngoài các nhu cầu kỳ vọng và kết thúc bằng lỗi RecommendationService.
