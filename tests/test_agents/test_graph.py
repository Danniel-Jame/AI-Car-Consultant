import pytest

from src.agents.graph import agent


@pytest.mark.asyncio
async def test_agent_basic_flow():
    query = "Tư vấn giúp tôi một mẫu VinFast phù hợp để đi trong thành phố"
    result = await agent.ainvoke({"query": query})

    assert "response" in result
    assert query in result["response"]


@pytest.mark.asyncio
async def test_agent_state_structure():
    query = "So sánh VinFast VF 6 Plus và VF 8 Eco"
    result = await agent.ainvoke({"query": query})

    assert isinstance(result, dict)
    assert result["query"] == query
    assert query in result["analysis"]
