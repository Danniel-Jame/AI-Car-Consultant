"""Semantic regression tests for the respond_node merge fix.

Covers the hidden main/stran conflict: stran's unconditional
``return {"response": grounded_answer(...)}`` shadowed main's
clarification/source appends and every downstream fallback in
_handle_compare and _handle_factual_qa.

Only the external LLM is mocked (already auto-mocked by conftest, or
forced to raise here); grounded_answer/is_grounded_fallback are stubbed
per-scenario to deterministically drive the BRANCH logic under test.
"""

import ast
from pathlib import Path
from unittest.mock import patch

import pytest

from src.agents.nodes import respond_node
from src.agents.nodes.respond_node import _handle_compare, _handle_factual_qa

GROUNDED = "Dung lượng pin: VF6 ECO: 59.6 kWh (đã xác minh; https://vinfastauto.com)"
FALLBACK_MARKER = "Dạ em chưa xác định được phiên bản xe trong câu hỏi."


def _state(query: str) -> dict:
    return {"query": query, "history": [], "db_session": None}


def _grounded_hit():
    return (
        patch.object(respond_node, "grounded_answer", return_value=GROUNDED),
        patch.object(respond_node, "is_grounded_fallback", return_value=False),
    )


def _grounded_miss():
    return (
        patch.object(respond_node, "grounded_answer", return_value=FALLBACK_MARKER),
        patch.object(respond_node, "is_grounded_fallback", return_value=True),
    )


def _llm_down():
    return patch.object(respond_node, "get_llm", side_effect=RuntimeError("llm offline"))


@pytest.mark.asyncio
async def test_compare_insufficient_context_reaches_clarification():
    """CASE A: no models + grounded miss + LLM down → clarification fallback.

    The old faulty code returned the fallback marker directly, shadowing
    this branch.
    """
    g, f = _grounded_miss()
    with g, f, _llm_down():
        result = await _handle_compare(_state("So sánh xe nào tốt?"))
    assert set(result) == {"response"}
    assert "2 dòng xe nào" in result["response"]
    assert FALLBACK_MARKER not in result["response"]


@pytest.mark.asyncio
async def test_compare_sufficient_context_builds_table_without_clarification():
    """CASE B: two named models → comparison table, no needless prompt."""
    g, f = _grounded_miss()
    with g, f:
        result = await _handle_compare(_state("So sánh VF 6 và VF 7"))
    assert "VF 6" in result["response"] and "VF 7" in result["response"]
    assert "đang muốn so sánh chi tiết giữa 2 dòng xe nào" not in result["response"]


@pytest.mark.asyncio
async def test_compare_grounded_final_response_single_return():
    """CASE C/D: grounded hit → evidence + clarification, generated once."""
    g, f = _grounded_hit()
    with g, f, patch.object(respond_node, "get_llm") as llm:
        result = await _handle_compare(_state("So sánh VF 6 và VF 7"))
    assert set(result) == {"response"}
    assert result["response"].startswith(GROUNDED)
    assert "ngân sách" in result["response"]
    assert result["response"].count(GROUNDED) == 1
    llm.assert_not_called()


@pytest.mark.asyncio
async def test_factual_grounded_keeps_reference_and_safety():
    """CASE C: grounded hit → evidence + official ref + clarification, once."""
    g, f = _grounded_hit()
    with g, f, patch.object(respond_node, "get_llm") as llm:
        result = await _handle_factual_qa(_state("Pin VF 6 ECO bao nhiêu?"))
    assert set(result) == {"response"}
    assert result["response"].startswith(GROUNDED)
    assert "vinfastauto.com" in result["response"]
    assert "ngân sách" in result["response"]
    assert result["response"].count(GROUNDED) == 1
    llm.assert_not_called()


@pytest.mark.asyncio
async def test_factual_instant_answer_without_llm():
    """Charging-station query → instant expert answer, no LLM call."""
    g, f = _grounded_miss()
    with g, f, patch.object(respond_node, "get_llm") as llm:
        result = await _handle_factual_qa(_state("Trạm sạc ở đâu?"))
    assert "63" in result["response"] and "V-GREEN" in result["response"]
    llm.assert_not_called()


@pytest.mark.asyncio
async def test_factual_unknown_not_fabricated():
    """CASE D: unknown query + grounded miss + LLM down → generic fallback
    with no invented variant specs."""
    g, f = _grounded_miss()
    with g, f, _llm_down():
        result = await _handle_factual_qa(_state("Xe có màu hồng không?"))
    assert FALLBACK_MARKER not in result["response"]
    assert "kWh" not in result["response"]
    assert "vf9_eco" not in result["response"].lower()


def test_no_unconditional_return_shadows_logic():
    """CASE E: static invariant — no bare top-level return may precede
    further statements in the two fixed handlers."""
    tree = ast.parse(Path("src/agents/nodes/respond_node.py").read_text(encoding="utf-8"))
    funcs = {n.name: n for n in ast.walk(tree) if isinstance(n, ast.AsyncFunctionDef)}
    for name in ("_handle_compare", "_handle_factual_qa"):
        stmts = [
            s
            for s in funcs[name].body
            if not (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant))
        ]
        for i, stmt in enumerate(stmts):
            if isinstance(stmt, ast.Return) and i < len(stmts) - 1:
                raise AssertionError(f"{name}: unconditional return shadows {len(stmts) - i - 1} statement(s)")
