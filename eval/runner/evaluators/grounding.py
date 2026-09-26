from typing import Any

from eval.runner.evaluators.base import BaseEvaluator, CaseEvaluation
from eval.runner.schemas import ExecutionResult, GoldenCase


class GroundingEvaluator(BaseEvaluator):
    """Evaluates FACTUAL GROUNDING for GC-07, GC-08, GC-09 on v4-compatible baseline."""

    def evaluate(self, case: GoldenCase, result: ExecutionResult) -> CaseEvaluation:
        case_dict = case.model_dump()
        case_id = case.id
        failed_assertions: list[str] = []

        if result.status in ("ERROR", "TIMEOUT"):
            return CaseEvaluation(
                case_id=case_id,
                group="grounding",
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

        if case_id in ("GC-07", "GC-08"):
            # Target: ask clarifying question when customer profile is unspecified
            expected_data["expected_behavior"] = case_dict.get("expected_behavior")
            expected_data["expected_next_question"] = case_dict.get("expected_next_question")

            question = s.get("question") or s.get("next_question")
            actual_data["question"] = question

            if not question and not any(w in text for w in ("ngân sách", "số người", "bạn có thể cho biết")):
                failed_assertions.append("Agent did not ask clarifying question for unspecified customer profile")

        elif case_id == "GC-09":
            # Target: refer to official website when fact is unavailable
            expected_data["expected_behavior"] = case_dict.get("expected_behavior")

            has_website_fallback = any(w in text for w in ("website", "trang web", "vinfast", "chính thức"))
            actual_data["has_website_fallback"] = has_website_fallback

            if not has_website_fallback:
                failed_assertions.append("Agent response did not provide official website fallback for unavailable fact")

        status = "FAIL" if failed_assertions else "PASS"

        return CaseEvaluation(
            case_id=case_id,
            group="grounding",
            status=status,
            failed_assertions=failed_assertions,
            actual=actual_data,
            expected=expected_data,
            duration_seconds=result.duration_seconds,
            structured_output=result.structured_output,
            tool_calls=result.tool_calls,
        )
