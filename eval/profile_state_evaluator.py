"""Deterministic evaluator for the PROFILE/STATE golden cases.

The evaluator deliberately does not interpret free-form assistant text.  The
agent under test must expose the structured output fields used below.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

GOLDEN_PATH = Path(__file__).parent / "Golden" / "golden_cases_15.json"
PROFILE_STATE_CASE_IDS = ("GC-01", "GC-02", "GC-06", "GC-12")
GROUP = "PROFILE/STATE"


def load_golden_cases(path: Path = GOLDEN_PATH) -> list[dict[str, Any]]:
    """Load the golden cases without duplicating their expected values."""
    with path.open(encoding="utf-8") as file:
        dataset = json.load(file)
    return [
        case for case in dataset["cases"] if case["id"] in PROFILE_STATE_CASE_IDS
    ]


def _profile(actual: dict[str, Any]) -> dict[str, Any]:
    profile = actual.get("profile", actual.get("profile_after", {}))
    if not isinstance(profile, dict):
        raise TypeError("actual.profile must be an object")
    return profile


def _has_value(profile: dict[str, Any], field: str) -> bool:
    return field in profile and profile[field] is not None


def _question_text(actual: dict[str, Any]) -> str:
    question = actual.get("next_question", actual.get("adaptive_question", ""))
    if isinstance(question, dict):
        question = question.get("id", question.get("type", ""))
    if not isinstance(question, str):
        raise TypeError("actual.next_question must be a string or object")
    return question


def _question_count(actual: dict[str, Any]) -> int:
    questions = actual.get("questions_asked")
    if questions is not None:
        if not isinstance(questions, list):
            raise TypeError("actual.questions_asked must be an array")
        return len(questions)
    return 1 if _question_text(actual) else 0


def _stale(actual: dict[str, Any], name: str) -> bool | None:
    for container in (actual, actual.get("state", {})):
        if isinstance(container, dict):
            value = container.get(name)
            if isinstance(value, bool):
                return value
    return None


def _assert_equal(
    failures: list[str],
    actual: dict[str, Any],
    expected: dict[str, Any],
    fields: list[str],
) -> None:
    for field in fields:
        if field not in expected:
            continue
        if actual.get(field) != expected[field]:
            failures.append(f"profile.{field} must equal the golden value")


def _evaluate_profile_case(case: dict[str, Any], actual: dict[str, Any]) -> list[str]:
    failures: list[str] = []
    profile = _profile(actual)

    if case["id"] in {"GC-01", "GC-02", "GC-06"}:
        _assert_equal(
            failures,
            profile,
            case.get("expected_profile", {}),
            list(case.get("expected_profile", {})),
        )

    for field in case.get("must_not_infer", []):
        if _has_value(profile, field):
            failures.append(f"profile.{field} must not be inferred")

    if case["id"] == "GC-02":
        if not _question_text(actual):
            failures.append("one adaptive question is required before recommendation")
        if _question_count(actual) != 1:
            failures.append("exactly one adaptive question is allowed")

    if case["id"] == "GC-06":
        if _question_count(actual) != 1:
            failures.append("exactly one high-value question is allowed")
        question = _question_text(actual)
        if question != case["expected_next_question"]:
            failures.append("next question must equal the golden value")

    if case["id"] == "GC-12":
        expected = case["expected_profile_after"]
        _assert_equal(failures, profile, expected, list(expected))
        for stale_field in ("shortlist_stale", "recommendation_stale"):
            value = _stale(actual, stale_field)
            if value is False:
                failures.append(f"{stale_field} must be true after profile correction")

    return failures


def evaluate_case(case: dict[str, Any], actual: Any) -> dict[str, Any]:
    """Evaluate one golden case and return the stable result contract."""
    result: dict[str, Any] = {
        "case_id": case["id"],
        "group": GROUP,
        "status": "ERROR",
        "failed_assertions": [],
        "actual": actual,
        "expected": {
            key: value
            for key, value in case.items()
            if key.startswith("expected_") or key == "must_not_infer"
        },
    }
    try:
        if not isinstance(actual, dict):
            raise TypeError("actual output must be an object")
        failures = _evaluate_profile_case(case, actual)
        result["failed_assertions"] = failures
        result["status"] = "FAIL" if failures else "PASS"
    except (TypeError, KeyError, AttributeError) as error:
        result["failed_assertions"] = [str(error)]
    return result


def evaluate_profile_state(
    outputs: dict[str, Any], golden_path: Path = GOLDEN_PATH
) -> list[dict[str, Any]]:
    """Evaluate the four PROFILE/STATE cases in golden-file order."""
    results = []
    for case in load_golden_cases(golden_path):
        results.append(evaluate_case(case, outputs.get(case["id"])))
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--actual",
        type=Path,
        required=True,
        help="JSON object keyed by golden case ID containing structured agent outputs",
    )
    parser.add_argument("--golden", type=Path, default=GOLDEN_PATH)
    args = parser.parse_args()
    with args.actual.open(encoding="utf-8") as file:
        outputs = json.load(file)
    print(json.dumps(evaluate_profile_state(outputs, args.golden), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
