from abc import ABC, abstractmethod
from typing import Any, Literal

from pydantic import BaseModel, Field

from eval.runner.schemas import ExecutionResult, GoldenCase


class CaseEvaluation(BaseModel):
    """Evaluation result for an individual case."""
    case_id: str
    group: str
    status: Literal["PASS", "FAIL", "ERROR", "SKIP"]
    failed_assertions: list[str] = Field(default_factory=list)
    actual: dict[str, Any] = Field(default_factory=dict)
    expected: dict[str, Any] = Field(default_factory=dict)
    duration_seconds: float = 0.0
    error_type: str | None = None
    error_message: str | None = None
    execution_stage: str | None = None
    skip_reason: str | None = None
    structured_output: dict[str, Any] = Field(default_factory=dict)
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)


class BaseEvaluator(ABC):
    """Abstract interface for case evaluators."""

    @abstractmethod
    def evaluate(self, case: GoldenCase, result: ExecutionResult) -> CaseEvaluation:
        """Evaluate actual execution result against golden case specification."""
        pass
