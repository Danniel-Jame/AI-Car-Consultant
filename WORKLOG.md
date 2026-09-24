# Worklog — Team P-088 (VinFast AI Copilot)

> Ghi lại công việc đã làm theo ngày/tuần. Ai làm gì, kết quả gì.

---

## [2026-09-24] (Thu)

| Member | Task | Status | Output | Time |
|--------|------|--------|--------|------|
| Nhat | Merge 3 nhánh `main`, `Nam`, `stran` | ✅ Done | Không conflict | 1h |
| Nhat | AI Agent Core: `guardrails.py`, `state.py`, 5 nodes (`intent`, `extractor`, `questioner`, `recommend`, `respond`) | ✅ Done | `src/agents/` | 4h |
| Nhat | Mở rộng Graph & API `/api/v1/chat` | ✅ Done | `src/api/routes.py`, `src/agents/graph.py` | 1.5h |
| Nhat | Tinh chỉnh `eval/runner/adapters.py` để chuẩn hóa output cho Constraint/Profile Evaluator | ✅ Done | `DirectAgentAdapter` | 2h |
| Nhat | Chạy Golden Eval, đạt **7/7 PASS** (GC-01, GC-02, GC-03, GC-04, GC-06, GC-11, GC-12) | ✅ Done | `eval/reports/golden_eval_report.md` | 2h |
| Nhat | Frontend: Tạo `ProfileCard.tsx`, `Catalog.tsx`, API service layer (`catalogApi.ts`, `recommendationApi.ts`) | ✅ Done | `frontend/src/` | 3h |
| Nhat | Cập nhật `chatApi.ts` (mock → real fetch) + fix TS errors | ✅ Done | Build pass | 1h |
| Nhat | Chạy pytest (`43/43 PASS`) + `npm run build` | ✅ Done | B5 hoàn thành | 0.5h |
| Nhat | Dọn debug scripts (`debug_*.py`, `test_*.py`, `check_fails.py`) | ✅ Done | Cleaner repo | 0.5h |

**Tổng kết ngày:** Tích hợp end-to-end hoàn chỉnh. Golden Eval 7/7, backend pytest 43/43, frontend build sạch. Sẵn sàng demo MVP.

### Key Decisions Made
- **Decision 1**: Chọn GPT-4o-mini cho AI Agent (chi phí thấp, latency nhanh, đủ cho use case recommendation).
- **Decision 2**: Áp dụng **Golden Rule** — tuyệt đối không suy diễn `home_charging` khi user chỉ nói "có nhà riêng" (tuân thủ AC-01 & GC-01).
- **Decision 3**: Frontend fallback về `public/data/catalog.json` nếu backend offline — đảm bảo demo không lỗi.

### Blockers / Risks
- (đã giải quyết) `eval/runner/adapters.py` ban đầu trả về empty → fix bằng cách chuẩn hóa keys (`extracted_profile`, `constraints`, `recommended_variants`).
- (đã giải quyết) TypeScript build lỗi ở `AICopilot.tsx` (unused var + type mismatch) → fix cast `as unknown as Record<string, unknown>`.

---

## [2026-09-23] (Wed)

| Member | Task | Status | Output | Time |
|--------|------|--------|--------|------|
| Nam | Hoàn thiện Eval Runner (adapters, evaluators, metrics) | ✅ Done | `eval/runner/` | - |
| stran | RecommendationService production-ready + Chat API | ✅ Done | `src/services/recommendation.py` | - |
| Nhat | Review 3 nhánh trước merge | ✅ Done | Code review | 2h |

**Tổng kết ngày:** 3 nhánh đã ready, chuẩn bị merge và tích hợp.

---

<!-- Format: copy block trên cho mỗi ngày làm việc -->
