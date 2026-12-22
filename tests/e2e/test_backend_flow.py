"""Real PostgreSQL and FastAPI business flow; only external LLM transport is stubbed."""

import os
import subprocess
import sys
from datetime import date
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from scripts.run_factual_eval import run as run_factual_eval
from scripts.seed_demo_users import seed_demo_users
from src.config import get_settings
from src.database import get_engine, get_session_factory
from src.main import app
from src.models.lead import LeadRecommendationReview
from src.models.lead import TestDriveRequest as DriveRecord
from src.models.session import ConversationMessage, SessionStateRecord
from src.models.user import CustomerProfileRecord


@pytest.fixture(scope="module")
def postgres_database():
    admin_url = os.getenv("P088_E2E_ADMIN_DATABASE_URL") or get_settings().database_url
    url = make_url(admin_url)
    if not url.drivername.startswith("postgresql"):
        pytest.skip("PostgreSQL E2E requires a PostgreSQL admin URL")
    name = f"p088_e2e_{uuid4().hex[:12]}"
    admin = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as connection:
            connection.execute(text(f'CREATE DATABASE "{name}"'))
    except Exception as exc:
        admin.dispose()
        pytest.skip(f"PostgreSQL E2E database unavailable: {exc}")
    test_url = url.set(database=name).render_as_string(hide_password=False)
    previous = {key: os.environ.get(key) for key in (
        "DATABASE_URL", "APP_ENV", "DEMO_CUSTOMER_USERNAME", "DEMO_CUSTOMER_PASSWORD",
        "DEMO_CONSULTANT_USERNAME", "DEMO_CONSULTANT_PASSWORD",
    )}
    suffix = uuid4().hex[:8]
    os.environ.update({
        "DATABASE_URL": test_url,
        "APP_ENV": "test",
        "DEMO_CUSTOMER_USERNAME": f"e2e_customer_{suffix}",
        "DEMO_CUSTOMER_PASSWORD": f"customer_{suffix}_secret",
        "DEMO_CONSULTANT_USERNAME": f"e2e_consultant_{suffix}",
        "DEMO_CONSULTANT_PASSWORD": f"consultant_{suffix}_secret",
    })
    get_settings.cache_clear()
    get_engine.cache_clear()
    get_session_factory.cache_clear()
    env = os.environ.copy()
    try:
        for command in ([sys.executable, "-m", "alembic", "upgrade", "head"],
                        [sys.executable, "-m", "scripts.load_catalog"]):
            result = subprocess.run(command, env=env, capture_output=True, text=True)
            assert result.returncode == 0, "\n".join(line for line in result.stderr.splitlines() if "Error:" in line) or result.stderr[-3000:]
        assert seed_demo_users() == 2
        assert seed_demo_users() == 2
        case_count, factual_failures = run_factual_eval()
        assert case_count == 52 and not factual_failures, factual_failures
        yield {"username": os.environ["DEMO_CUSTOMER_USERNAME"],
               "password": os.environ["DEMO_CUSTOMER_PASSWORD"],
               "consultant_username": os.environ["DEMO_CONSULTANT_USERNAME"],
               "consultant_password": os.environ["DEMO_CONSULTANT_PASSWORD"]}
    finally:
        get_engine().dispose()
        get_engine.cache_clear()
        get_session_factory.cache_clear()
        for key, value in previous.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        get_settings.cache_clear()
        with admin.connect() as connection:
            connection.execute(text(f'DROP DATABASE IF EXISTS "{name}"'))
        admin.dispose()


