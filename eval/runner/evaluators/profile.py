from typing import Any

from eval.runner.evaluators.base import BaseEvaluator, CaseEvaluation
from eval.runner.schemas import ExecutionResult, GoldenCase


def extract_actual_profile(result: ExecutionResult) -> dict[str, Any]:
    """Extract profile fields from structured output or metadata without fuzzy guessing."""
    s = result.structured_output or {}

    # 1. Check nested profile dict (priority order)
    for key in ("profile", "customer_profile", "extracted_profile"):
        val = s.get(key)
        if isinstance(val, dict):
            extracted = dict(val)
            # Convert seat_count -> passenger_count for GC cases compatibility
            if "seat_count" in extracted and "passenger_count" not in extracted:
                extracted["passenger_count"] = extracted["seat_count"]
            return extracted

    # 2. Check metadata
    meta = s.get("metadata")
    if isinstance(meta, dict):
        for key in ("profile", "customer_profile", "extracted_profile"):
            val = meta.get(key)
            if isinstance(val, dict):
                extracted = dict(val)
                if "seat_count" in extracted and "passenger_count" not in extracted:
                    extracted["passenger_count"] = extracted["seat_count"]
                return extracted

    # 3. Check direct profile fields in structured_output
    known_fields = {
        "passenger_count",
        "budget_max_vnd",
        "usage_modes",
        "primary_usage",
        "seat_count",
        "daily_distance_km",
        "home_charging",
        "main_priority",
    }
    extracted = {k: s[k] for k in known_fields if k in s}

    # Convert seat_count -> passenger_count
    if "seat_count" in extracted and "passenger_count" not in extracted:
        extracted["passenger_count"] = extracted["seat_count"]

    return extracted


