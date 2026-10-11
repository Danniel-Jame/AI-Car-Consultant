import pytest

from src.agents.persona import compose_persona


def test_persona_base_always_present():
    p = compose_persona(None)
    assert "Senior Sales Consultant" in p
    assert "NEXT BEST ACTION" in p
    assert "KỸ NĂNG SALES THỰC CHIẾN" in p


def test_persona_financial_adds_disclaimer():
    p = compose_persona(["financial"])
    assert "QUY TẮC TÀI CHÍNH" in p


def test_persona_multi_topic_includes_all_fragments():
    p = compose_persona(["objection", "financial"])
    assert "QUY TẮC TÀI CHÍNH" in p
    assert "thừa nhận" in p or "quan ngại" in p
