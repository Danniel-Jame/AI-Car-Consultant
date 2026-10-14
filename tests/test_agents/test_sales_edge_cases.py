"""Tests for Sales edge cases: Vietnamese multi-word names, phone formats, guardrails false positives, feng shui, English code-switching, URL handling, concept vehicles, and lead fallback."""

import os

import pytest

from src.agents.guardrails import Guardrails
from src.agents.knowledge import get_knowledge_for_topics
from src.agents.nodes import respond_node
from src.agents.nodes.respond_node import (
    _extract_customer_name,
    _extract_phone_number,
    _handle_consultant_handoff,
    _handle_factual_qa,
)
from src.agents.parser import normalize_text
from src.agents.topic import TOPIC_LIFESTYLE, TOPIC_TECHNICAL, detect_topics


def test_vietnamese_multi_word_names():
    cases = [
        ("tôi tên Nguyễn Văn Hoài An", "Nguyễn Văn Hoài An"),
        ("mình là Trần Văn Nam", "Trần Văn Nam"),
        ("tên tôi là Phạm Hoàng Kim Thư", "Phạm Hoàng Kim Thư"),
        ("anh là Lê Minh", "Lê Minh"),
        ("tôi tên Nguyễn Thu Hà muốn lái thử", "Nguyễn Thu Hà"),
        ("Tôi tên Trần Kiểm Thử, số điện thoại 0900464008", "Trần Kiểm Thử"),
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
async def test_unsaved_chat_lead_is_never_reported_as_captured():
    # No session in state: the lead cannot reach the database, so Vera must not promise a call back.
    state = {
        "query": "Tôi tên Nguyễn Văn Hoài An, sđt 0912345678, tư vấn xe VF 6 giúp tôi",
        "shortlisted": ["VF 6"],
    }
    result = await _handle_consultant_handoff(state)
    assert result["lead_captured"] is False
    assert "0912345678" in result["response"]
    assert "chưa gửi được" in result["response"]


@pytest.mark.asyncio
async def test_chat_lead_uses_catalog_ids_city_and_session(monkeypatch):
    calls = []

    def fake_persist(session_id, name, phone, vehicle_ids, variant_ids, city):
        calls.append((session_id, name, phone, vehicle_ids, city))
        return "created", "lead-test", ["VF 6"]

    monkeypatch.setattr(respond_node, "_persist_chat_lead", fake_persist)
    state = {
        "query": "Tôi tên Nguyễn Thu Hà, số 0912345678",
        "session_id": "session-1",
        "history": [{"role": "user", "content": "Tôi muốn lái thử VF 6 ở Hà Nội"}],
    }
    result = await _handle_consultant_handoff(state)
    assert calls == [("session-1", "Nguyễn Thu Hà", "0912345678", ["vf6"], "hn")]
    assert result["lead_captured"] is True and result["lead_id"] == "lead-test"
    assert "Đặt lịch lái thử" in result["response"]


@pytest.mark.asyncio
async def test_chat_lead_without_a_model_asks_which_car(monkeypatch):
    monkeypatch.setattr(respond_node, "_persist_chat_lead", lambda *args: ("no_vehicle", None, []))
    result = await _handle_consultant_handoff({"query": "Số của tôi là 0912345678", "session_id": "session-1"})
    assert result["lead_captured"] is False
    assert "mẫu xe nào" in result["response"]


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
async def test_handoff_remembers_name_and_location_from_history(monkeypatch):
    monkeypatch.setattr(respond_node, "_persist_chat_lead", lambda *args: ("created", "lead-test", []))
    history = [
        {"role": "user", "content": "T tên Nhật, ở Hà Nội"},
        {"role": "assistant", "content": "Dạ em chào anh/chị Nhật! Cho em xin số điện thoại"},
    ]
    state = {
        "query": "0394984160",
        "history": history,
        "session_id": "session-1",
    }
    result = await _handle_consultant_handoff(state)
    assert result.get("lead_captured") is True
    assert result.get("lead_phone") == "0394984160"
    assert "Nhật" in result["response"]
    assert "xe đang tìm hiểu" not in result["response"]


@pytest.mark.asyncio
async def test_compound_feng_shui_with_explicit_car_and_budget_bridge():
    # User has budget 700M but asks about VF 9 colors for Mệnh Thủy
    state = {
        "query": "vậy t mệnh thủy thì vf9 có màu gì hợp với t",
        "current_profile": {
            "budget_max_vnd": 700_000_000,
            "seat_count": 5,
        },
    }
    result = await _handle_factual_qa(state)
    resp = result["response"]

    # 1. Must specifically consult VF 9 colors
    assert "VF 9" in resp
    assert "Trắng" in resp or "Brahminy White" in resp
    assert "Deep Ocean" in resp or "Xanh" in resp

    # 2. Must bridge the 700M budget gap gracefully
    assert "700" in resp
    assert "1.348" in resp or "1,348" in resp
    assert "trả góp" in resp.lower()
    assert "30%" in resp

    # 3. Must suggest in-budget alternatives like VF 6 or Limo Green
    assert "Limo Green" in resp or "VF 6" in resp


@pytest.mark.asyncio
async def test_continuation_feng_shui_inquiry_for_vf7():
    from src.agents.nodes.intent_node import intent_node
    # Customer previously discussed Mệnh Thủy with VF 9
    state = {
        "query": "vậy chiếc vf7 thì sao",
        "history": [
            {"role": "user", "content": "vậy t mệnh thủy thì vf9 có màu gì hợp với t"},
            {"role": "assistant", "content": "Dạ đối với mẫu xe VinFast VF 9, anh/chị mệnh Thủy có các màu tương sinh Trắng, Bạc..."},
        ],
        "current_profile": {
            "budget_max_vnd": 700_000_000,
            "seat_count": 5,
        },
    }

    # 1. Intent must be factual_qa, NEVER generic recommendation
    intent_res = await intent_node(state)
    assert intent_res["intent"] == "factual_qa"

    # 2. Response must consult VF 7 for Mệnh Thủy and note the 40M gap
    qa_res = await _handle_factual_qa(state)
    resp = qa_res["response"]
    assert "VF 7" in resp
    assert "Thủy" in resp
    assert "40 triệu" in resp or "740" in resp
    assert "VF 6" in resp


@pytest.mark.asyncio
async def test_named_car_consult_new_chat_vf8():
    from src.agents.nodes.intent_node import intent_node
    # Customer starts fresh and asks directly about VF 8
    state = {
        "query": "xin chào, tư vấn cho t chiếc xe vf8",
    }
    intent_res = await intent_node(state)
    assert intent_res["intent"] == "factual_qa"

    qa_res = await _handle_factual_qa(state)
    resp = qa_res["response"]
    assert "VF 8" in resp
    assert "Eco" in resp and "Plus" in resp
    assert "898 triệu" in resp


@pytest.mark.asyncio
async def test_named_car_consult_with_budget_profile_vf8():
    from src.agents.nodes.intent_node import intent_node
    # Customer asks about VF 8 but has a 700M budget profile
    state = {
        "query": "xin chào, tư vấn cho t chiếc xe vf8",
        "current_profile": {
            "budget_max_vnd": 700_000_000,
            "seat_count": 5,
        },
    }
    intent_res = await intent_node(state)
    assert intent_res["intent"] == "factual_qa"

    qa_res = await _handle_factual_qa(state)
    resp = qa_res["response"]
    assert "VF 8" in resp
    assert "700 triệu" in resp
    assert "198 triệu" in resp
    assert "VF 6 Plus" in resp


@pytest.mark.asyncio
async def test_profile_reset_natural_chat_query():
    from src.agents.nodes.intent_node import intent_node
    from src.agents.nodes.respond_node import respond_node
    for q in ["reset hồ sơ", "xóa ngân sách của tôi", "làm mới thông tin", "tư vấn lại từ đầu"]:
        state = {"query": q, "current_profile": {"budget_max_vnd": 700_000_000}}
        intent_res = await intent_node(state)
        assert intent_res["intent"] == "profile_reset"
        resp_res = await respond_node({**state, **intent_res})
        assert resp_res.get("profile_cleared") is True
        assert "làm mới toàn bộ hồ sơ tiêu chí" in resp_res["response"]


@pytest.mark.asyncio
async def test_peer_cases_open_consultation_and_single_driver():
    from src.agents.graph import build_graph
    app = build_graph()

    # 1. Open consultation asks for more info instead of refusing
    res1 = await app.ainvoke({"query": "xe nào phù hợp với tôi", "history": [], "current_profile": {}})
    resp1 = res1.get("response", "")
    assert "ngân sách" in resp1.lower()
    assert "Rất tiếc" not in resp1

    # 2. Single driver with 500M budget recommends cars (VF 3 / VF 5)
    res2 = await app.ainvoke({"query": "tôi đi làm hàng ngày 1 mình và có khoảng 500 triệu thì nên chọn xe nào", "history": [], "current_profile": {}})
    recs = res2.get("recommendations") or []
    assert len(recs) > 0
    assert any("vf3" in getattr(r, "vehicle_id", "").lower() or "vf 3" in getattr(r, "vehicle_id", "").lower() for r in recs)


@pytest.mark.asyncio
async def test_peer_cases_catalog_overview_and_upcoming():
    from src.agents.graph import build_graph
    app = build_graph()

    # 3. Catalog overview
    res3 = await app.ainvoke({"query": "hiện tại có tất cả bao nhiêu mẫu xe đang mở bán", "history": [], "current_profile": {}})
    resp3 = res3.get("response", "")
    assert "7 dòng xe chủ lực" in resp3
    assert "VF 3" in resp3 and "VF 9" in resp3

    # 4. Upcoming / concept models
    res4 = await app.ainvoke({"query": "có những mẫu xe nào sắp mở bán", "history": [], "current_profile": {}})
    resp4 = res4.get("response", "")
    assert "VF Wild" in resp4
    assert "bán tải điện" in resp4.lower()

    # 5. Multi-attribute: versions and colors on VF 3
    res5 = await app.ainvoke({"query": "xe VF 3 có mấy phiên bản và lựa chọn màu", "history": [], "current_profile": {}})
    resp5 = res5.get("response", "")
    assert "9 lựa chọn màu" in resp5
    assert "285 triệu" in resp5 or "Eco" in resp5


@pytest.mark.asyncio
async def test_peer_cases_multiturn_compare():
    from src.agents.graph import build_graph
    app = build_graph()
    history = []

    # Turn 1: 1 billion, 7 seats
    q1 = "hiện tại tôi có 1 tỷ, muốn xe 7 chỗ cho gia đình"
    res1 = await app.ainvoke({"query": q1, "history": history, "current_profile": {}})
    history.append({"role": "user", "content": q1})
    history.append({"role": "assistant", "content": res1.get("response", "")})

    # Turn 2: Compare
    q2 = "so sánh chi tiết 2 xe này"
    res2 = await app.ainvoke({"query": q2, "history": history, "current_profile": res1.get("current_profile", {})})
    history.append({"role": "user", "content": q2})
    history.append({"role": "assistant", "content": res2.get("response", "")})

    # Turn 3: User confirms car names "limo green và vf mvp 7"
    q3 = "limo green và vf mvp 7"
    res3 = await app.ainvoke({"query": q3, "history": history, "current_profile": res2.get("current_profile", {})})
    resp3 = res3.get("response", "")
    assert "Dung lượng pin" in resp3 or "Limo Green" in resp3
    assert "Quãng đường" in resp3 or "Công suất" in resp3


@pytest.mark.asyncio
async def test_tco_multiturn_followup():
    from src.agents.graph import build_graph
    from src.database import get_session_factory
    app = build_graph()
    with get_session_factory()() as db:
        h = []
        q1 = "cho t chi phí sở hữu chiếc vf9"
        r1 = await app.ainvoke({"query": q1, "history": h, "current_profile": {}, "db_session": db})
        h.append({"role": "user", "content": q1})
        h.append({"role": "assistant", "content": r1.get("response", "")})
        assert "VF 9" in r1["response"]
        assert "5 năm" in r1["response"]

        # Follow-up: "3 năm thì sao" must stay as TCO and recalculate for 3 years
        q2 = "3 năm thì sao"
        r2 = await app.ainvoke({"query": q2, "history": h, "current_profile": {}, "db_session": db})
        assert r2.get("intent") == "tco"
        assert "VF 9" in r2["response"]
        assert "3 năm" in r2["response"]


@pytest.mark.asyncio
async def test_rolling_cost_multiturn_followup():
    from src.agents.graph import build_graph
    from src.database import get_session_factory
    app = build_graph()
    with get_session_factory()() as db:
        h = []
        q1 = "chi phí lăn bánh của xe VF 6 là bao nhiêu"
        r1 = await app.ainvoke({"query": q1, "history": h, "current_profile": {}, "db_session": db})
        h.append({"role": "user", "content": q1})
        h.append({"role": "assistant", "content": r1.get("response", "")})
        assert "VF 6" in r1["response"]
        assert "Hà Nội / TP.HCM" in r1["response"]

        # Follow-up: "thế còn ở tỉnh" must stay as on-the-road cost and recalculate for province
        q2 = "thế còn ở tỉnh"
        r2 = await app.ainvoke({"query": q2, "history": h, "current_profile": {}, "db_session": db})
        assert r2.get("intent") == "factual_qa"
        assert "VF 6" in r2["response"]
        assert "Các tỉnh/thành khác" in r2["response"]
        assert "1,000,000" in r2["response"]


@pytest.mark.asyncio
async def test_tco_multi_year_comparison():
    from src.agents.graph import build_graph
    from src.database import get_session_factory
    app = build_graph()
    with get_session_factory()() as db:
        h = []
        q1 = "cho t thông tin chi phí sở hữu của vf9"
        r1 = await app.ainvoke({"query": q1, "history": h, "current_profile": {}, "db_session": db})
        h.append({"role": "user", "content": q1})
        h.append({"role": "assistant", "content": r1.get("response", "")})

        # Query asking for both 3 years and 7 years: "3 năm hay 7 năm thì sao"
        q2 = "3 năm hay 7 năm thì sao"
        r2 = await app.ainvoke({"query": q2, "history": h, "current_profile": {}, "db_session": db})
        assert r2.get("intent") == "tco"
        assert "VF 9" in r2["response"]
        assert "Mốc 3 năm" in r2["response"]
        assert "Mốc 7 năm" in r2["response"]
        assert "so sánh" in r2["response"].lower()


@pytest.mark.asyncio
async def test_on_the_road_cost_direct_vf3():
    from src.agents.graph import build_graph
    from src.database import get_session_factory
    app = build_graph()
    with get_session_factory()() as db:
        q = "vậy cho t chi phí lăn bánh của chiếc vf3 đi"
        r = await app.ainvoke({"query": q, "history": [], "current_profile": {}, "db_session": db})
        assert r.get("intent") == "factual_qa"
        assert "VF 3" in r["response"]
        assert "lăn bánh" in r["response"].lower()
        assert "trước bạ" in r["response"].lower()





def test_reply_to_pending_handoff_question_continues_the_handoff():
    from src.agents.nodes.respond_node import _continues_handoff

    asked_model = [{"role": "assistant", "content": "Anh/chị đang quan tâm mẫu xe nào (ví dụ VF 6) để em chuyển đúng tư vấn viên phụ trách ạ?"}]
    assert _continues_handoff({"query": "Mình quan tâm Limo Green", "history": asked_model})
    asked_phone = [{"role": "assistant", "content": "Anh/chị cho em xin **họ tên và số điện thoại** liên hệ nhé ạ."}]
    assert _continues_handoff({"query": "Lan, 0912345678", "history": asked_phone})
    assert not _continues_handoff({"query": "VF 6 giá bao nhiêu?", "history": asked_phone})
