import pytest

from src.agents.graph import agent
from src.agents.nodes.intent_node import intent_node


@pytest.mark.asyncio
async def test_agent_basic_flow():
    query = "Tư vấn giúp tôi một mẫu VinFast phù hợp để đi trong thành phố"
    result = await agent.ainvoke({"query": query})

    assert "response" in result
    assert isinstance(result["response"], str)
    assert len(result["response"]) > 0
    assert "ngân sách" in result["response"].lower()


@pytest.mark.asyncio
async def test_agent_state_structure():
    query = "So sánh VinFast VF 3 Eco và VF 6 Eco về quãng đường"
    result = await agent.ainvoke({"query": query})

    assert isinstance(result, dict)
    assert result["query"] == query
    assert "response" in result
    assert "intent" in result
    response_without_spaces = result["response"].replace(" ", "").upper()
    assert "VF3" in response_without_spaces
    assert "VF6" in response_without_spaces
    # No hard-coded specs without a catalog source (golden rules:
    # UNVERIFIED != VERIFIED). Only the requested models may appear.
    assert "VF7" not in response_without_spaces


@pytest.mark.asyncio
async def test_explicit_suitable_car_request_uses_existing_recommendation_route():
    result = await intent_node({"query": "Tư vấn xe phù hợp"})
    assert result["intent"] == "recommendation"
    assert result["metadata"]["source"] == "fast_rule_recommendation"
    assert result["metadata"]["confidence"] == 1.0
    comparison = await intent_node({"query": "So sánh VF 6 và VF 7 để tư vấn xe phù hợp"})
    assert comparison["intent"] == "compare"


@pytest.mark.asyncio
async def test_chat_ai_consultation_intent():
    for q in ["chào m, t cần tư vấn xe", "t cần tư vấn xe", "t cần m tư vấn", "mày tư vấn đi", "tư vấn giúp tôi"]:
        res = await intent_node({"query": q})
        assert res["intent"] == "recommendation", f"Failed for query: {q}"
