import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

# Pattern to identify and mask sensitive tokens/keys (e.g. OpenAI sk-..., Bearer tokens)
_SECRET_PATTERNS = [
    re.compile(r"sk-[a-zA-Z0-9_\-]{20,}", re.IGNORECASE),
    re.compile(r"Bearer\s+[a-zA-Z0-9_\-\.]{20,}", re.IGNORECASE),
    re.compile(r"(api[_-]?key|secret|password)[\"']?\s*[:=]\s*[\"']([^\"']+)[\"']", re.IGNORECASE),
]


def sanitize_text(text: str) -> str:
    """Mask potential secrets, API keys, and sensitive tokens from text."""
    if not text:
        return ""
    sanitized = text
    for pattern in _SECRET_PATTERNS:
        sanitized = pattern.sub("[REDACTED_SECRET]", sanitized)
    return sanitized


class GoldenCase(BaseModel):
    """Schema for an individual golden test case."""
    model_config = ConfigDict(extra="allow")

    id: str
    category: str
    user_message: str
    page_context: dict[str, Any] | None = None
    conversation_state: dict[str, Any] | None = None
    catalog_state: dict[str, Any] | None = None
    expected_behavior: str | None = None

    # NEW fields
    must_contain: list[str] = Field(default_factory=list)
    must_not_contain: list[str] = Field(default_factory=list)
    expected_response_contains: list[str] = Field(default_factory=list)


class GoldenDataset(BaseModel):
    """Schema for the full golden dataset file."""
    model_config = ConfigDict(extra="allow")

    dataset_version: str
    created_at: str
    total_cases: int
    cases: list[GoldenCase]


class ExecutionResult(BaseModel):
    """Normalized execution result from running a case through the Agent/API."""
    case_id: str
    category: str
    user_message: str
    final_response: str = ""
    structured_output: dict[str, Any] = Field(default_factory=dict)
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)
    error: str | None = None
    duration_seconds: float = 0.0
    status: str = "OK"  # OK, ERROR, TIMEOUT

    def sanitized_dict(self) -> dict[str, Any]:
        """Return dict with all string values sanitized against secret leakage."""
        data = self.model_dump()
        data["final_response"] = sanitize_text(data["final_response"])
        if data["error"]:
            data["error"] = sanitize_text(data["error"])
        return data
