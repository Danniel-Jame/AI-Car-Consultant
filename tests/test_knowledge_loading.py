import pytest

from src.agents.knowledge import get_knowledge_for_topics, is_module_enabled


def test_topic_technical_loads_only_base():
    knowledge = get_knowledge_for_topics(["technical"])
    assert "DẢI SẢN PHẨM Ô TÔ ĐIỆN VINFAST" in knowledge
    assert "PHONG THỦY & MÀU SẮC NGŨ HÀNH" not in knowledge


def test_multi_topic_loads_both():
    knowledge = get_knowledge_for_topics(["technical", "financial"])
    assert "DẢI SẢN PHẨM Ô TÔ ĐIỆN VINFAST" in knowledge
    assert "TÀI CHÍNH & TÍNH TOÁN CHI PHÍ" in knowledge


def test_feature_flag_disables_module(monkeypatch):
    monkeypatch.setenv("ENABLE_LIFESTYLE_MODULE", "false")
    knowledge = get_knowledge_for_topics(["lifestyle"])
    assert "PHONG THỦY & MÀU SẮC NGŨ HÀNH" not in knowledge


def test_truthy_values_recognized(monkeypatch):
    for value in ("true", "True", "TRUE", "yes", "on", "enabled", "1"):
        monkeypatch.setenv("ENABLE_TEST_MODULE", value)
        assert is_module_enabled("test") is True


def test_runtime_env_changes_take_effect(monkeypatch):
    """Setting env AFTER import must affect subsequent calls."""
    monkeypatch.setenv("ENABLE_LIFESTYLE_MODULE", "false")
    assert is_module_enabled("lifestyle") is False
    monkeypatch.setenv("ENABLE_LIFESTYLE_MODULE", "true")
    assert is_module_enabled("lifestyle") is True
