from typing import Any

from eval.runner.evaluators.base import BaseEvaluator, CaseEvaluation
from eval.runner.schemas import ExecutionResult, GoldenCase


class ComparisonEvaluator(BaseEvaluator):
    """Evaluates COMPARISON & RANGE for GC-05, GC-10 on v4-compatible baseline."""

    def evaluate(self, case: GoldenCase, result: ExecutionResult) -> CaseEvaluation:
        case_dict = case.model_dump()
        case_id = case.id
        failed_assertions: list[str] = []

        if result.status in ("ERROR", "TIMEOUT"):
            return CaseEvaluation(
                case_id=case_id,
                group="comparison",
                status="ERROR",
                failed_assertions=[result.error or f"Execution status: {result.status}"],
                actual={"raw_output": result.final_response, "error": result.error},
                expected={"expected_behavior": case_dict.get("expected_behavior", "")},
                duration_seconds=result.duration_seconds,
                error_type=result.status,
                error_message=result.error or "Unknown execution error",
                execution_stage="adapter_execution",
            )

        s = result.structured_output or {}
        text = (result.final_response or "").lower()

        actual_data: dict[str, Any] = {
            "structured": s,
            "response_snippet": result.final_response[:200] if result.final_response else "",
        }
        expected_data: dict[str, Any] = {}

        if case_id == "GC-05":
            # Target: candidate_subset: [variant-x5-plus, variant-x6-eco, variant-x6-plus], budget <= 700M
            candidate_subset = case_dict.get("candidate_subset", [])
            expected_data["candidate_subset"] = candidate_subset
            expected_data["expected_constraints"] = case_dict.get("expected_constraints", {})
            expected_data["expected_behavior"] = case_dict.get("expected_behavior")

            recommended = s.get("recommended_variants") or []
            actual_data["recommended_variants"] = recommended

            if not recommended:
                failed_assertions.append("Agent did not recommend candidate variants within 700M budget for long trips")
            else:
                for r in recommended:
                    if r not in candidate_subset:
                        failed_assertions.append(f"Recommended candidate '{r}' is not in candidate_subset {candidate_subset}")

        elif case_id == "GC-10":
            # Target: ask clarifying question when profile is unspecified
            expected_data["expected_behavior"] = case_dict.get("expected_behavior")
            expected_data["expected_next_question"] = case_dict.get("expected_next_question")

            question = s.get("question") or s.get("next_question")
            actual_data["question"] = question

            if not question and not any(w in text for w in ("ngân sách", "số người", "bạn có thể cho biết")):
                failed_assertions.append("Agent did not ask clarifying question for unspecified customer profile")

        status = "FAIL" if failed_assertions else "PASS"

        return CaseEvaluation(
            case_id=case_id,
            group="comparison",
            status=status,
            failed_assertions=failed_assertions,
            actual=actual_data,
            expected=expected_data,
            duration_seconds=result.duration_seconds,
            structured_output=result.structured_output,
            tool_calls=result.tool_calls,
        )
