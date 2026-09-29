"""Smoke tests for the /tco/calculate endpoint (Mục 6)."""
from pathlib import Path
from unittest.mock import patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from src.database import Base
from src.services.catalog_loader import load_catalog_document, read_catalog_document


@pytest.fixture
def tco_db():
    """In-memory SQLite catalog for TCO tests (the tool opens its own session)."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with factory() as session:
        load_catalog_document(session, read_catalog_document(Path("data/catalog/catalog_seed.json")))
    yield factory
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.mark.asyncio
async def test_tco_charging_only(tco_db):
    """When only mandatory inputs are provided, scope is 'Charging only'."""
    with patch("src.agents.tools.business_tools.get_session_factory", lambda: tco_db):
        from httpx import ASGITransport, AsyncClient

        from src.main import app

        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            r = await ac.get(
                "/api/v1/tco/calculate",
                params={
                    "variant_id": "variant-x8-eco",
                    "daily_distance_km": 40,
                    "electricity_price_vnd": 3000,
                    "assumed_kwh_per_100km": 15.0,
                },
            )
    assert r.status_code == 200, r.text
    body = r.json()
    assert "monthly_charging_cost_vnd" in body
    assert body["scope"].startswith("Charging only")
    assert "missing_inputs_for_full_tco" in body


@pytest.mark.asyncio
async def test_tco_full_with_optional(tco_db):
    with patch("src.agents.tools.business_tools.get_session_factory", lambda: tco_db):
        from httpx import ASGITransport, AsyncClient

        from src.main import app

        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            r = await ac.get(
                "/api/v1/tco/calculate",
                params={
                    "variant_id": "variant-x8-eco",
                    "daily_distance_km": 30,
                    "electricity_price_vnd": 3000,
                    "assumed_kwh_per_100km": 15.0,
                    "ownership_years": 5,
                    "annual_insurance_vnd": 15_000_000,
                    "annual_maintenance_vnd": 5_000_000,
                    "resale_value_vnd": 300_000_000,
                },
            )
    assert r.status_code == 200, r.text
    body = r.json()
    assert "total_ownership_cost_vnd" in body
    assert "average_monthly_tco_vnd" in body
    assert body["ownership_years"] == 5


@pytest.mark.asyncio
async def test_tco_invalid_distance_rejected():
    from httpx import ASGITransport, AsyncClient

    from src.main import app

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        r = await ac.get(
            "/api/v1/tco/calculate",
            params={"variant_id": "variant-x8-eco", "daily_distance_km": 0},
        )
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_tco_unknown_variant_returns_error(tco_db):
    with patch("src.agents.tools.business_tools.get_session_factory", lambda: tco_db):
        from httpx import ASGITransport, AsyncClient

        from src.main import app

        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            r = await ac.get(
                "/api/v1/tco/calculate",
                params={"variant_id": "variant-does-not-exist", "daily_distance_km": 40, "electricity_price_vnd": 3000},
            )
    assert r.status_code == 404
    assert r.json()["detail"] == "Variant not found"
