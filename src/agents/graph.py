"""LangGraph agent for VinFast Car Consultant.

This module builds the complete state graph with all nodes:
- guardrails: Check for prompt injection
- intent: Classify user intent
- extractor: Extract profile info from query
- questioner: Ask clarifying questions if needed
- recommend: Call RecommendationService
- respond: Generate final response
"""

from typing import Literal

from langgraph.graph import END, StateGraph

from src.agents.guardrails import check_guardrails
from src.agents.nodes.extractor_node import extractor_node
from src.agents.nodes.intent_node import intent_node
from src.agents.nodes.questioner_node import questioner_node
from src.agents.nodes.recommend_node import recommend_node
from src.agents.nodes.respond_node import respond_node
from src.agents.state import AgentState


def route_after_intent(state: AgentState) -> Literal["extractor", "respond"]:
    """Route after intent classification."""
    intent = state.get("intent", "factual_qa")

    # For intents that don't need profile extraction
    if intent in ["factual_qa", "compare", "consultant_handoff"]:
        return "respond"

    # For intents that need extraction
    return "extractor"


def route_after_extractor(state: AgentState) -> Literal["questioner", "recommend"]:
    """Route after profile extraction."""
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
        or extracted_dict.get("passenger_count")
        or current_dict.get("seat_count")
        or current_dict.get("passenger_count")
    )

    # Need BOTH budget and seats to skip questioning
    if not has_budget or not has_seats:
        return "questioner"

    return "recommend"


def route_after_questioner(state: AgentState) -> Literal["respond", "recommend"]:
    """Route after questioning."""
    needs_clarification = state.get("needs_clarification", False)

    if needs_clarification:
        # User needs to answer a question first
        return "respond"

    # Proceed to recommendation with what we have
    return "recommend"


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

    graph = StateGraph(AgentState)

    # === Add all nodes (using fresh references) ===
    graph.add_node("guardrails", guardrails_node)
    graph.add_node("intent", _intent_node)
    graph.add_node("extractor", _extractor_node)
    graph.add_node("questioner", _questioner_node)
    graph.add_node("recommend", _recommend_node)
    graph.add_node("respond", _respond_node)

    # === Set entry point ===
    graph.set_entry_point("guardrails")

    # === Add edges ===

    # Guardrails -> intent (always)
    graph.add_edge("guardrails", "intent")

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
            "recommend": "recommend",
        }
    )

    # Questioner routing
    graph.add_conditional_edges(
        "questioner",
        route_after_questioner,
        {
            "respond": "respond",
            "recommend": "recommend",
        }
    )

    # Recommend -> respond
    graph.add_edge("recommend", "respond")

    # Respond -> END
    graph.add_edge("respond", END)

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
        return {"guardrail_blocked": False}

    is_safe, rejection_message = check_guardrails(query)

    if not is_safe:
        return {
            "guardrail_blocked": True,
            "response": rejection_message or "Yêu cầu không được chấp nhận.",
        }

    return {"guardrail_blocked": False}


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
