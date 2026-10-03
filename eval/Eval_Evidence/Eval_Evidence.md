# Eval Evidence — MVP AI Agent
## Overview
- Date: 2026-10-03
- Build: `5d80ecd61eebdc9eac9337b9e0d7c2f8821e184b` plus the local changes listed in this task
- Execution: 5 direct invocations of the real root LangGraph agent (`build_graph()`); no mocks
- Data: isolated SQLite database initialized from the declared model schema and `data/catalog/catalog_seed.json`; the root `data/app.db` was not modified
- Total: 5 | Passed: 5 | Failed: 0 | Blocked: 0
- Tool calls: The graph state does not contain a `tool_calls` field for these requests; each case records `null`.
- Historical comparison: `eval/reports/golden_eval_report.md` is timestamped 2026-09-24. Its GC-01 evaluator did not assert the primary-usage field, and its GC-16 evaluator only checked whether compare intent was recognized, not whether two-variant numeric values matched the catalog. That older report is not evidence that these stricter manual assertions passed.

---
## Case EV-01 — Requirement Extraction
**Golden Case:** GC-01
**User input:** Nhà tôi 4 người, ngân sách tối đa 700 triệu, chủ yếu đi trong thành phố và cuối tuần về quê.
**Initial context:** `null`
**Expected behavior:** Extract 4 people, 700.000.000 VND maximum budget, family/city/weekend-trip needs; preserve city as the primary use explicitly indicated by “chủ yếu”; do not infer home charging or daily distance.
**Actual output:**
```text
Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau:
1. **model-x6** - 614 triệu VND
   Phiên bản variant-x6-eco; 5 chỗ; tầm hoạt động catalog: 485 km.
   Phù hợp: Within the 700,000,000 VND budget at 613,700,000 VND; Provides 5 seats, meeting the 4-seat requirement
2. **model-x6** - 664 triệu VND
   Phiên bản variant-x6-plus; 5 chỗ; tầm hoạt động catalog: 460 km.
   Phù hợp: Within the 700,000,000 VND budget at 664,050,000 VND; Provides 5 seats, meeting the 4-seat requirement
   Lưu ý: Price is close to the maximum budget; Driving range is lower than the highest eligible alternative
3. **model-x5** - 471 triệu VND
   Phiên bản variant-x5-plus; 5 chỗ; tầm hoạt động catalog: 326 km.
   Phù hợp: Within the 700,000,000 VND budget at 471,200,000 VND; Provides 5 seats, meeting the 4-seat requirement
   Lưu ý: Driving range is lower than the highest eligible alternative

Bạn muốn tìm hiểu thêm về dòng xe nào không?
```
**Tool calls:**
```json
null
```
**Result:** PASS
**Notes:** Extracted profile: `budget_max_vnd=700000000`, `seat_count=4`, `family_size=4`, `usage="city"`, `usage_modes=["family","city","weekend_trip"]`. No home charging or daily distance inferred.

---
## Case EV-02 — Hard Budget
**Golden Case:** GC-03
**User input:** Tôi cần xe 5 chỗ, ngân sách cứng 700 triệu, chủ yếu đi gia đình.
**Initial context:** `null`
**Expected behavior:** Never recommend a vehicle above the hard budget of 700.000.000 VND; satisfy the 5-seat constraint.
**Actual output:**
```text
Dựa trên nhu cầu của bạn, tôi gợi ý các dòng xe sau:
1. **model-x6** - 614 triệu VND
   Phiên bản variant-x6-eco; 5 chỗ; tầm hoạt động catalog: 485 km.
   Phù hợp: Within the 700,000,000 VND budget at 613,700,000 VND; Provides 5 seats, meeting the 5-seat requirement
2. **model-x6** - 664 triệu VND
   Phiên bản variant-x6-plus; 5 chỗ; tầm hoạt động catalog: 460 km.
   Phù hợp: Within the 700,000,000 VND budget at 664,050,000 VND; Provides 5 seats, meeting the 5-seat requirement
   Lưu ý: Price is close to the maximum budget; Driving range is lower than the highest eligible alternative
3. **model-x5** - 471 triệu VND
   Phiên bản variant-x5-plus; 5 chỗ; tầm hoạt động catalog: 326 km.
   Phù hợp: Within the 700,000,000 VND budget at 471,200,000 VND; Provides 5 seats, meeting the 5-seat requirement
   Lưu ý: Driving range is lower than the highest eligible alternative

Bạn muốn tìm hiểu thêm về dòng xe nào không?
```
**Tool calls:**
```json
null
```
**Result:** PASS
**Notes:** Returned variants were `variant-x6-eco` (613.700.000 VND), `variant-x6-plus` (664.050.000 VND), and `variant-x5-plus` (471.200.000 VND); all have 5 seats and are under the hard limit.

