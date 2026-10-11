import pytest

from src.agents.knowledge import VINFAST_KNOWLEDGE_SUMMARY, get_knowledge_for_topics
from src.agents.persona import SENIOR_CONSULTANT_PERSONA, compose_persona
from src.agents.topic import detect_topic, detect_topics
from src.agents.state import AgentState


def test_vinfast_knowledge_summary_accessible():
    assert isinstance(VINFAST_KNOWLEDGE_SUMMARY, str)
    assert len(VINFAST_KNOWLEDGE_SUMMARY) > 1000
    assert "VF 3" in VINFAST_KNOWLEDGE_SUMMARY
    assert "V-GREEN" in VINFAST_KNOWLEDGE_SUMMARY


def test_senior_consultant_persona_accessible():
    assert isinstance(SENIOR_CONSULTANT_PERSONA, str)
    assert len(SENIOR_CONSULTANT_PERSONA) > 100
    assert "Senior Sales Consultant" in SENIOR_CONSULTANT_PERSONA


def test_detect_topic_backward_compat():
    # detect_topic returns a single string
    topic = detect_topic("VF 5 giá bao nhiêu?")
    assert isinstance(topic, str)
    assert topic in ("technical", "financial")


def test_get_knowledge_for_topics_fallback():
    # Passing None or empty list returns base knowledge
    k_none = get_knowledge_for_topics(None)
    k_empty = get_knowledge_for_topics([])
    assert VINFAST_KNOWLEDGE_SUMMARY in k_none
    assert VINFAST_KNOWLEDGE_SUMMARY in k_empty
