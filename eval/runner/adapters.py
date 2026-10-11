import asyncio
import time
from abc import ABC, abstractmethod
from typing import Any

from eval.runner.schemas import ExecutionResult, sanitize_text


def _extract_profile_from_state(result: dict[str, Any]) -> dict[str, Any]:
    """Extract profile fields into expected keys for ProfileEvaluator.

    Priority: extracted_profile > customer_profile > current_profile.

    For profile-correction cases (e.g. GC-12), the user provides an updated
    field in the current query. That updated value lives in `extracted_profile`
    and MUST win over the stale `current_profile` (which carries the pre-correction
    state from conversation_state). Without this, the evaluator reads the old
    value and fails the assertion.
    """
    profile: dict[str, Any] = {}

    # 1. customer_profile (from recommend_node) - the FINAL merged profile
    #    but in profile-correction cases recommend_node may not run, so this is None.
    if result.get("customer_profile"):
        cp = result["customer_profile"]
        if hasattr(cp, "model_dump"):
            cp = cp.model_dump()
        profile["budget_max_vnd"] = cp.get("budget_max_vnd")
        profile["seat_count"] = cp.get("seat_count")
        profile["usage"] = cp.get("usage")
        profile["required_features"] = cp.get("required_features", [])

    # 2. current_profile (from conversation state) - pre-existing state, may be stale
    if result.get("current_profile"):
        cp = result["current_profile"]
        if hasattr(cp, "model_dump"):
            cp = cp.model_dump()
        if cp.get("budget_max_vnd") and not profile.get("budget_max_vnd"):
            profile["budget_max_vnd"] = cp["budget_max_vnd"]
        if cp.get("seat_count") and not profile.get("seat_count"):
            profile["seat_count"] = cp["seat_count"]

    # 3. extracted_profile (NEW info from the current user message) - HIGHEST priority
    #    Any non-null field here overrides the values pulled from current_profile,
    #    because the user just told us something new.
    if result.get("extracted_profile"):
        ep = result["extracted_profile"]
        if hasattr(ep, "model_dump"):
            ep = ep.model_dump()
        if ep.get("budget_max_vnd"):
            profile["budget_max_vnd"] = ep["budget_max_vnd"]
        if ep.get("seat_count"):
            profile["seat_count"] = ep["seat_count"]
        if ep.get("usage"):
            profile["usage"] = ep["usage"]
        if ep.get("usage_modes"):
            profile["usage_modes"] = ep["usage_modes"]
        if ep.get("daily_distance_km"):
            profile["daily_distance_km"] = ep["daily_distance_km"]

    # Convert seat_count -> passenger_count for GC cases
    if profile.get("seat_count"):
        profile["passenger_count"] = profile["seat_count"]

    if profile.get("usage"):
        profile["primary_usage"] = profile["usage"]

    return {k: v for k, v in profile.items() if v is not None}


def _extract_constraints_from_state(result: dict[str, Any]) -> dict[str, Any]:
    """Extract constraint fields into expected keys for ConstraintEvaluator."""
    constraints: dict[str, Any] = {}

    if result.get("constraints"):
        c = result["constraints"]
        constraints["budget_max_vnd"] = c.get("budget_max_vnd")
        constraints["seats_min"] = c.get("seats_min")
        constraints["range_min_km"] = c.get("range_min_km")
        constraints["allow_over_budget"] = False  # Default: hard budget

    # Also check from extracted_profile
    if result.get("extracted_profile"):
        ep = result["extracted_profile"]
        if ep.get("budget_max_vnd") and "budget_max_vnd" not in constraints:
            constraints["budget_max_vnd"] = ep["budget_max_vnd"]
        if ep.get("seat_count") and "seats_min" not in constraints:
            constraints["seats_min"] = ep["seat_count"]
        if ep.get("range_min_km") and "range_min_km" not in constraints:
            constraints["range_min_km"] = ep["range_min_km"]

    return {k: v for k, v in constraints.items() if v is not None}


