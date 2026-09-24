# Weekly Journal — Team P-088 (VinFast AI Copilot)

> Ghi lại mỗi tuần: học được gì, khó khăn gì, quyết định gì, kế hoạch tiếp.

---

## Week 1: 2026-09-22 — 2026-09-24

### Mục tiêu tuần này
- [x] Tích hợp 3 nhánh (`main`, `Nam`, `stran`) thành hệ thống chạy end-to-end
- [x] Hoàn thiện AI Agent Core (LangGraph + GPT-4o-mini)
- [x] Đạt Golden Eval 100% (7/7 PASS)
- [x] Hoàn thiện Frontend + kết nối Backend thật
- [x] `pytest` + `npm run build` xanh sạch
- [x] Cập nhật PM Docs (WORKLOG + JOURNAL)

### Đã hoàn thành
- **Nam**: Eval Runner với `ConstraintEvaluator`, `ProfileEvaluator`, metric framework
- **stran**: `RecommendationService` production-ready (hard constraint, ranking, conflict messages) + Chat API endpoint
- **Nhat**:
  - Merge 3 nhánh không conflict
  - AI Agent Core: `guardrails.py` (chống prompt injection), 5 nodes (`intent_node`, `extractor_node`, `questioner_node`, `recommend_node`, `respond_node`), state expansion
  - Ghép Graph & mở rộng API `/api/v1/chat`
  - Fix `eval/runner/adapters.py` để output đúng schema
  - **Golden Eval: 7/7 PASS** (GC-01, GC-02, GC-03, GC-04, GC-06, GC-11, GC-12)
  - Frontend: `ProfileCard.tsx`, `Catalog.tsx`, API services, `chatApi.ts` real fetch + fallback
  - **pytest: 43/43 PASS**, **npm run build: OK**

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| Eval runner báo 0% pass do Agent trả rỗng | Chuẩn hóa `DirectAgentAdapter` output theo đúng keys (`extracted_profile`, `constraints`, `recommended_variants`, `candidate_variants`) | Golden Eval 7/7 PASS |
| TypeScript build fail ở `AICopilot.tsx` (unused var + type mismatch UiContext) | Bỏ unused + cast `as unknown as Record<string, unknown>` | Build pass 379ms |
| Khách nói "có nhà riêng" → Agent tự suy `home_charging=true` (sai AC-01) | Áp dụng **Golden Rule**: chỉ set `home_charging` khi user nói rõ "có sạc ở nhà", "có ổ cắm", v.v. | GC-01 PASS |
| Range "ít nhất 500 km" bị extractor parse thành range_min_km sai | Bổ sung regex cho "ít nhất X km" / "tối thiểu X km" | GC-11 PASS |

### Bài học
- **Source-of-Truth discipline**: Catalog data phải chỉ chứa info từ file verified — không LLM suy diễn.
- **Schema-first integration**: Eval runner cần schema ổn định trước khi viết adapter — đỡ phải refactor 2 lần.
- **Frontend fallback pattern**: Mock data fallback giúp demo robust khi backend tạm offline.
- **LangGraph state expansion**: Mỗi node chỉ thêm fields cần thiết vào state, tránh global mutable state.

### Kế hoạch tuần sau
- [ ] E2E smoke test (B7): flow đầy đủ Chat → Agent → Recommend → FE display
- [ ] Demo cho stakeholder với script có sẵn
- [ ] Polish UI/UX dựa trên feedback demo
- [ ] Thêm unit test cho `guardrails.py` và `extractor_node.py`

---

## Week 0: Pre-merge (2026-09-15 — 2026-09-21)

### Mục tiêu tuần này
- [x] 3 thành viên (Nhat, Nam, stran) làm việc song song trên 3 nhánh
- [x] Setup project skeleton (backend FastAPI + frontend Vite + eval runner)

### Đã hoàn thành
- **Nam**: Eval Runner framework + 7 golden cases (GC-01..12)
- **stran**: Backend FastAPI + RecommendationService + DB models
- **Nhat**: AI Agent scaffold + Frontend skeleton + PM docs structure

### Khó khăn & Giải pháp
| Khó khăn | Giải pháp | Kết quả |
|----------|-----------|---------|
| Conflict khi merge 3 nhánh vào `main` | Review từng nhánh trước merge, fix conflict thủ công từng file | Merge thành công, không mất code |

### Bài học
- Branch isolation strategy giúp 3 người làm song song không vướng nhau.
- Cần convention rõ ràng về schema API từ đầu.

### Kế hoạch tuần sau
- Tích hợp → Week 1 (đã làm)

---

<!-- Tiếp tục copy block trên cho Week 2, 3, ... -->