@pytest.mark.asyncio
async def test_customer_to_consultant_flow(postgres_database):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://e2e") as client:
        async def token(username, password):
            response = await client.post("/api/v1/auth/token", data={"username": username, "password": password})
            assert response.status_code == 200, response.text
            return response.json()

        customer = await token(postgres_database["username"], postgres_database["password"])
        consultant = await token(postgres_database["consultant_username"],
                                 postgres_database["consultant_password"])
        assert customer["role"] == "customer"
        assert consultant["role"] == "consultant"
        customer_headers = {"Authorization": f"Bearer {customer['access_token']}"}
        consultant_headers = {"Authorization": f"Bearer {consultant['access_token']}"}
        assert (await client.get("/api/v1/profile")).status_code == 401
        assert (await client.get("/api/v1/consultant/leads", headers=customer_headers)).status_code == 403
        assert (await client.get("/api/v1/profile", headers=consultant_headers)).status_code == 403

        session_id = None
        last_chat = None
        for message in ("Ngân sách tối đa 900 triệu", "Gia đình 4 người, cần 5 chỗ",
                        "Chủ yếu đi trong thành phố", "Mỗi ngày đi 40 km", "Chỉ sạc trạm công cộng"):
            response = await client.post("/api/v1/chat", headers=customer_headers,
                                         json={"message": message, "session_id": session_id})
            assert response.status_code == 200, response.text
            last_chat = response.json()
            session_id = last_chat["session_id"]
        profile = (await client.get("/api/v1/profile", headers=customer_headers)).json()
        assert profile["budget_max_vnd"] == 900_000_000
        assert profile["seat_count"] >= 4
        assert profile["daily_distance_km"] == 40
        assert profile["charging_availability"] == "public_only"
        assert (await client.get(f"/api/v1/sessions/{session_id}", headers=customer_headers)).status_code == 200
        with get_session_factory()() as db:
            assert db.get(CustomerProfileRecord, customer["user_id"]) is not None
            assert db.get(SessionStateRecord, session_id) is not None
            assert len(list(db.query(ConversationMessage).filter_by(session_id=session_id))) == 10

        response = await client.post("/api/v1/chat", headers=customer_headers,
                                     json={"session_id": session_id, "message": "Tư vấn xe phù hợp"})
        assert response.status_code == 200, response.text
        recommendation = response.json()
        candidates = recommendation["recommendations"]
        assert candidates is not None and 1 <= len(candidates) <= 3
        assert all(item["price_vnd"] <= 900_000_000 and item["seat_count"] >= 5 for item in candidates)
        variant_ids = [item["variant_id"] for item in candidates]
        for variant_id in variant_ids:
            detail = await client.get(f"/api/v1/catalog/variants/{variant_id}")
            assert detail.status_code == 200
        direct = await client.post("/api/v1/recommendations", headers=customer_headers, json=profile)
        assert direct.status_code == 200
        assert [item["variant_id"] for item in direct.json()["candidates"]] == variant_ids

        if len(variant_ids) < 2:
            catalog = (await client.get("/api/v1/catalog/vehicles")).json()
            extra = [v["id"] for vehicle in catalog["items"] for v in vehicle["variants"]
                     if v["id"] not in variant_ids]
            variant_ids.append(extra[0])
        compared = await client.post(f"/api/v1/sessions/{session_id}/compare", headers=customer_headers,
                                     json={"variant_ids": variant_ids[:3]})
        assert compared.status_code == 200, compared.text
        assert len(compared.json()["variants"]) in (2, 3)
        assert compared.json()["insights"]
        assert any(row["code"] == "price_vnd" and row["unit"] == "VND" for row in compared.json()["criteria"])

        tco_params = {"variant_id": candidates[0]["variant_id"], "daily_distance_km": 40,
                      "electricity_price_vnd": 3000, "assumed_kwh_per_100km": 17,
                      "annual_insurance_vnd": 10_000_000, "annual_maintenance_vnd": 5_000_000,
                      "resale_value_vnd": 200_000_000}
        tco = await client.get("/api/v1/tco/calculate", params=tco_params)
        assert tco.status_code == 200, tco.text
        assert tco.json()["estimate"] is True
        assert tco.json()["total_ownership_cost_vnd"] > 0
        assert (await client.get("/api/v1/tco/calculate", params={**tco_params,
            "variant_id": "not-a-variant"})).status_code == 404

        lead_response = await client.post("/api/v1/leads", headers=customer_headers,
                                          json={"session_id": session_id, "name": "E2E Customer",
                                                "phone": "0900000000",
                                                "interested_vehicle_ids": [candidates[0]["vehicle_id"]]})
        assert lead_response.status_code == 201, lead_response.text
        lead_id = lead_response.json()["lead_id"]
        assert lead_response.json()["status"] == "new"
        repeated_lead = await client.post("/api/v1/leads", headers=customer_headers,
                                          json={"session_id": session_id, "name": "E2E Customer",
                                                "phone": "0900000000",
                                                "interested_vehicle_ids": [candidates[0]["vehicle_id"]]})
        assert repeated_lead.status_code == 201
        assert repeated_lead.json()["lead_id"] == lead_id
        # The lead waits in the pool until a consultant claims it.
        assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim",
                                  headers=consultant_headers)).status_code == 200
        other_customer_name = f"other_customer_{uuid4().hex[:8]}"
        other_consultant_name = f"other_consultant_{uuid4().hex[:8]}"
        assert (await client.post("/api/v1/auth/register/customer",
                                  json={"username": other_customer_name, "password": "other_secret"})).status_code == 200
        assert (await client.post("/api/v1/auth/register/consultant", headers=consultant_headers,
                                  json={"username": other_consultant_name, "password": "other_secret"})).status_code == 200
        other_customer = await token(other_customer_name, "other_secret")
        other_consultant = await token(other_consultant_name, "other_secret")
        other_customer_headers = {"Authorization": f"Bearer {other_customer['access_token']}"}
        other_consultant_headers = {"Authorization": f"Bearer {other_consultant['access_token']}"}
        assert (await client.get(f"/api/v1/sessions/{session_id}",
                                 headers=other_customer_headers)).status_code == 404
        assert (await client.post("/api/v1/leads", headers=other_customer_headers,
                                  json={"session_id": session_id, "name": "Other", "phone": "0900000001",
                                        "interested_vehicle_ids": [candidates[0]["vehicle_id"]]})).status_code == 403
        assert (await client.get(f"/api/v1/consultant/leads/{lead_id}",
                                 headers=other_consultant_headers)).status_code == 404
        assert (await client.get(f"/api/v1/consultant/leads/{lead_id}/customer",
                                 headers=other_consultant_headers)).status_code == 404
        assert (await client.patch(f"/api/v1/consultant/leads/{lead_id}/review",
                                   headers=other_consultant_headers,
                                   json={"status": "approved"})).status_code == 404
        assert (await client.get(f"/api/v1/consultant/leads/{lead_id}/review",
                                 headers=customer_headers)).status_code == 403
        assert (await client.get(f"/api/v1/consultant/leads/{lead_id}",
                                 headers=consultant_headers)).status_code == 200
        context = await client.get(f"/api/v1/consultant/leads/{lead_id}/customer",
                                   headers=consultant_headers)
        assert context.status_code == 200, context.text
        assert context.json()["profile"]["budget_max_vnd"] == 900_000_000
        assert context.json()["recommendation_review"]["ai_variant_ids"] == [c["variant_id"] for c in candidates]
        assert len(context.json()["conversation"]) >= 12
        review = await client.patch(f"/api/v1/consultant/leads/{lead_id}/review",
                                    headers=consultant_headers, json={"status": "approved", "consultant_note": "Confirmed"})
        assert review.status_code == 200, review.text
        assert review.json()["approved_variant_ids"] == [c["variant_id"] for c in candidates]
        assert review.json()["consultant_id"] == consultant["user_id"]
        assert review.json()["reviewed_at"]

        drive = await client.post("/api/v1/test-drive-requests", headers=customer_headers,
                                  json={"session_id": session_id, "lead_id": lead_id,
                                        "variant_id": candidates[0]["variant_id"],
                                        "name": "E2E Customer", "phone": "0900000000",
                                        "requested_date": date(2030, 1, 1).isoformat()})
        assert drive.status_code == 201, drive.text
        assert drive.json()["lead_id"] == lead_id
        feedback = await client.post("/api/v1/feedback", headers=customer_headers,
                                     json={"session_id": session_id,
                                           "message_id": recommendation["message_id"], "rating": "up"})
        assert feedback.status_code == 201, feedback.text
        metrics = await client.get("/api/v1/consultant/analytics/conversion", headers=consultant_headers)
        assert metrics.status_code == 200
        assert metrics.json()["conversations"] == 1
        assert metrics.json()["recommendation_reached"] == 1
        assert metrics.json()["leads"] == 1
        assert metrics.json()["test_drive_requests"] == 1
        assert metrics.json()["conversation_to_lead_rate"] == 1
        assert metrics.json()["lead_to_test_drive_rate"] == 1
        with get_session_factory()() as db:
            assert db.get(LeadRecommendationReview, lead_id).status == "approved"
            assert db.get(DriveRecord, drive.json()["id"]).lead_id == lead_id
