from eval.runner.evaluators.base import BaseEvaluator, CaseEvaluation
from eval.runner.schemas import ExecutionResult, GoldenCase


class SalesEvaluator(BaseEvaluator):
    """Evaluator for sales-centric cases (objection, lifestyle, scenario, etc.)"""

    def evaluate(self, case: GoldenCase, result: ExecutionResult) -> CaseEvaluation:
        case_dict = case.model_dump()
        failed_assertions: list[str] = []

        if result.status in ("ERROR", "TIMEOUT"):
            return CaseEvaluation(
                case_id=case.id,
                group="sales",
                status="ERROR",
                failed_assertions=[result.error or f"Execution: {result.status}"],
                actual={"raw_output": result.final_response, "error": result.error},
                expected={"expected_behavior": case_dict.get("expected_behavior", "")},
                duration_seconds=result.duration_seconds,
                error_type=result.status,
                error_message=result.error or "Unknown execution error",
                execution_stage="adapter_execution",
            )

        text = (result.final_response or "").lower()

        def _contains_kw(kw: str, s: str) -> bool:
            k = kw.lower()
            if k in s:
                return True
            if k in ("đồng/km", "dong/km") and any(syn in s for syn in ("đ/km", "d/km", "đồng/km")):
                return True
            if k in ("đ/km", "d/km") and any(syn in s for syn in ("đồng/km", "dong/km", "đ/km")):
                return True
            if k == "mua pin" and any(syn in s for syn in ("mua pin", "mua đứt pin", "kèm pin")):
                return True
            return False

        # 1. must_contain
        for keyword in case.must_contain:
            if not _contains_kw(keyword, text):
                failed_assertions.append(
                    f"must_contain missing: {keyword!r}"
                )

        # 2. must_not_contain
        for keyword in case.must_not_contain:
            if _contains_kw(keyword, text):
                failed_assertions.append(
                    f"must_not_contain violated: {keyword!r}"
                )

        # 3. expected_response_contains (alias)
        for keyword in case.expected_response_contains:
            if not _contains_kw(keyword, text):
                failed_assertions.append(
                    f"expected_response_contains missing: {keyword!r}"
                )

        status = "FAIL" if failed_assertions else "PASS"

        return CaseEvaluation(
            case_id=case.id,
            group="sales",
            status=status,
            failed_assertions=failed_assertions,
            actual={"final_response_snippet": result.final_response[:500]},
            expected={
                "must_contain": case.must_contain,
                "must_not_contain": case.must_not_contain,
                "expected_behavior": case.expected_behavior,
            },
            duration_seconds=result.duration_seconds,
            structured_output=result.structured_output,
            tool_calls=result.tool_calls,
        )
