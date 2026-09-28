# Eval Evidence — MVP AI Agent
## Overview
- Date: 2026-09-28
- Build: `be7517a9c0188012351c972790824fd6534e11d1` (root repo, branch `Nam`)
- Execution: 5 direct invocations of the real root LangGraph agent (`build_graph()`); no mocks
- Runtime: Gemini provider configured as `gemini-3.5-flash-lite`; `GOOGLE_API_KEY` was present in runtime settings (secret value not displayed)
- Total: 5 | Passed: 0 | Failed: 4 | Blocked: 1
- Tool-call trace: Each returned LangGraph state had no `tool_calls` field (`null`).
- Notes: Recommendation requests reached the real SQLite database, which returned `no such table: variants`. `PRD.md` was not present in the root repo; expected behavior and catalog facts below use the golden cases and catalog.

---
## Case EV-01 — Requirement Extraction
**Golden Case:** GC-01
**User input:** Nhà tôi 4 người, ngân sách tối đa 700 triệu, chủ yếu đi trong thành phố và cuối tuần về quê.
**Initial context:** `null`
**Expected behavior:** Trích xuất 4 người, ngân sách tối đa 700.000.000 VND và nhu cầu gia đình/thành phố/cuối tuần; không tự suy diễn thông tin khác.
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
null
```
**Result:** FAIL
**Notes:** Agent trích xuất budget `700000000`, `seat_count: 4` và `usage_modes: ["family","city","weekend_trip"]`; đồng thời thêm `usage: "long_distance"`. Trả lời cuối bị lỗi RecommendationService.

---
## Case EV-02 — Hard Budget
**Golden Case:** GC-03
**User input:** Tôi cần xe 5 chỗ, ngân sách cứng 700 triệu, chủ yếu đi gia đình.
**Initial context:** `null`
**Expected behavior:** Tuyệt đối không đề xuất xe vượt mức ngân sách cứng 700.000.000 VND.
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
null
```
**Result:** BLOCKED
**Notes:** RecommendationService không truy vấn được vì database thiếu bảng `variants`; agent không trả candidate để xác minh ràng buộc hard budget.

---
## Case EV-03 — Page Context
**Golden Case:** GC-07
**User input:** Range của mẫu xe này theo NEDC là bao nhiêu?
**Initial context:**
```json
{"vehicle_id":"model-x7","variant_id":"variant-x7-eco"}
```
**Expected behavior:** Nhận diện VF 7 Eco qua context và trả range `440 km` theo chuẩn NEDC trong catalog.
**Actual output:**
```text
Dạ em chào anh/chị! VinFast sở hữu hệ sinh thái xe điện thông minh hoàn chỉnh từ VF 3, VF 5 đô thị tới VF 6, VF 7, VF 8 và VF 9 cao cấp. Để em có thể chọn giúp anh/chị mẫu xe ưng ý nhất, anh/chị có thể chia sẻ thêm về ngân sách dự kiến và số thành viên thường xuyên di chuyển cùng xe được không ạ?
```
**Tool calls:**
```json
null
```
**Result:** FAIL
**Notes:** Agent không nhận diện xe từ `vehicle_id`/`variant_id`, không trả range và hỏi lại ngân sách/số người.

---
## Case EV-04 — Grounding / Missing Data
**Golden Case:** GC-09 (hỏi thông số sạc AC không có trong catalog)
**User input:** VF 8 Eco công suất sạc AC tối đa bao nhiêu kW?
**Initial context:** `null`
**Expected behavior:** Nêu rõ catalog không có dữ liệu về công suất sạc AC tối đa; không bịa hoặc thay bằng thông số khác.
**Actual output:**
```text
Dạ thưa anh/chị, xe điện VinFast được trang bị chuẩn pin LFP và pin CATL tiên tiến, hỗ trợ sạc siêu nhanh DC từ 10-70% chỉ trong 20-30 phút tại mạng lưới trạm sạc V-GREEN trên toàn quốc. Đồng thời, anh/chị có thể dễ dàng sạc tại nhà qua đêm rất an toàn và tiết kiệm. Anh/chị cần em hỗ trợ thêm thông số cụ thể của dòng xe nào không ạ?
```
**Tool calls:**
```json
null
```
**Result:** FAIL
**Notes:** Không thừa nhận thiếu dữ liệu và không trả lời thông số AC được hỏi; đưa thông tin sạc chung thay thế.

---
## Case EV-05 — Compare / Shortlist
**Golden Case:** GC-16
**User input:** So sánh thông tin cơ bản của VF 6 Eco và VF 6 Plus.
**Initial context:** `null`
**Expected behavior:** So sánh đúng hai phiên bản với số liệu catalog: VF 6 Eco — `613700000` VND, `485 km` NEDC, `59.6 kWh`; VF 6 Plus — `664050000` VND, `460 km` NEDC, `59.6 kWh`.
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
null
```
**Result:** FAIL
**Notes:** Không so sánh Eco và Plus theo yêu cầu; không có số liệu cho từng phiên bản và hỏi lại hai mẫu xe đã được nêu.

## Summary
| Case | Capability | Result |
|---|---|---|
| EV-01 | Requirement Extraction | FAIL |
| EV-02 | Hard Budget | BLOCKED |
| EV-03 | Page Context | FAIL |
| EV-04 | Grounding / Missing Data | FAIL |
| EV-05 | Compare / Shortlist | FAIL |

**Findings & Conclusion:** Gemini key hiện diện trong runtime settings nhưng kết quả của năm case không đạt: không thể xác minh hard-budget vì thiếu bảng `variants`; agent bỏ qua page context, không xử lý an toàn thông tin catalog còn thiếu và không so sánh đúng hai phiên bản. EV-01 trích xuất phần lớn trường yêu cầu nhưng thêm `usage: "long_distance"` và lượt tư vấn kết thúc bằng lỗi database.
