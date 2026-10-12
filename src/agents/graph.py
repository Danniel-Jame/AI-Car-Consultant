"""LangGraph agent for VinFast Car Consultant.

This module builds the complete state graph with all nodes:
- guardrails: Check for prompt injection
- intent: Classify user intent
- extractor: Extract profile info from query
- questioner: Ask clarifying questions if needed
- recommend: Call RecommendationService
- respond: Generate final response
"""

import re
import unicodedata
from typing import Literal

from langgraph.graph import END, StateGraph

from src.agents.guardrails import check_guardrails
from src.agents.state import AgentState
from src.agents.timing import stage

# Questions that name a model *and* ask something concrete about it.
# The spec words are checked as word-ish units so "co sac tai nha" (a customer
# attribute) never gets mistaken for a question about the charging spec.
_FACTUAL_SPEC_TERMS = (
    "bao nhieu", "thong so", "gia bao nhieu", "kwh", "con suat", "mo men xoay",
    "quang duong bao nhieu", "tam hoat dong", "sac bao lau", "sac nhanh",
    "sac bao nhieu", "thoi gian sac", "pin bao nhieu", "dung luong pin",
    "chong thuy kich", "chong nuoc", "thuy kich", "ngap nuoc", "ip67", "ip rating",
    "bao hanh", "warranty", "mau sac", "tinh nang", "trang bi", "an toan", "adas",
)

# Phrases that signal the customer is describing their own situation, not asking
# about the vehicle. These must reach the extractor so the profile is captured.
_PROFILE_STATEMENT_MARKERS = (
    "co sac tai nha", "sac tai nha", "sac o nha", "sac duoc o nha", "sac o cong ty",
    "sac tai cong ty", "toi co", "toi muon", "toi can", "nhu cau cua toi",
    "gia dinh toi", "nha toi", "khach hang", "cua toi",
)


def _looks_like_factual_qa(query: str) -> bool:
    """True when the customer names a model and asks a concrete question about it."""
    if not re.search(r"\bvf\s*\d+\b", query):
        return False
    # A profile statement wins over a spec keyword: "toi o nha rieng co sac tai nha"
    # mentions "sac" but is telling us about the buyer, not about the car.
    if any(marker in query for marker in _PROFILE_STATEMENT_MARKERS):
        return False
    return any(term in query for term in _FACTUAL_SPEC_TERMS)


def route_after_intent(state: AgentState) -> Literal["extractor", "respond"]:
    """Route after intent classification."""
    intent = state.get("intent", "factual_qa")

    # For intents that don't need profile extraction
    if state.get("guardrail_blocked") or intent in [
        "factual_qa", "compare", "consultant_handoff", "tco", "lead", "test_drive", "profile_reset", "feedback_summary"
    ]:
        return "respond"

    # For intents that need extraction
    return "extractor"


def route_after_extractor(state: AgentState) -> Literal["questioner", "retrieval", "confirmation"]:
    """Route after profile extraction."""
    if (state.get("metadata") or {}).get("source") == "correction_extraction":
        return "confirmation"
    # Check if we have extracted profile info
    extracted = state.get("extracted_profile")
    current = state.get("current_profile")

    def _to_dict(d):
        if not d:
            return {}
        if isinstance(d, dict):
            return d
        if hasattr(d, "model_dump"):
            return d.model_dump()
        if hasattr(d, "dict"):
            return d.dict()
        return {}

    extracted_dict = _to_dict(extracted)
    current_dict = _to_dict(current)

    has_budget = (
        extracted_dict.get("budget_max_vnd")
        or current_dict.get("budget_max_vnd")
    )
    has_seats = (
        extracted_dict.get("seat_count")
        or extracted_dict.get("family_size")
        or extracted_dict.get("passenger_count")
        or current_dict.get("seat_count")
        or current_dict.get("family_size")
        or current_dict.get("passenger_count")
    )

    def _has_usage(d: dict) -> bool:
        modes = d.get("usage_modes")
        if isinstance(modes, list):
            return any(m for m in modes)
        if isinstance(modes, str) and modes:
            return True
        return bool(d.get("usage"))

    has_usage = _has_usage(extracted_dict) or _has_usage(current_dict)
    has_range = bool(extracted_dict.get("range_min_km") or current_dict.get("range_min_km"))

    query = state.get("query", "")
    from src.agents.parser import normalize_text
    q_norm = normalize_text(query)
    is_open_consultation = any(k in q_norm for k in [
        "xe nao phu hop", "tu van xe", "chon xe", "nen mua xe nao", "tim xe", "mua xe gi", "goi y xe"
    ])
    # If the user asks an open consultation without giving budget or seats in this query,
    # ALWAYS route to questioner to understand their needs instead of jumping to conclusions on stale data!
    if is_open_consultation and not extracted_dict.get("budget_max_vnd") and not extracted_dict.get("seat_count"):
        return "questioner"

    # Decision matrix:
    # Need both budget and seats before recommending cars.
    # If missing either budget or seats -> questioner to collect clarification.
    if not has_budget or not has_seats:
        return "questioner"

    return "retrieval"


