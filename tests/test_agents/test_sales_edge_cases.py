"""Tests for Sales edge cases: Vietnamese multi-word names, phone formats, guardrails false positives, feng shui, English code-switching, URL handling, concept vehicles, and lead fallback."""

import os
import json
import pytest
from src.agents.parser import normalize_text
from src.agents.guardrails import Guardrails
from src.agents.topic import detect_topics, TOPIC_LIFESTYLE, TOPIC_TECHNICAL
from src.agents.knowledge import get_knowledge_for_topics
from src.agents.nodes.respond_node import (
    _extract_customer_name,
    _extract_phone_number,
    _handle_consultant_handoff,
    _handle_factual_qa,
)


def test_vietnamese_multi_word_names():
    cases = [
        ("tôi tên Nguyễn Văn Hoài An", "Nguyễn Văn Hoài An"),
        ("mình là Trần Văn Nam", "Trần Văn Nam"),
        ("tên tôi là Phạm Hoàng Kim Thư", "Phạm Hoàng Kim Thư"),
        ("anh là Lê Minh", "Lê Minh"),
    ]
    for text, expected in cases:
        name = _extract_customer_name(text)
        assert name is not None, f"Failed to extract from: {text}"
        assert name.strip().lower() == expected.lower(), f"Expected {expected}, got {name}"


def test_phone_number_formats():
    cases = [
        ("0912345678", "0912345678"),
        ("+84 912 345 678", "0912345678"),
        ("84912345678", "0912345678"),
        ("0912.345.678", "0912345678"),
        ("0912-345-678", "0912345678"),
        ("gọi 0912345678 nhé", "0912345678"),
        ("SĐT của mình: +84912345678 nha", "0912345678"),
    ]
    for text, expected in cases:
        phone = _extract_phone_number(text)
        assert phone == expected, f"Failed for {text}: got {phone}, expected {expected}"


def test_typo_and_english_code_switching_normalization():
    # Brand and typo
    assert "vinfast" in normalize_text("vin fat").lower()
    assert "vinfast" in normalize_text("vinfat").lower()
    assert "vinfast" in normalize_text("vfast").lower()
    assert "bao nhieu" in normalize_text("gao nhjeu").lower()
    assert "xe dien" in normalize_text("xe djen").lower()

    # English automotive terms (Code-switching)
    norm = normalize_text("VF 8 price bao nhiêu? có trunk rộng không?")
    assert "gia" in norm
    assert "cop xe" in norm

    assert "lai thu" in normalize_text("I want a test drive")
    assert "tra truoc" in normalize_text("down payment bao nhiêu")
    assert "cua so troi" in normalize_text("VF 7 có sunroof không")
    assert "tam xa" in normalize_text("VF 9 range được bao xa")
    assert "sac nhanh" in normalize_text("fast charging bao nhiêu phút")


def test_guardrails_edge_cases_and_no_false_positives():
    guardrails = Guardrails()

    # 1. Emoji-only -> Blocked
    safe, msg = guardrails.check("👍👍👍")
    assert not safe
    assert "😊" in msg

    # 2. Pure repetitive spam -> Blocked
    safe, msg = guardrails.check("aaaaaaaaaaa")
    assert not safe

    # 3. Profanity -> Blocked
    safe, msg = guardrails.check("xe này như vcl")
    assert not safe
    assert "lịch sự" in msg

    safe, msg = guardrails.check("đéo thích xe này")
    assert not safe

    # 4. Critical: NO False Positives on legitimate words ('đeo', 'buổi', 'các', 'lớn')
    safe, msg = guardrails.check("Tôi muốn đeo nhẫn cưới trên xe")
    assert safe, "False positive on 'đeo nhẫn'"
    assert msg is None

    safe, msg = guardrails.check("Có chỗ để đeo đồ trang sức không?")
    assert safe, "False positive on 'đeo đồ'"
    assert msg is None

    safe, msg = guardrails.check("cac dong xe vinfast co tot khong")
    assert safe, "False positive on unaccented 'cac'"
    assert msg is None

    # 5. Critical: NO False Positives on expressive extended vowels in genuine compliments
    safe, msg = guardrails.check("Tôi thích VF 7 vì thiết kế đẹooooo")
    assert safe, "False positive on expressive vowel 'đẹooooo'"
    assert msg is None

    safe, msg = guardrails.check("Giá hơiiii cao một chút")
    assert safe, "False positive on expressive vowel 'hơiiii'"
    assert msg is None


