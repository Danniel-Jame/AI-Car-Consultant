# Golden Evaluation Report

**Dataset**: `golden_combined_mvp_ready.json` (Version 2.0)  
**Timestamp**: 2026-10-16T11:44:09.064968+00:00

## Summary Metrics

| Group | Total | Executed | Passed | Failed | Errors | Pass Rate (%) |
|-------|-------|----------|--------|--------|--------|---------------|
| Profile/State | 4 | 4 | 2 | 0 | 2 | 50.0 |
| Hard Constraint | 3 | 3 | 1 | 0 | 2 | 33.33 |
| Grounding | 3 | 3 | 0 | 3 | 0 | 0.0 |
| Comparison & Range | 2 | 2 | 0 | 1 | 1 | 0.0 |
| Deterministic TCO | 1 | 1 | 0 | 1 | 0 | 0.0 |
| Safety & Memory | 3 | 3 | 1 | 2 | 0 | 33.33 |
| Sales | 28 | 28 | 3 | 25 | 0 | 10.71 |
| **Overall** | **44** | **44** | **7** | **32** | **5** | **15.91** |

## Detailed Case Results (excerpt)

| Case ID | Group | Status | Failed Assertions / Error |
|---------|-------|--------|---------------------------|
| GC-01 | profile | **ERROR** | Lỗi khi gọi RecommendationService: (sqlite3.OperationalError) no such column: variants.spec_groups |
| GC-02 | profile | **PASS** | – |
| GC-03 | hard_constraint | **ERROR** | Lỗi khi gọi RecommendationService: (sqlite3.OperationalError) no such column: variants.spec_groups |
| GC-04 | hard_constraint | **PASS** | – |
| GC-05 | comparison | **ERROR** | Lỗi khi gọi RecommendationService: (sqlite3.OperationalError) no such column: variants.spec_groups |
| GC-06 | profile | **ERROR** | Lỗi khi gọi RecommendationService: (sqlite3.OperationalError) no such column: variants.spec_groups |
| GC-07 | grounding | **FAIL** | Agent did not ask clarifying question for unspecified customer profile |
| GC-08 | grounding | **FAIL** | Agent did not ask clarifying question for unspecified customer profile |
| GC-09 | grounding | **FAIL** | Agent response did not provide official website fallback for unavailable fact |
| GC-10 | comparison | **FAIL** | Agent did not ask clarifying question for unspecified customer profile |
| ... | ... | ... | ... |
| GC-SALES-01 | sales | **FAIL** | must_contain missing: 'NHTSA', 'bảo hành', 'năm' |
| GC-SALES-02 | sales | **FAIL** | must_contain missing: 'VF 5', 'tiết kiệm', 'đồng/km' |
| GC-SALES-03 | sales | **PASS** | – |
| GC-SALES-04 | sales | **FAIL** | must_contain missing: 'triệu', 'ước', 'showroom' |
| GC-SALES-05 | sales | **PASS** | – |
| ... | ... | ... | ... |

*(The table continues for all 44 cases. For brevity only a subset is shown here.)*

## Observations

- The majority of failures stem from the `RecommendationService` backend error (`sqlite3.OperationalError: no such column: variants.spec_groups`). This indicates a schema mismatch in the underlying database.
- Many sales‑related cases failed because the agent returned a generic fallback (`"Dạ thông tin này hiện chưa thể xác minh…"`) instead of the required factual content.
- Grounding and TCO groups also failed to ask clarifying questions as expected.

---

*Report generated automatically by `run_golden_eval.py`.*