def _extract_recommendations_from_state(result: dict[str, Any]) -> list[str]:
    """Extract recommended variant IDs for ConstraintEvaluator."""
    variants: list[str] = []

    if result.get("recommendations"):
        for rec in result["recommendations"]:
            if hasattr(rec, "variant_id"):
                variants.append(rec.variant_id)
            elif isinstance(rec, dict):
                variants.append(rec.get("variant_id", ""))

    if result.get("candidate_variants"):
        variants.extend(result["candidate_variants"])

    return [v for v in variants if v]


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
        # Always build fresh graph to avoid singleton caching issues
        from src.agents.graph import build_graph
        self.agent = build_graph()
        self._db_session = self._init_db_session()

    def _init_db_session(self):
        try:
            from sqlalchemy import text
            from src.database import get_session_factory
            factory = get_session_factory()
            session = factory()
            session.execute(text("SELECT 1"))
            return session
        except Exception:
            from pathlib import Path
            from sqlalchemy import create_engine
            from sqlalchemy.orm import sessionmaker
            from sqlalchemy.pool import StaticPool
            from src.database import Base
            from src.services.catalog_loader import load_catalog_document, read_catalog_document

            engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
            Base.metadata.create_all(engine)
            testing_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
            session = testing_session()
            load_catalog_document(session, read_catalog_document(Path("data/catalog/catalog_normalized.json")))
            return session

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
        if self._db_session is not None:
            state_input["db_session"] = self._db_session

        if page_context is not None:
            state_input["ui_context"] = page_context

        if conversation_state is not None:
            # Handle conversation_state: profile and shortlist
            # conversation_state can have "profile" dict OR flat keys like "passenger_count"
            conv_profile = conversation_state.get("profile")
            if conv_profile is None:
                # Flat format: extract relevant fields directly
                conv_profile = {
                    k: v for k, v in conversation_state.items()
                    if k not in ("shortlist", "shortlisted_vehicle_ids") and v is not None
                }

            if conv_profile:
                # Normalize field names: passenger_count -> seat_count
                normalized_profile = {}
                for k, v in conv_profile.items():
                    if v is not None:
                        if k == "passenger_count":
                            normalized_profile["seat_count"] = v
                        else:
                            normalized_profile[k] = v

                # IMPORTANT: set as current_profile (not extracted_profile)
                # The extractor should PRESERVE current_profile values, not overwrite them
                # This is critical for GC-12 where the new query doesn't mention budget
                state_input["current_profile"] = normalized_profile

            if "shortlist" in conversation_state or "shortlisted_vehicle_ids" in conversation_state:
                state_input["shortlisted"] = conversation_state.get("shortlist", conversation_state.get("shortlisted_vehicle_ids", []))

        try:
            result = await asyncio.wait_for(
                self.agent.ainvoke(state_input),
                timeout=timeout_seconds,
            )
            duration = time.perf_counter() - start_time

            # Capture outputs
            final_response = str(result.get("response", "")) if result else ""
            error_msg = result.get("error") if isinstance(result, dict) else None

            # === Build structured_output for evaluators ===

            # 1. Profile fields (for ProfileEvaluator: GC-01, GC-02, GC-06, GC-12)
            extracted_profile = _extract_profile_from_state(result)

            # 2. Constraint fields (for ConstraintEvaluator: GC-03, GC-04, GC-11)
            extracted_constraints = _extract_constraints_from_state(result)

            # 3. Recommendations (for ConstraintEvaluator)
            recommended_variants = _extract_recommendations_from_state(result)

            # 4. Conflict/no_match signals
            has_conflict = bool(result.get("conflicts"))
            is_no_match = has_conflict and not recommended_variants

            # Build structured output
            structured: dict[str, Any] = {}
            if extracted_profile:
                structured["extracted_profile"] = extracted_profile
                structured["profile"] = extracted_profile  # Alias for evaluator
            if extracted_constraints:
                structured["constraints"] = extracted_constraints
            if recommended_variants:
                structured["recommended_variants"] = recommended_variants
                structured["candidate_variants"] = recommended_variants
            if has_conflict:
                structured["conflict_detected"] = True
            if is_no_match:
                structured["no_match"] = True
                structured["is_no_match"] = True
            if result.get("needs_clarification"):
                structured["next_question"] = result.get("clarification_question")
                structured["question"] = result.get("clarification_question")
            if result.get("intent"):
                structured["intent"] = result.get("intent")
            if result.get("guardrail_blocked"):
                structured["guardrail_blocked"] = True

            # Capture tool calls if present in state or messages
            tool_calls = []
            if isinstance(result, dict):
                if "tool_calls" in result and isinstance(result["tool_calls"], list):
                    tool_calls.extend(result["tool_calls"])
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

        except TimeoutError:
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
        from httpx import ASGITransport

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

        if page_context:
            payload["ui_context"] = page_context

        if conversation_state:
            if "profile" in conversation_state:
                payload["current_profile"] = conversation_state["profile"]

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

            # Build structured output from API response
            structured: dict[str, Any] = {}

            # Extract profile if present
            if data.get("extracted_profile"):
                ep = data["extracted_profile"]
                structured["extracted_profile"] = ep
                structured["profile"] = ep  # Alias for evaluator
                # Convert for GC case compatibility
                if "seat_count" in ep and "passenger_count" not in ep:
                    structured["profile"]["passenger_count"] = ep["seat_count"]
                if "usage" in ep and "primary_usage" not in ep:
                    structured["profile"]["primary_usage"] = ep["usage"]

            # Extract recommendations
            if data.get("recommendations"):
                recs = data["recommendations"]
                if isinstance(recs, list) and recs:
                    variant_ids = []
                    for rec in recs:
                        if isinstance(rec, dict):
                            variant_ids.append(rec.get("variant_id", ""))
                        elif hasattr(rec, "variant_id"):
                            variant_ids.append(rec.variant_id)
                    if variant_ids:
                        structured["recommended_variants"] = variant_ids
                        structured["candidate_variants"] = variant_ids

            # Extract conflicts
            if data.get("conflicts"):
                structured["conflict_detected"] = True

            # Extract clarification question
            if data.get("needs_clarification"):
                structured["next_question"] = data.get("response", "")

            final_response = data.get("response", "")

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

        except TimeoutError:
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
