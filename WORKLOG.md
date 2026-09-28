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

## [2026-09-28] (Mon) — World-Class Upgrade Sprint *(append-only, KHÔNG xóa lịch sử cũ)*

| Member | Task | Status | Output | Time |
|--------|------|--------|--------|------|
| Nhat | **Hướng 3 (Modeling)**: Two-Stage Recommender — Heuristic recall + LightGBM LambdaRank rerank | ✅ Done | `src/services/two_stage_recommender.py`, `src/services/ltr/` | 4h |
| Nhat | H3.1 — Feature extractor: 28 features cho (variant, profile) pairs (budget, range, seats, usage, features, charging, priority, variant tier) | ✅ Done | `src/services/ltr/features.py` | 1h |
| Nhat | H3.2 — Synthetic training data generator: 1500 queries × 13 variants = 19,500 rows từ heuristic teacher + Gaussian noise | ✅ Done | `src/services/ltr/dataset.py` | 1h |
| Nhat | H3.3 — Train LightGBM LambdaRank model với NDCG@3 objective. Val NDCG@3 = **0.9929** | ✅ Done | `ml/data/models/ltr/ltr_model.txt` | 0.5h |
| Nhat | H3.4 — Tích hợp TwoStageRecommender vào `recommend_node`, thêm fallback heuristic khi model missing | ✅ Done | `src/agents/nodes/recommend_node.py` | 0.5h |
| Nhat | **Hướng 2 (Vector)**: Semantic Search Service — Qdrant + BGE-M3 với BM25 fallback | ✅ Done | `src/services/semantic_search.py` | 3h |
| Nhat | H2.1 — Document chunking: mỗi variant → 4 chunks (description, specs, features, positioning) | ✅ Done | `chunk_variant()` | 0.5h |
| Nhat | H2.2 — Embedder abstraction: BGE-M3 (1024-dim) cho production, HashingEmbedder (384-dim) cho tests | ✅ Done | `HashingEmbedder`, `BGEEmbedder` | 1h |
| Nhat | H2.3 — Tích hợp semantic search vào LangGraph graph (`retrieval_node`) | ✅ Done | `src/agents/nodes/retrieval_node.py` | 0.5h |
| Nhat | **Hướng 1 (Eval Infra)**: Web UI dashboard + CLI regression + CI gate | ✅ Done | `eval/dashboard/`, `.github/workflows/golden-eval.yml` | 3h |
| Nhat | H1.1 — Streamlit dashboard: summary cards, group breakdown, drill-down, regression panel, trend chart | ✅ Done | `eval/dashboard/app.py` | 1.5h |
| Nhat | H1.2 — CLI regression detection: `--baseline`, `--fail-on-regression`, `--save-baseline`. Cảnh báo NEW_FAIL/IMPROVED | ✅ Done | `eval/runner/regression.py` | 1h |
| Nhat | H1.3 — GitHub Actions workflow: ephemeral Postgres + migration + seed + eval gate + PR comment | ✅ Done | `.github/workflows/golden-eval.yml` | 0.5h |
| Nhat | Integration: Rebuild Docker (libgomp + numpy + lightgbm + qdrant-client + rank-bm25 + streamlit) | ✅ Done | `Dockerfile`, `requirements.txt` | 1h |
| Nhat | Run golden eval: **85.7% pass rate** (6/7 executed), 100% hard_constraint | ✅ Done | `eval/reports/golden_eval_report.md` | 1h |
| Nhat | Fix GC-12 profile correction bug: `_extract_profile_from_state` ưu tiên `extracted_profile` (info mới từ user) thay vì `current_profile` (state cũ từ conversation) | ✅ Done | `eval/runner/adapters.py` | 0.5h |
| Nhat | Re-run golden eval: **100% pass rate** (7/7 executed), 0 failures, 0 errors | ✅ Done | `eval/baselines/main.json` updated | 0.5h |
| Nhat | Khởi động backend (Docker compose: postgres + redis + migrate + seed + backend) ở port 8000 | ✅ Done | Backend healthy | 0.5h |
| Nhat | Khởi động frontend (Vite dev) ở port 5173/5174 với proxy `/api` → 8000 | ✅ Done | FE running | 0.2h |
| Nhat | Soạn kịch bản test End-to-End trên Web (chatbox + 3D showroom + lead form) | 🔄 Doing | `docs/test_scenarios.md` | 0.5h |
| Nhat | Update `Task_List_Team_P088.xlsx`: giữ 4 sheet, thêm 16 task AI-13..AI-28, update Dashboard + WBS | ✅ Done | `Task_List_Team_P088.xlsx` | 0.3h |
| Sáng | (chưa ghi nhận) Triển khai 9 evaluator mới cho 9 case SKIP (GC-05/07/08/09/10/13/14/15/16) — **chờ PR Nm-Q1** | ⏳ Waiting | — | — |
| Nam | ⚠️ PR Golden Eval của Nam bị review từ chối: ghi "16/16 PASS" nhưng thực tế 9 case SKIP (chưa có evaluator) | 🔄 Review | PR Nm-Q1 | — |

**Tổng kết ngày (28/09):** Đưa hệ thống từ MVP lên **production-grade AI platform**:
- **Modeling**: Thay thế heuristic-only bằng two-stage pipeline với ML rerank (NDCG@3 = 0.9929 trên val set).
- **Vector**: Bổ sung RAG capability với BGE-M3 multilingual embeddings + Qdrant vector store (production) hoặc BM25 (dev/test).
- **Eval infra**: World-class observability — web dashboard, regression detection, CI gate tự động comment lên PR.
- **Golden Eval**: 7/7 PASS thực sự; 9 case còn lại blocked bởi evaluator chưa có (Sáng phụ trách).
- **Đang làm**: Kịch bản test web end-to-end, FE polish (Glassmorphism, Rich Vehicle Cards).

> **Lưu ý (28/09)**: WORKLOG trước đó đã bị commit `c7569d4 add` xóa nhầm toàn bộ entry 23/09 + 24/09. Đã revert bằng cách checkout main → append-only entry 28/09. Quy tắc từ giờ: **chỉ thêm dòng mới ở cuối các entry ngày, KHÔNG ghi đè/xóa entry cũ**.

---

<!-- Format: copy block trên cho mỗi ngày làm việc -->