def route_after_questioner(state: AgentState) -> Literal["respond", "retrieval"]:
    """Route after questioning."""
    needs_clarification = state.get("needs_clarification", False)

    if needs_clarification:
        # User needs to answer a question first
        return "respond"

    # Proceed to recommendation with what we have
    return "retrieval"


def should_continue_recommend(state: AgentState) -> Literal["respond", END]:
    """After recommendation, always go to respond."""
    return "respond"


def build_graph() -> StateGraph:
    """Build the complete VinFast consultant agent graph.

    Always imports fresh from modules to pick up latest code changes.
    """
    import importlib
    import sys as _sys

    # Force-reload node modules to pick up latest code
    node_modules = [
        "src.agents.nodes.extractor_node",
        "src.agents.nodes.questioner_node",
        "src.agents.nodes.recommend_node",
        "src.agents.nodes.intent_node",
        "src.agents.nodes.respond_node",
    ]
    for mod_name in node_modules:
        if mod_name in _sys.modules:
            importlib.reload(_sys.modules[mod_name])

    # Fresh imports AFTER reload - these get the latest code
    from src.agents.nodes.extractor_node import extractor_node as _extractor_node
    from src.agents.nodes.intent_node import intent_node as _intent_node
    from src.agents.nodes.questioner_node import questioner_node as _questioner_node
    from src.agents.nodes.recommend_node import recommend_node as _recommend_node
    from src.agents.nodes.respond_node import respond_node as _respond_node

    async def classify(state):
        query = "".join(c for c in unicodedata.normalize("NFD", state.get("query", "").lower())
                        if unicodedata.category(c) != "Mn").replace("đ", "d")
        if "lai thu" in query or "test drive" in query:
            return {"intent": "test_drive", "current_state": "TEST_DRIVE"}
        if "tco" in query or "chi phi so huu" in query or "chi phi van hanh" in query:
            return {"intent": "tco", "current_state": "TCO"}
        if "de lai so" in query or "tao lead" in query:
            return {"intent": "lead", "current_state": "LEAD"}
        if "so sanh" in query or re.search(r"\bvs\b", query):
            return {"intent": "compare", "current_state": "COMPARE"}
        if any(k in query for k in ["t can m tu van", "m tu van", "may tu van", "bot tu van", "tu van xe"]):
            result = await _intent_node(state)
            result["current_state"] = "NEED_DISCOVERY"
            return result
        if "tu van vien" in query or "gap nhan vien" in query:
            if not any(k in query for k in ["khong can", "khong muon", "m tu van", "may tu van", "bot tu van"]):
                return {"intent": "consultant_handoff", "current_state": "LEAD"}
        # A named model plus a genuine spec question is a factual lookup. Phrases that
        # merely *mention* charging as a customer attribute ("co sac tai nha") must stay a
        # profile update so the extractor can capture them.
        if _looks_like_factual_qa(query):
            return {"intent": "factual_qa", "current_state": "RETRIEVAL"}
        result = await _intent_node(state)
        result["current_state"] = "COMPARE" if result.get("intent") == "compare" else "NEED_DISCOVERY"
        return result

    async def extract(state):
        result = await _extractor_node(state)
        result["current_state"] = "NEED_DISCOVERY"
        return result

    async def question(state):
        result = await _questioner_node(state)
        result["current_state"] = "NEED_DISCOVERY" if result.get("needs_clarification") else "NEED_CONFIRMATION"
        return result

    async def recommend(state):
        result = await _recommend_node(state)
        result["current_state"] = "RECOMMENDATION"
        return result

    async def respond(state):
        result = await _respond_node(state)
        if state.get("recommendations") or state.get("conflicts"):
            result["current_state"] = "EXPLANATION"
        elif state.get("intent") == "factual_qa":
            result["current_state"] = "RETRIEVAL"
        return result

    def instrument_node(name, node):
        """Wrap a node so its execution time is recorded via timing.stage()."""
        async def measured(state):
            with stage(name):
                return await node(state)
        return measured

    graph = StateGraph(AgentState)

    # === Add all nodes (using fresh references) ===
    graph.add_node("guardrails", instrument_node("guardrails", guardrails_node))
    graph.add_node("intent", instrument_node("intent", classify))
    graph.add_node("extractor", instrument_node("extractor", extract))
    graph.add_node("questioner", instrument_node("questioner", question))
    graph.add_node("confirmation", lambda state: {
        "current_state": "NEED_CONFIRMATION", "needs_clarification": True,
        "response": "Mình đã ghi nhận thay đổi. Bạn xác nhận cập nhật nhu cầu này chứ?",
    })
    # Real semantic retrieval node (uses BGE-M3 + Qdrant or BM25 fallback), wrapped for timing
    from src.agents.nodes.retrieval_node import retrieval_node as _retrieval_node
    graph.add_node("retrieval", instrument_node("retrieval", _retrieval_node))
    graph.add_node("recommend", instrument_node("recommendation", recommend))
    graph.add_node("respond", instrument_node("respond", respond))

    # === Set entry point ===
    graph.set_entry_point("guardrails")

    # === Add edges ===

    # Guardrails -> intent (always)
    graph.add_conditional_edges("guardrails", lambda state: "respond" if state.get("guardrail_blocked") else "intent")

    # Intent routing
    graph.add_conditional_edges(
        "intent",
        route_after_intent,
        {
            "extractor": "extractor",
            "respond": "respond",
        }
    )

    # Extractor routing
    graph.add_conditional_edges(
        "extractor",
        route_after_extractor,
        {
            "questioner": "questioner",
            "retrieval": "retrieval",
            "confirmation": "confirmation",
        }
    )

    # Questioner routing
    graph.add_conditional_edges(
        "questioner",
        route_after_questioner,
        {
            "respond": "respond",
            "retrieval": "retrieval",
        }
    )

    graph.add_edge("retrieval", "recommend")
    graph.add_edge("confirmation", END)

    # Recommend -> respond
    graph.add_edge("recommend", "respond")

    # Respond -> END
    graph.add_conditional_edges("respond", lambda state: "next_action" if state.get("recommendations") else "end",
                                {"next_action": "next_action", "end": END})
    graph.add_node("next_action", lambda state: {"current_state": "NEXT_ACTION"})
    graph.add_edge("next_action", END)

    return graph.compile()


async def guardrails_node(state: AgentState) -> dict:
    """Guardrails check node.

    Args:
        state: Current agent state

    Returns:
        Updated state with guardrail_blocked flag
    """
    query = state.get("query", "")
    if not query:
        return {"guardrail_blocked": False, "current_state": "START"}

    is_safe, rejection_message = check_guardrails(query)

    if not is_safe:
        return {
            "guardrail_blocked": True,
            "response": rejection_message or "Yêu cầu không được chấp nhận.",
            "current_state": "START",
        }

    return {"guardrail_blocked": False, "current_state": "START"}


# === Singleton agent instance ===
_agent = None


def get_agent():
    """Get singleton agent instance."""
    global _agent
    if _agent is None:
        _agent = build_graph()
    return _agent


# For backwards compatibility
agent = get_agent()
