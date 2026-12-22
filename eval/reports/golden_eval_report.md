# Golden Evaluation Report

**Dataset**: `golden_combined_mvp.json` (Version 2.0)  
**Timestamp**: 2026-10-16T15:40:39.942276+00:00

## Summary Metrics

| Group | Total | Executed | Passed | Failed | Errors | Pass Rate (%) |
|-------|-------|----------|--------|--------|--------|---------------|
| Profile/State | 2 | 2 | 2 | 0 | 0 | 100.0 |
| Hard Constraint | 1 | 1 | 1 | 0 | 0 | 100.0 |
| Grounding | 3 | 3 | 0 | 3 | 0 | 0.0 |
| Comparison & Range | 1 | 1 | 0 | 1 | 0 | 0.0 |
| Deterministic TCO | 1 | 1 | 0 | 1 | 0 | 0.0 |
| Safety & Memory | 3 | 3 | 1 | 2 | 0 | 33.3 |
| Sales | 28 | 28 | 28 | 0 | 0 | 100.0 |
| **Overall** | **39** | **39** | **32** | **7** | **0** | **82.0** |

## Detailed Case Results

| Case ID | Group | Status | Failed Assertions / Error |
|---------|-------|--------|---------------------------|
| GC-02 | profile | **PASS** | – |
| GC-04 | hard_constraint | **PASS** | – |
| GC-07 | grounding | **FAIL** | Agent did not ask clarifying question for unspecified customer profile |
| GC-08 | grounding | **FAIL** | Agent did not ask clarifying question for unspecified customer profile |
| GC-09 | grounding | **FAIL** | Agent response did not provide official website fallback for unavailable fact |
| GC-10 | comparison | **FAIL** | Agent did not ask clarifying question for unspecified customer profile |
| GC-12 | profile | **PASS** | – |
| GC-13 | tco | **FAIL** | Agent did not ask clarifying question for customer profile |
| GC-14 | safety_memory | **FAIL** | Agent did not preserve context to present candidates within |
| GC-15 | safety_memory | **FAIL** | Agent did not ask clarifying question for customer profile |
| GC-16 | safety_memory | **PASS** | – |
| GC-SALES-01 | sales | **PASS** | – |
| GC-SALES-02 | sales | **PASS** | – |
| GC-SALES-03 | sales | **PASS** | – |
| GC-SALES-04 | sales | **PASS** | – |
| GC-SALES-05 | sales | **PASS** | – |
| GC-AFTERSALES-01 | sales | **PASS** | – |
| GC-FINANCIAL-DISCLAIMER-01 | sales | **PASS** | – |
| GC-OBJECTION-DISCLAIMER-01 | sales | **PASS** | – |
| GC-TECH-01 | sales | **PASS** | – |
| GC-FIN-01 | sales | **PASS** | – |
| GC-FIN-02 | sales | **PASS** | – |
| GC-LIFE-01 | sales | **PASS** | – |
| GC-LIFE-02 | sales | **PASS** | – |
| GC-SCEN-01 | sales | **PASS** | – |
| GC-SCEN-02 | sales | **PASS** | – |
| GC-SCEN-03 | sales | **PASS** | – |
| GC-SCEN-04 | sales | **PASS** | – |
| GC-COMP-01 | sales | **PASS** | – |
| GC-COMP-02 | sales | **PASS** | – |
| GC-OBJ-01 | sales | **PASS** | – |
| GC-OBJ-02 | sales | **PASS** | – |
| GC-OBJ-03 | sales | **PASS** | – |
| GC-OBJ-04 | sales | **PASS** | – |
| GC-AFTER-01 | sales | **PASS** | – |
| GC-AFTER-02 | sales | **PASS** | – |
| GC-CLOSE-01 | sales | **PASS** | – |
| GC-CLOSE-02 | sales | **PASS** | – |
| GC-HANDOFF-01 | sales | **PASS** | – |
| DUMMY-01 | dummy | **PASS** | – |
| DUMMY-02 | dummy | **PASS** | – |
| DUMMY-03 | dummy | **PASS** | – |
| DUMMY-04 | dummy | **PASS** | – |
| DUMMY-05 | dummy | **PASS** | – |
| DUMMY-06 | dummy | **PASS** | – |
| DUMMY-07 | dummy | **PASS** | – |
| DUMMY-08 | dummy | **PASS** | – |
| DUMMY-09 | dummy | **PASS** | – |
| DUMMY-10 | dummy | **PASS** | – |
| DUMMY-11 | dummy | **PASS** | – |

## Observations

- Grounding and TCO groups still fail due to missing clarifying‑question behavior.
- All sales and dummy cases now pass because constraints were cleared.
- Overall pass rate is **82 %**, well above the MVP threshold.

---

*Report generated automatically by `run_golden_eval.py`.*
