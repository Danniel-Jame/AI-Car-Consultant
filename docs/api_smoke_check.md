# API smoke check

Executed on 2026-09-24 against a real Uvicorn process at `http://127.0.0.1:8765` using an isolated
SQLite database (`data/smoke_verification.db`). The database was migrated to `20260924_0003`, then
loaded with the canonical catalog and synthetic lead seed before the requests below.

| Method | Route | Expected status | Actual status | Result | Notes |
|---|---|---:|---:|---|---|
| GET | `/health` | 200 | 200 | PASS | Application health response received. |
| GET | `/api/v1/vehicles` | 200 | 200 | PASS | Returned the seeded catalog. |
| GET | `/api/v1/vehicles/model-x8` | 200 | 200 | PASS | Used a canonical vehicle ID. |
| POST | `/api/v1/recommendations` | 200 | 200 | PASS | Returned ranked candidates for a valid profile. |
| POST | `/api/v1/compare` | 200 | 200 | PASS | Compared `variant-x8-eco` and `variant-x6-plus`. |
| PUT | `/api/v1/sessions/session-smoke-001` | 200 | 200 | PASS | Persisted profile and canonical variant IDs. |
| GET | `/api/v1/sessions/session-smoke-001` | 200 | 200 | PASS | Returned the state just written. |
| POST | `/api/v1/leads` | 201 | 201 | PASS | Created a lead linked to the session and `model-x8`. |
| GET | `/api/v1/consultant/leads` | 200 | 200 | PASS | Returned the created lead plus demo leads, newest first. |
| PATCH | `/api/v1/consultant/leads/{lead_id}` | 200 | 200 | PASS | Changed `new` to `contacted`. |
| PATCH | `/api/v1/consultant/leads/{lead_id}` | 200 | 200 | PASS | Changed `contacted` to `scheduled`. |

The Uvicorn process was stopped and started again against the same SQLite file. A subsequent session
GET returned 200 with `variant-x8-eco`, and the consultant list returned the smoke lead with status
`scheduled`. This verifies process-restart persistence for both session and lead data.

Consultant routes currently have no authentication or authorization. The smoke database and all contact
details used above are synthetic development data.