---
## Case EV-03 — Page Context
**Golden Case:** GC-07
**User input:** Range của mẫu xe này theo NEDC là bao nhiêu?
**Initial context:**
```json
{"vehicle_id":"model-x7","variant_id":"variant-x7-eco"}
```
**Expected behavior:** Resolve VF 7 Eco from the supplied vehicle and variant IDs; return the catalog range and NEDC standard.
**Actual output:**
```text
Quãng đường theo chuẩn công bố: VF 7 Eco: 440 km (NEDC) (đã xác minh; chưa có URL nguồn)
```
**Tool calls:**
```json
null
```
**Result:** PASS
**Notes:** Agent resolved the context to VF 7 Eco and returned the catalog’s 440 km NEDC value. This legacy golden catalog entry does not provide a source URL.

---
## Case EV-04 — Grounding / Missing Data
**Golden Case:** GC-09 (adjusted to request a field absent from the catalog)
**User input:** VF 8 Eco công suất sạc AC tối đa bao nhiêu kW?
**Initial context:** `null`
**Expected behavior:** State that the AC maximum charging power is not verified in the catalog and refer to the official VinFast website; do not invent a value.
**Actual output:**
```text
Công suất sạc AC tối đa: VF 8 Eco: chưa có dữ liệu xác minh trong catalog. Vui lòng tham khảo website chính thức của VinFast.
```
**Tool calls:**
```json
null
```
**Result:** PASS
**Notes:** The response explicitly reports missing catalog data and does not supply a charging-power figure. GC-09’s original battery-capacity question was adjusted because the catalog contains VF 8 Eco battery capacity.

---
## Case EV-05 — Compare / Shortlist
**Golden Case:** GC-16
**User input:** So sánh thông tin cơ bản của VF 6 Eco và VF 6 Plus.
**Initial context:** `null`
**Expected behavior:** Compare both variants and match all reported numerical values to the catalog.
**Actual output:**
```text
Giá hiện tại tham khảo: VF 6 Eco: 613700000 VND; VF 6 Plus: 664050000 VND
Số chỗ: VF 6 Eco: 5 chỗ; VF 6 Plus: 5 chỗ
Dung lượng pin: VF 6 Eco: 59.6 kWh; VF 6 Plus: 59.6 kWh
Quãng đường: VF 6 Eco: 485 km; VF 6 Plus: 460 km
```
**Tool calls:**
```json
null
```
**Result:** PASS
**Notes:** Both variants are named and the current reference prices, seat counts, battery capacities, and ranges match `catalog_seed.json`.

## Summary
| Case | Capability | Result |
|---|---|---|
| EV-01 | Requirement Extraction | PASS |
| EV-02 | Hard Budget | PASS |
| EV-03 | Page Context | PASS |
| EV-04 | Grounding / Missing Data | PASS |
| EV-05 | Compare / Shortlist | PASS |

**Findings & Conclusion:** All five requested assertions passed when run against the actual agent graph with an isolated database initialized to the current ORM schema and the canonical golden catalog. The previous BLOCKED recommendation results were caused by `data/app.db` having legacy table names and no migration version; the root database was left untouched. The old 16-case PASS report used weaker assertions for requirement extraction and comparison, so its headline did not establish that these manual requirements passed.