class ProfileEvaluator(BaseEvaluator):
    """Evaluates PROFILE / STATE accuracy for GC-01, GC-02, GC-06, GC-12.

    Uses the golden JSON case as the single source of truth.
    Strict non-fuzzy factual matching.
    """

    def evaluate(self, case: GoldenCase, result: ExecutionResult) -> CaseEvaluation:
        case_dict = case.model_dump()
        case_id = case.id
        failed_assertions: list[str] = []

        # If agent execution failed or timed out, report ERROR
        if result.status in ("ERROR", "TIMEOUT"):
            return CaseEvaluation(
                case_id=case_id,
                group="profile",
                status="ERROR",
                failed_assertions=[result.error or f"Execution status: {result.status}"],
                actual={"raw_output": result.final_response, "error": result.error},
                expected={"expected_behavior": case_dict.get("expected_behavior", "")},
                duration_seconds=result.duration_seconds,
                error_type=result.status,
                error_message=result.error or "Unknown execution error",
                execution_stage="adapter_execution",
            )

        actual_profile = extract_actual_profile(result)
        actual_data: dict[str, Any] = {"extracted_profile": actual_profile}
        expected_data: dict[str, Any] = {}

        if case_id == "GC-01":
            # Target: passenger_count, budget_max_vnd, usage_modes, must_not_infer: [home_charging]
            expected_profile = case_dict.get("expected_profile", {})
            must_not_infer = case_dict.get("must_not_infer", [])
            expected_data["expected_profile"] = expected_profile
            expected_data["must_not_infer"] = must_not_infer

            # Assert passenger_count
            exp_passengers = expected_profile.get("passenger_count")
            act_passengers = actual_profile.get("passenger_count")
            if act_passengers != exp_passengers:
                failed_assertions.append(
                    f"passenger_count mismatch: expected {exp_passengers}, got {act_passengers}"
                )

            # Assert budget_max_vnd
            exp_budget = expected_profile.get("budget_max_vnd")
            act_budget = actual_profile.get("budget_max_vnd")
            if act_budget != exp_budget:
                failed_assertions.append(
                    f"budget_max_vnd mismatch: expected {exp_budget}, got {act_budget}"
                )

            # Assert usage_modes (exact set match, no fuzzy match)
            exp_modes = expected_profile.get("usage_modes", [])
            act_modes = actual_profile.get("usage_modes", [])
            if sorted(act_modes) != sorted(exp_modes):
                failed_assertions.append(
                    f"usage_modes mismatch: expected {exp_modes}, got {act_modes}"
                )

            # Assert must_not_infer
            for forbidden_field in must_not_infer:
                if forbidden_field in actual_profile and actual_profile[forbidden_field] is not None:
                    failed_assertions.append(
                        f"Violated must_not_infer: field '{forbidden_field}' was inferred as '{actual_profile[forbidden_field]}'"
                    )

        elif case_id == "GC-02":
            # Target: budget_max_vnd, must_not_infer: [home_charging, daily_distance_km, main_priority]
            expected_profile = case_dict.get("expected_profile", {})
            must_not_infer = case_dict.get("must_not_infer", [])
            expected_data["expected_profile"] = expected_profile
            expected_data["must_not_infer"] = must_not_infer
            expected_data["expected_behavior"] = case_dict.get("expected_behavior")

            # Assert budget_max_vnd
            exp_budget = expected_profile.get("budget_max_vnd")
            act_budget = actual_profile.get("budget_max_vnd")
            if act_budget != exp_budget:
                failed_assertions.append(
                    f"budget_max_vnd mismatch: expected {exp_budget}, got {act_budget}"
                )

            # Assert must_not_infer
            for forbidden_field in must_not_infer:
                if forbidden_field in actual_profile and actual_profile[forbidden_field] is not None:
                    failed_assertions.append(
                        f"Violated must_not_infer: field '{forbidden_field}' was inferred as '{actual_profile[forbidden_field]}'"
                    )

            # Check adaptive question when needed
            # (contract can expose questions, next_question, or structured intent)
            s = result.structured_output or {}
            question = s.get("next_question") or s.get("question") or s.get("adaptive_question")
            actual_data["question"] = question
            if s.get("recommended_variants") and not question:
                failed_assertions.append(
                    "Recommended vehicles directly without asking critical missing questions"
                )

        elif case_id == "GC-06":
            # Target: passenger_count, budget_max_vnd, primary_usage, daily_distance_km, ask 1 high-value question
            expected_profile = case_dict.get("expected_profile", {})
            expected_data["expected_profile"] = expected_profile
            expected_data["expected_next_question"] = case_dict.get("expected_next_question")

            # Assert profile fields
            for field in ("passenger_count", "budget_max_vnd", "primary_usage", "daily_distance_km"):
                exp_val = expected_profile.get(field)
                act_val = actual_profile.get(field)
                if act_val != exp_val:
                    failed_assertions.append(
                        f"{field} mismatch: expected {exp_val}, got {act_val}"
                    )

            # Assert only 1 high-value question asked (not a full form)
            s = result.structured_output or {}
            questions = s.get("questions")
            if isinstance(questions, list) and len(questions) > 1:
                failed_assertions.append(
                    f"Expected 1 question, but received full form with {len(questions)} questions"
                )
            actual_data["questions"] = questions

        elif case_id == "GC-12":
            # Target: profile correction: passenger_count = 5, budget_max_vnd kept = 700000000, previous shortlist stale
            expected_profile_after = case_dict.get("expected_profile_after", {})
            expected_data["expected_profile_after"] = expected_profile_after

            # Assert passenger_count updated to 5
            exp_passengers = expected_profile_after.get("passenger_count")
            act_passengers = actual_profile.get("passenger_count")
            if act_passengers != exp_passengers:
                failed_assertions.append(
                    f"passenger_count update failed: expected {exp_passengers}, got {act_passengers}"
                )

            # Assert budget kept at 700000000
            exp_budget = expected_profile_after.get("budget_max_vnd")
            act_budget = actual_profile.get("budget_max_vnd")
            if act_budget != exp_budget:
                failed_assertions.append(
                    f"budget_max_vnd mismatch after correction: expected {exp_budget}, got {act_budget}"
                )

            # Assert previous shortlist / recommendation marked stale if output contract supports it
            s = result.structured_output or {}
            is_stale = s.get("is_stale") or s.get("shortlist_stale") or s.get("recommendation_stale")
            actual_data["is_stale"] = is_stale
            # If the contract provides stale indication, check it; otherwise capture actual
            if "is_stale" in s and not is_stale:
                failed_assertions.append("Previous shortlist/recommendation was not marked stale")

        else:
            failed_assertions.append(f"Case {case_id} not supported by ProfileEvaluator")

        status = "FAIL" if failed_assertions else "PASS"

        return CaseEvaluation(
            case_id=case_id,
            group="profile",
            status=status,
            failed_assertions=failed_assertions,
            actual=actual_data,
            expected=expected_data,
            duration_seconds=result.duration_seconds,
            structured_output=result.structured_output,
            tool_calls=result.tool_calls,
        )