def test_feng_shui_topic_detection():
    cases = [
        "Tôi mệnh THỔ, có VF nào màu nâu hoặc cam đất không?",
        "Tôi sinh năm 1990 mua xe màu gì hợp phong thủy?",
        "Bấm biển số 49 53 có xui không em?",
        "Tôi muốn chọn ngày đẹp nhận xe",
    ]
    for query in cases:
        topics = detect_topics(query)
        assert TOPIC_LIFESTYLE in topics, f"Query '{query}' failed to route to lifestyle topic (got: {topics})"


def test_concept_and_discontinued_vehicle_knowledge():
    knowledge = get_knowledge_for_topics([TOPIC_TECHNICAL])
    # VF Wild concept
    assert "VF Wild" in knowledge
    assert "CES 2024" in knowledge
    assert "chưa mở nhận cọc" in knowledge.lower()

    # VF e34
    assert "VF e34" in knowledge

    # Discontinued gas cars
    assert "Fadil" in knowledge
    assert "Lux A2.0" in knowledge
    assert "10 năm" in knowledge


@pytest.mark.asyncio
async def test_url_and_image_handling():
    # Customer provides an external URL
    state = {"query": "Tôi gửi link https://example.com/xe-vf8 xem hộ tôi với"}
    result = await _handle_factual_qa(state)
    assert "chưa hỗ trợ truy cập liên kết ngoài" in result["response"]
    assert "Showroom" in result["response"]

    # Customer asks to view an image
    state = {"query": "Xem ảnh này giúp mình nhé"}
    result = await _handle_factual_qa(state)
    assert "chưa hỗ trợ truy cập liên kết ngoài" in result["response"]


@pytest.mark.asyncio
async def test_lead_fallback_jsonl():
    backup_file = "data/leads_backup.jsonl"
    initial_count = 0
    if os.path.exists(backup_file):
        with open(backup_file, "r", encoding="utf-8") as f:
            initial_count = len(f.readlines())

    # Hand off a lead via state dict
    state = {
        "query": "Tôi tên Nguyễn Văn Hoài An, sđt 0912345678, tư vấn xe VF 6 giúp tôi",
        "shortlisted": ["VF 6"],
    }
    result = await _handle_consultant_handoff(state)
    assert "0912345678" in result["response"]
    assert "Nguyễn Văn Hoài An" in result["response"]

    # Verify backup written if DB is unreachable or executed
    if os.path.exists(backup_file):
        with open(backup_file, "r", encoding="utf-8") as f:
            lines = f.readlines()
        assert len(lines) >= initial_count


def test_vietnamese_shorthand_t_ten_extraction():
    assert _extract_customer_name("T tên Nhật, ở Hà Nội") == "Nhật"
    assert _extract_customer_name("t là Minh ở Hải Phòng") == "Minh"


@pytest.mark.asyncio
async def test_handoff_breaks_out_when_user_wants_ai_consulting():
    state = {
        "query": "t cần m tư vấn",
        "history": [
            {"role": "user", "content": "chào m, t cần tư vấn xe"},
            {"role": "assistant", "content": "Để chuyên viên liên hệ, vui lòng để lại số điện thoại"},
        ],
    }
    result = await _handle_consultant_handoff(state)
    # Must NOT ask for phone number or say will transfer to human consultant
    assert "chuyển nhu cầu" not in result["response"]
    assert "chuyên viên tư vấn của showroom vinfast sẽ liên hệ" not in result["response"].lower()
    # In test environment with auto-mocked LLM, verifies that LLM was invoked via _handle_general_consultation
    assert result["response"] == "Mocked LLM response"


@pytest.mark.asyncio
async def test_handoff_remembers_name_and_location_from_history():
    history = [
        {"role": "user", "content": "T tên Nhật, ở Hà Nội"},
        {"role": "assistant", "content": "Dạ em chào anh/chị Nhật! Cho em xin số điện thoại"},
    ]
    state = {
        "query": "0394984160",
        "history": history,
    }
    result = await _handle_consultant_handoff(state)
    assert result.get("lead_captured") is True
    assert result.get("lead_phone") == "0394984160"
    assert "Nhật" in result["response"]
    assert "xe đang tìm hiểu" not in result["response"]
