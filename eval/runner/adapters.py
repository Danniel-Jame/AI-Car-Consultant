import asyncio
import json
import time
from abc import ABC, abstractmethod
from typing import Any

from eval.runner.schemas import ExecutionResult, sanitize_text


class BaseAgentAdapter(ABC):
    """Abstract interface for communicating with the Agent under test."""

    @abstractmethod
    async def invoke(
        self,
        case_id: str,
        category: str,
        user_message: str,
        page_context: dict[str, Any] | None = None,
        conversation_state: dict[str, Any] | None = None,
        timeout_seconds: float = 30.0,
    ) -> ExecutionResult:
        """Execute a single test case against the agent and return normalized results."""
        pass


class DirectAgentAdapter(BaseAgentAdapter):
    """Invokes the LangGraph Agent graph directly without mocking."""

    def __init__(self):
        # Lazy import to ensure app environment is set
        from src.agents.graph import agent
        self.agent = agent

    async def invoke(
        self,
        case_id: str,
        category: str,
        user_message: str,
        page_context: dict[str, Any] | None = None,
        conversation_state: dict[str, Any] | None = None,
        timeout_seconds: float = 30.0,
    ) -> ExecutionResult:
        start_time = time.perf_counter()

        # Build initial AgentState adhering to src/agents/state.py
        state_input: dict[str, Any] = {
            "query": user_message,
        }

        if page_context is not None:
            # Both string representation and structured object
            state_input["context"] = json.dumps(page_context, ensure_ascii=False)
            state_input["page_context"] = page_context

        if conversation_state is not None:
            state_input["conversation_state"] = conversation_state
            # Merge into metadata dictionary if available
            existing_meta = state_input.get("metadata") or {}
            state_input["metadata"] = {**existing_meta, **conversation_state}

        try:
            result = await asyncio.wait_for(
                self.agent.ainvoke(state_input),
                timeout=timeout_seconds,
            )
            duration = time.perf_counter() - start_time

            # Capture outputs
            final_response = str(result.get("response", "")) if result else ""
            error_msg = result.get("error") if isinstance(result, dict) else None

            # Capture structured output from state
            structured: dict[str, Any] = {}
            if isinstance(result, dict):
                for k, v in result.items():
                    if k not in ("query", "response", "error") and v is not None:
                        structured[k] = v

            # Capture tool calls if present in state or messages
            tool_calls = []
            if isinstance(result, dict):
                if "tool_calls" in result and isinstance(result["tool_calls"], list):
                    tool_calls.extend(result["tool_calls"])
                # Also check messages for tool_calls attribute/key
                messages = result.get("messages", [])
                for msg in messages:
                    if hasattr(msg, "tool_calls") and msg.tool_calls:
                        tool_calls.extend(msg.tool_calls)
                    elif isinstance(msg, dict) and msg.get("tool_calls"):
                        tool_calls.extend(msg["tool_calls"])

            status = "ERROR" if error_msg else "OK"

            return ExecutionResult(
                case_id=case_id,
                category=category,
                user_message=user_message,
                final_response=sanitize_text(final_response),
                structured_output=structured,
                tool_calls=tool_calls,
                error=sanitize_text(str(error_msg)) if error_msg else None,
                duration_seconds=round(duration, 3),
                status=status,
            )

        except asyncio.TimeoutError:
            duration = time.perf_counter() - start_time
            return ExecutionResult(
                case_id=case_id,
                category=category,
                user_message=user_message,
                error=f"Timeout after {timeout_seconds} seconds",
                duration_seconds=round(duration, 3),
                status="TIMEOUT",
            )
        except Exception as exc:
            duration = time.perf_counter() - start_time
            return ExecutionResult(
                case_id=case_id,
                category=category,
                user_message=user_message,
                error=sanitize_text(f"{type(exc).__name__}: {str(exc)}"),
                duration_seconds=round(duration, 3),
                status="ERROR",
            )


class ApiClientAdapter(BaseAgentAdapter):
    """Invokes the Agent via the FastAPI /api/v1/chat endpoint without mocking."""

    def __init__(self):
        from httpx import ASGITransport, AsyncClient
        from src.main import app

        self.transport = ASGITransport(app=app)
        self.base_url = "http://test"

    async def invoke(
        self,
        case_id: str,
        category: str,
        user_message: str,
        page_context: dict[str, Any] | None = None,
        conversation_state: dict[str, Any] | None = None,
        timeout_seconds: float = 30.0,
    ) -> ExecutionResult:
        from httpx import AsyncClient

        start_time = time.perf_counter()
        payload = {"message": user_message}

        try:
            async with AsyncClient(transport=self.transport, base_url=self.base_url, timeout=timeout_seconds) as client:
                res = await client.post("/api/v1/chat", json=payload)

            duration = time.perf_counter() - start_time

            if res.status_code != 200:
                return ExecutionResult(
                    case_id=case_id,
                    category=category,
                    user_message=user_message,
                    error=sanitize_text(f"HTTP {res.status_code}: {res.text}"),
                    duration_seconds=round(duration, 3),
                    status="ERROR",
                )

            data = res.json()
            final_response = data.get("response", "")
            analysis = data.get("analysis", "")

            structured = {}
            if analysis:
                structured["analysis"] = analysis

            return ExecutionResult(
                case_id=case_id,
                category=category,
                user_message=user_message,
                final_response=sanitize_text(final_response),
                structured_output=structured,
                tool_calls=[],
                error=None,
                duration_seconds=round(duration, 3),
                status="OK",
            )

        except asyncio.TimeoutError:
            duration = time.perf_counter() - start_time
            return ExecutionResult(
                case_id=case_id,
                category=category,
                user_message=user_message,
                error=f"Timeout after {timeout_seconds} seconds",
                duration_seconds=round(duration, 3),
                status="TIMEOUT",
            )
        except Exception as exc:
            duration = time.perf_counter() - start_time
            return ExecutionResult(
                case_id=case_id,
                category=category,
                user_message=user_message,
                error=sanitize_text(f"{type(exc).__name__}: {str(exc)}"),
                duration_seconds=round(duration, 3),
                status="ERROR",
            )
