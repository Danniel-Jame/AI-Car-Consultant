from uuid import uuid4

import pytest

from src.main import app
from src.models.recommendation_schemas import CustomerProfile, UsageType
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash
from src.services.catalog import CatalogService
from src.services.recommendation import RecommendationService
from tests.vinfast_catalog import VF6_PLUS_ID, VF7_ECO_ID, VF7_PLUS_ID, VF8_ECO_ID, VF9_ECO_ID


def authorize_customer(client, db):
    username = f"customer-{uuid4()}"
    db.add(User(id=username, username=username, password_hash=get_password_hash("test"), role=UserRole.CUSTOMER))
    db.commit()
    client.headers["Authorization"] = f"Bearer {create_access_token({'sub': username})}"


def test_budget_excludes_vinfast_vf7_eco_over_700_million(seeded_catalog):
    profile = CustomerProfile(budget_max_vnd=700_000_000, usage=UsageType.LONG_DISTANCE)

    result = RecommendationService(seeded_catalog).recommend(profile)

    assert result.candidates
    assert all(candidate.price_vnd <= profile.budget_max_vnd for candidate in result.candidates)
    assert VF7_ECO_ID not in {candidate.variant_id for candidate in result.candidates}


def test_seven_seat_requirement_returns_only_vinfast_vf9(seeded_catalog):
    profile = CustomerProfile(seat_count=7)

    result = RecommendationService(seeded_catalog).recommend(profile)

    assert result.candidates
    assert all(candidate.seat_count >= profile.seat_count for candidate in result.candidates)
    assert {candidate.variant_id for candidate in result.candidates} == {VF9_ECO_ID}


def test_required_features_are_a_hard_constraint(seeded_catalog):
    profile = CustomerProfile(required_features=["camera_360"])

    result = RecommendationService(seeded_catalog).recommend(profile)

    assert result.candidates
    assert all(set(profile.required_features).issubset(candidate.features) for candidate in result.candidates)


def test_no_candidate_returns_specific_conflicts_without_relaxing(seeded_catalog):
    profile = CustomerProfile(budget_max_vnd=100_000_000, required_features=["not_in_catalog"])

    result = RecommendationService(seeded_catalog).recommend(profile)

    assert result.candidates == []
    assert {conflict.constraint for conflict in result.conflicts} == {"budget_max_vnd", "required_features"}


def test_ranking_is_deterministic_sorted_and_limited(seeded_catalog):
    profile = CustomerProfile(budget_max_vnd=1_400_000_000, seat_count=5, usage=UsageType.FAMILY)
    service = RecommendationService(seeded_catalog)

    first = service.recommend(profile)
    second = service.recommend(profile)

    assert first == second
    assert 1 <= len(first.candidates) <= 3
    assert [item.score for item in first.candidates] == sorted((item.score for item in first.candidates), reverse=True)
    assert all(item.match_reasons for item in first.candidates)


def test_empty_catalog_returns_catalog_conflict(db_session):
    result = RecommendationService(db_session).recommend(CustomerProfile())

    assert result.candidates == []
    assert result.conflicts[0].constraint == "catalog"


def test_missing_optional_preferences_still_returns_ranked_catalog_candidates(seeded_catalog):
    result = RecommendationService(seeded_catalog).recommend(CustomerProfile())

    assert 1 <= len(result.candidates) <= 3
    assert result.conflicts == []


@pytest.mark.asyncio
async def test_recommendation_endpoint_and_input_validation(client, seeded_catalog):
    authorize_customer(client, seeded_catalog)
    response = await client.post(
        "/api/v1/recommendations",
        json={
            "budget_max_vnd": 900_000_000,
            "seat_count": 5,
            "required_features": ["camera_360"],
            "usage": "family",
        },
    )
    invalid_budget = await client.post("/api/v1/recommendations", json={"budget_max_vnd": 0})
    invalid_seats = await client.post("/api/v1/recommendations", json={"seat_count": 0})

    assert response.status_code == 200
    assert response.json()["candidates"]
    assert all(item["price_vnd"] <= 900_000_000 for item in response.json()["candidates"])
    assert invalid_budget.status_code == 422
    assert invalid_seats.status_code == 422


@pytest.mark.asyncio
async def test_compare_factual_consistency_including_features(client, seeded_catalog):
    identifiers = [VF8_ECO_ID, VF6_PLUS_ID]
    catalog = CatalogService(seeded_catalog)
    expected = {identifier: catalog.get_variant(identifier) for identifier in identifiers}

    response = await client.post("/api/v1/compare", json={"variant_ids": identifiers})

    assert response.status_code == 200
    data = response.json()
    criteria = {item["code"]: item["values"] for item in data["criteria"]}
    for identifier, variant in expected.items():
        assert criteria["price_vnd"][identifier] == variant.price_vnd
        assert criteria["seat_count"][identifier] == variant.seat_count
        assert criteria["range_km"][identifier] == variant.range_km
        assert criteria["battery_kwh"][identifier] == float(variant.battery_kwh)
        assert "features_common" in criteria


@pytest.mark.asyncio
async def test_session_state_can_be_saved_and_retrieved(client, seeded_catalog):
    authorize_customer(client, seeded_catalog)
    session_id = f"session-{uuid4()}"
    payload = {
        "customer_profile": {"budget_max_vnd": 900_000_000, "usage": "urban"},
        "selected_variant_ids": [VF8_ECO_ID],
        "recommended_variant_ids": [VF8_ECO_ID, VF7_PLUS_ID],
        "compare_variant_ids": [VF8_ECO_ID, VF7_PLUS_ID],
    }

    saved = await client.put(f"/api/v1/sessions/{session_id}", json=payload)
    retrieved = await client.get(f"/api/v1/sessions/{session_id}")

    assert saved.status_code == 200
    assert retrieved.status_code == 200
    assert retrieved.json()["session_id"] == session_id
    data = retrieved.json()
    assert data["customer_profile"]["budget_max_vnd"] == payload["customer_profile"]["budget_max_vnd"]
    assert data["customer_profile"]["usage"] == payload["customer_profile"]["usage"]
    assert data["selected_variant_ids"] == payload["selected_variant_ids"]
    assert data["recommended_variant_ids"] == payload["recommended_variant_ids"]
    assert data["compare_variant_ids"] == payload["compare_variant_ids"]


@pytest.mark.asyncio
async def test_unknown_session_returns_404(client, db_session):
    authorize_customer(client, db_session)
    response = await client.get(f"/api/v1/sessions/missing-{uuid4()}")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_session_compare_selection_rejects_more_than_three(client, db_session):
    authorize_customer(client, db_session)
    response = await client.put(
        f"/api/v1/sessions/session-{uuid4()}",
        json={"compare_variant_ids": ["one", "two", "three", "four"]},
    )

    assert response.status_code == 422


def test_recommendation_and_session_routes_are_in_openapi():
    schema = app.openapi()

    assert "post" in schema["paths"]["/api/v1/recommendations"]
    assert "post" in schema["paths"]["/api/v1/compare"]
    assert "put" in schema["paths"]["/api/v1/sessions/{session_id}"]
    assert "get" in schema["paths"]["/api/v1/sessions/{session_id}"]
