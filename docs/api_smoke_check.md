# API smoke check — 2026-09-28

Environment: Windows host, Python 3.11/httpx client, Docker Compose backend and PostgreSQL 16 on localhost. The existing PostgreSQL volume was preserved through `docker compose down` and `docker compose up -d --build`. `scripts/smoke_api.py` measured client-observed elapsed time with a single HTTP connection. Five samples were taken for health, catalog, recommendation, and chat; one warm-up request for each was excluded. Other operations were sampled once, so their p50 and p95 are identical and have no distributional significance.

| Endpoint | Method | Status | Samples | p50 ms | p95 ms | Result | Notes |
|---|---|---:|---:|---:|---:|---|---|
| `/health` | GET | 200 | 5 | 2.4 | 3.1 | PASS | Warm-up excluded |
| `/api/v1/auth/register/customer` | POST | 200 | 1 | 350.9 | 350.9 | PASS | Unique smoke account |
| `/api/v1/auth/token` | POST | 200 | 1 | 227.1 | 227.1 | PASS | Customer login |
| `/api/v1/vehicles` | GET | 200 | 5 | 8.9 | 9.6 | PASS | Under local 300 ms target |
| `/api/v1/recommendations` | POST | 200 | 5 | 70.5 | 111.5 | PASS | Warm-up excluded |
| `/api/v1/sessions/{session_id}` | PUT | 200 | 1 | 130.3 | 130.3 | PASS | Persisted state |
| `/api/v1/chat` | POST | 200 | 5 | 6777.0 | 9001.8 | PASS | Exceeds preferred 2 s local target |
| `/api/v1/profile` | GET | 200 | 1 | 5.1 | 5.1 | PASS | Persisted customer profile |
| `/api/v1/leads` | POST | 201 | 1 | 71.8 | 71.8 | PASS | Current Lead response ID returned |
| `/api/v1/consultant/leads` | GET | 403 | 1 | 4.8 | 4.8 | PASS | Customer correctly denied |
| `/api/v1/test-drive-requests` | POST | 201 | 1 | 103.2 | 103.2 | PASS | Valid variant/session |
| `/api/v1/auth/token` | POST | 200 | 1 | 215.2 | 215.2 | PASS | Local smoke consultant login |
| `/api/v1/consultant/leads` | GET | 200 | 1 | 5.6 | 5.6 | PASS | Assigned Lead visible |
| `/api/v1/consultant/leads/{lead_id}` | PATCH | 200 | 1 | 81.8 | 81.8 | PASS | Assigned Lead updated |

Run with `python -m scripts.smoke_api`. Set `SMOKE_CONSULTANT_USERNAME` and `SMOKE_CONSULTANT_PASSWORD` to exercise the consultant endpoints. The script does not create consultant accounts. The local smoke run used a temporary consultant account because this development database had no consultant. It left identifiable `smoke-*` records in that local database.

The five synthetic demo leads are opt-in: `docker compose --profile demo run --rm seed-leads`. First run reported 5 created; second reported 0 created and 5 updated. PostgreSQL counts after the two runs were 5 leads, 8 sessions, and 8 normalized Lead–vehicle links. Normal backend startup does not invoke demo Lead seeding.

After the live smoke run, the backend was restarted. PostgreSQL still contained 7 leads, 9 sessions, 4 customer profiles, and 1 test-drive request. Alembic `current` and `heads` both reported `20260927_0009`; PostgreSQL `pg_isready` accepted connections. Backend and PostgreSQL reached healthy Compose status. Backend logs had no application startup error, but LangSmith telemetry repeatedly returned HTTP 403 during chat. That external telemetry failure did not fail the chat requests and may affect the measured chat latency. The chat sample also includes agent/model work and is not a deterministic performance benchmark.

## Chat latency investigation — 2026-09-28

The same smoke script and payload (`Tư vấn xe phù hợp` in an authenticated persisted session) were rerun after one excluded warm-up and five measured turns. Opt-in `CHAT_PROFILE_TIMING=1` logged per-request stages without prompt text or customer details. This deployment used the existing OpenAI `gpt-4o-mini` fallback: the configured Gemini integration was unavailable, so the missing Google key did not cause a failed model call.

| Metric | Profiled baseline, tracing on | Tracing off only | Final optimized |
|---|---:|---:|---:|
| Chat p50 ms | 6385.3 | 6506.5 | 2727.3 |
| Chat p95 ms | 6970.3 | 6916.2 | 2844.1 |
| Chat min–max ms | not recorded by original script | not recorded by original script | 2466.8–2855.3 |
| Measured samples | 5 | 5 | 5 |
| LLM calls per turn | 2 sequential | 2 sequential | 1 |
| Approximate LLM input tokens | 522 + 2802 | 522 + 2802 | 607 |
| Approximate LLM output tokens | 15 + 650–735 | 15 + 550–735 | 215–228 |
| SQL statements per turn | 17 | 17 | 17 |

Baseline stage logs showed intent LLM at roughly 0.8–1.1 s, recommendation LLM at roughly 5–6 s, deterministic recommendation at 8–26 ms, and persistence at 33–51 ms. The final measured turns showed deterministic intent at ~0.1 ms, recommendation at 8–9 ms, response LLM at 2.38–2.73 s, and usually 37–46 ms persistence (one 353 ms outlier). Authentication, profile load, and session load were each about 0.5–2 ms. There were no knowledge/RAG retrieval calls on this recommendation path; one recommendation service call queried the PostgreSQL catalog.

The LangSmith 403 came from optional local tracing with `LANGCHAIN_TRACING_V2=true` and a rejected LangChain API key. Turning it off removed the 403 messages but produced no measurable latency gain in a five-sample run. The tracing sends therefore were not a material synchronous bottleneck in this path. Local Compose tracing now defaults off and can be enabled explicitly with `LOCAL_LANGSMITH_TRACING=true` when valid credentials are configured.

The final result is **PASS WITH PERFORMANCE DEVIATION**: all smoke requests succeeded, the full test suite passed, and chat p50/p95 fell substantially, but the preferred 2-second local target was not met. The remaining 2.38–2.73 s model call is already longer than that target before local persistence and HTTP overhead. The timings are a small local sample, not a production latency guarantee.
