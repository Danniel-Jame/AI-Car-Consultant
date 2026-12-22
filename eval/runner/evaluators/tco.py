from typing import Any

from eval.runner.evaluators.base import BaseEvaluator, CaseEvaluation
from eval.runner.schemas import ExecutionResult, GoldenCase


class TcoEvaluator(BaseEvaluator):
    """Evaluates TCO for GC-13 on v4-compatible baseline."""

    def evaluate(self, case: GoldenCase, result: ExecutionResult) -> CaseEvaluation:
        case_dict = case.model_dump()
        case_id = case.id
        failed_assertions: list[str] = []

        if result.status in ("ERROR", "TIMEOUT"):
            return CaseEvaluation(
                case_id=case_id,
                group="tco",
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

        expected_data: dict[str, Any] = {
            "expected_behavior": case_dict.get("expected_behavior"),
            "expected_next_question": case_dict.get("expected_next_question"),
        }

        actual_data: dict[str, Any] = {
            "structured_output": s,
            "response_snippet": result.final_response[:200] if result.final_response else "",
        }

        # Target: ask clarifying question when customer profile is unspecified
        question = s.get("question") or s.get("next_question")
        actual_data["question"] = question

        if not question and not any(w in text for w in ("ngân sách", "số người", "bạn có thể cho biết")):
            failed_assertions.append("Agent did not ask clarifying question for customer profile before TCO calculation")

        status = "FAIL" if failed_assertions else "PASS"

        return CaseEvaluation(
            case_id=case_id,
            group="tco",
            status=status,
            failed_assertions=failed_assertions,
            actual=actual_data,
            expected=expected_data,
            duration_seconds=result.duration_seconds,
            structured_output=result.structured_output,
            tool_calls=result.tool_calls,
        )
