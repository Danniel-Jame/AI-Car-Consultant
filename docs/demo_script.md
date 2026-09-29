# Demo Script — VinFast AI Car Consultant (Phase 4)

> Run-through for the evaluator/gate. ~10 minutes.
> All commands assume the dev stack is up: `docker-compose up` (BE) + `npm run dev` (FE) on port 5173.

---

## 0. Pre-flight (1 min)

| Check | Command | Expected |
|---|---|---|
| API health | `curl http://localhost:8000/health` | `{"status":"ok","database":"ok"}` |
| FE | open `http://localhost:5173` | Home with "Chat với AI" button |
| Catalog API | `curl localhost:8000/api/v1/catalog/vehicles?page_size=2` | 7 vehicles |
| Pytest | `pytest tests/ -q` | 157 passed (156 + 1 PostgreSQL E2E) in <60s |

---

## 1. AI Copilot / Chatbot (3 min)

**Action:** Click ✦ orb → drawer opens.

**Say:** "Tôi cần mua xe đi gia đình 5 người, ngân sách khoảng 1 tỷ, hay chạy đường dài."

**Expected:**
- AI extracts `passenger_count=5`, `budget_max_vnd=1_000_000_000`, `usage=long_distance`.
- State machine advances: `START → NEED_DISCOVERY → … → NEXT_ACTION`.
- Up to 3 ranked recommendations (VF 8 / VF 9 / VF 6 Plus).
- Each card: price, range, match reasons, trade-offs.

**Show off:** Click 👍/👎 under any assistant message — that feedback is POSTed to `/api/v1/feedback` and aggregated in `/api/v1/feedback/summary`.

**Talking point:** "Feedback loop is in production — every assistant message can be rated, and the satisfaction rate is tracked in the dashboard."

---

## 2. TCO Calculator (2 min)

**Action:** Open `http://localhost:5173/tco`.

**Steps:**
1. Pick any variant from the dropdown (e.g. VF 8 Plus).
2. Default assumptions: 40 km/day, 3000 VND/kWh, 5 years, 15M insurance, 5M maintenance, 40% resale.
3. Click **Tính chi phí**.

**Expected:** "Tổng chi phí sở hữu trung bình/tháng" populated with realistic figure (~25–30M VND).

**Talking point:** "This is the user-facing TCO tool. It calls `GET /api/v1/tco/calculate` which wraps the same calculation engine the agent uses internally. No login required — customers can run estimates on any variant detail page."

---

## 3. Compare (1 min)

**Action:** `/catalog` → select 2 vehicles → "So sánh".

**Expected:** Side-by-side spec comparison. `Giá`, `Số chỗ`, `Tầm hoạt động`, `Dung lượng pin` rows with "better" badge.

**Talking point:** "The comparison is grounded on catalog facts only — no hallucinated numbers. Every figure comes from the same `data/catalog/` source the agent reads."

---

## 4. Lead Handoff to Consultant (2 min)

**Action:** In chat, say "Tôi muốn nói chuyện với tư vấn viên" → provide name + phone.

**Expected:**
- Backend creates a `Lead` row.
- Consultant dashboard (`/consultant`, requires consultant login) shows the new lead with status `new`.
- Consultant clicks a status pill (`contacted` / `qualified` / `converted`) → status persists.
- Polling refreshes every 30s.

**Talking point:** "Customer → agent → consultant handoff is end-to-end. The consultant can only see leads assigned to them — verified by the `test_consultant_sees_only_assigned_leads` test in pytest."

---

## 5. What we DON'T demo (caveats)

| Area | Status | Talking point |
|---|---|---|
| **3D Showroom** | 5% — research only | "3D GLB showroom is on the roadmap pending licensed asset acquisition. Today's viewer is the high-res image gallery with hotspot navigation." (see `docs/3d_asset_pipeline.md`) |
| **Live cloud URL** | Local only | "We have docker-compose working locally. Cloud deploy (Railway/Render) is on the punch-list for next week." |
| **Factual grounding** | 52/52 deterministic PASS | "50 catalog facts plus 2 supported legacy claims run green on every E2E (`python -m scripts.run_factual_eval`). Legacy-200 audit shows only gc012/gc022 currently resolvable to exact catalog claims; the rest need review or new evaluators." |
| **OpenTelemetry** | Structured JSON logs | "We emit structured JSON logs with `request_id` and `session_id` for every chat. Full OTel spans are next sprint." |

---

## 6. Q&A cheat sheet

- **"How do you prevent hallucination?"** — Catalog facts only; the agent can't generate a number not in `data/catalog/catalog_seed.json`. Verified by `test_compare_factual_consistency_including_features`.
- **"How is feedback used?"** — Currently aggregated in `GET /feedback/summary`. Next: feed satisfaction_rate back into the LTR ranker as a soft signal.
- **"What's the response time?"** — Median 1.2s for chat (cached catalog vector). See `docs/api_smoke_check.md`.
- **"How do you handle Vietnamese?"** — Native prompting, plus parser with regex extracts for budget/seats/range. Test coverage in `tests/test_fixes_2026_09_28.py`.
