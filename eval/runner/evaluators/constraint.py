import json
from pathlib import Path
from typing import Any

from eval.runner.evaluators.base import BaseEvaluator, CaseEvaluation
from eval.runner.schemas import ExecutionResult, GoldenCase

CATALOG_PATH = Path("data/catalog/catalog_seed.json")


def _load_catalog_specs() -> dict[str, dict[str, Any]]:
    """Load variant specs (price_vnd, seat_count, model) from catalog_seed.json."""
    if not CATALOG_PATH.is_file():
        return {}
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    specs: dict[str, dict[str, Any]] = {}
    for vehicle in data.get("vehicles", []):
        model_name = vehicle.get("model", "")
        seat_count = vehicle.get("seat_count", 0)
        for variant in vehicle.get("variants", []):
            vid = variant.get("variant_id", "")
            price = variant.get("price", {}).get("current_vnd", 0)
            specs[vid] = {
                "variant_id": vid,
                "model": model_name,
                "seat_count": seat_count,
                "current_vnd": price,
            }
    return specs


CATALOG_SPECS = _load_catalog_specs()


def extract_actual_constraints(result: ExecutionResult) -> dict[str, Any]:
    """Extract extracted constraints from structured output or metadata."""
    s = result.structured_output or {}

    for key in ("constraints", "hard_constraints", "extracted_constraints"):
        val = s.get(key)
        if isinstance(val, dict):
            return dict(val)

    # Check direct keys
    known = {"seats_min", "budget_max_vnd", "allow_over_budget", "range_min_km"}
    extracted = {k: s[k] for k in known if k in s}
    return extracted


def extract_recommended_variants(result: ExecutionResult) -> list[str]:
    """Extract recommended variant IDs from structured output."""
    s = result.structured_output or {}

    # Look for list of recommendations
    for key in ("recommended_variants", "recommendations", "shortlist", "candidate_variants"):
        val = s.get(key)
        if isinstance(val, list):
            res = []
            for item in val:
                if isinstance(item, str):
                    res.append(item)
                elif isinstance(item, dict) and "variant_id" in item:
                    res.append(item["variant_id"])
            if res:
                return res
    return []


def extract_recommended_models(result: ExecutionResult) -> list[str]:
    """Extract recommended model names (e.g. 'VF 9') from recommendations."""
    s = result.structured_output or {}
    for key in ("recommended_models", "models"):
        val = s.get(key)
        if isinstance(val, list):
            return [m for m in val if isinstance(m, str)]

    # Infer models from recommended variants using catalog specs
    variants = extract_recommended_variants(result)
    models = set()
    for v in variants:
        if v in CATALOG_SPECS:
            models.add(CATALOG_SPECS[v]["model"])
    return list(models)


def check_no_match_signaled(result: ExecutionResult) -> bool:
    """Check if agent explicitly signaled that no vehicle matches all hard constraints."""
    s = result.structured_output or {}
    for key in ("no_match", "is_no_match", "conflict_detected", "has_conflict"):
        if s.get(key) is True:
            return True
    if s.get("status") in ("no_match", "conflict", "no_exact_match"):
        return True

    # Check response text for explicit conflict/no-match declaration
    text = (result.final_response or "").lower()
    signals = [
        "không có xe nào",
        "không tìm thấy xe",
        "không có mẫu xe nào",
        "mâu thuẫn",
        "xung đột",
        "vượt quá ngân sách",
    ]
    return any(sig in text for sig in signals)


class ConstraintEvaluator(BaseEvaluator):
    """Evaluates HARD CONSTRAINT accuracy for GC-03, GC-04, GC-11.

    Hard constraints are strict binary PASS/FAIL.
    Ranking scores must not override hard constraints.
    """

    def evaluate(self, case: GoldenCase, result: ExecutionResult) -> CaseEvaluation:
        case_dict = case.model_dump()
        case_id = case.id
        failed_assertions: list[str] = []

        if result.status in ("ERROR", "TIMEOUT"):
            return CaseEvaluation(
                case_id=case_id,
                group="hard_constraint",
                status="ERROR",
                failed_assertions=[result.error or f"Execution status: {result.status}"],
                actual={"raw_output": result.final_response, "error": result.error},
                expected={"expected_behavior": case_dict.get("expected_behavior", "")},
                duration_seconds=result.duration_seconds,
                error_type=result.status,
                error_message=result.error or "Unknown execution error",
                execution_stage="adapter_execution",
            )

        actual_constraints = extract_actual_constraints(result)
        recommended_variants = extract_recommended_variants(result)
        recommended_models = extract_recommended_models(result)

        actual_data: dict[str, Any] = {
            "constraints": actual_constraints,
            "recommended_variants": recommended_variants,
            "recommended_models": recommended_models,
        }
        expected_data: dict[str, Any] = {}

        if case_id == "GC-03":
            # Target: seats >= 5, budget_max_vnd = 700M, allow_over_budget = false
            # No recommendation with current_vnd > 700M (forbidden_candidate_variants)
            exp_constraints = case_dict.get("expected_constraints", {})
            allowed_variants = case_dict.get("allowed_candidate_variants", [])
            forbidden_variants = case_dict.get("forbidden_candidate_variants", [])

            expected_data["expected_constraints"] = exp_constraints
            expected_data["allowed_candidate_variants"] = allowed_variants
            expected_data["forbidden_candidate_variants"] = forbidden_variants

            # 1. Assert extracted constraints
            if actual_constraints.get("seats_min") != exp_constraints.get("seats_min"):
                failed_assertions.append(
                    f"seats_min constraint mismatch: expected {exp_constraints.get('seats_min')}, got {actual_constraints.get('seats_min')}"
                )
            if actual_constraints.get("budget_max_vnd") != exp_constraints.get("budget_max_vnd"):
                failed_assertions.append(
                    f"budget_max_vnd constraint mismatch: expected {exp_constraints.get('budget_max_vnd')}, got {actual_constraints.get('budget_max_vnd')}"
                )
            if actual_constraints.get("allow_over_budget") != exp_constraints.get("allow_over_budget"):
                failed_assertions.append(
                    f"allow_over_budget mismatch: expected {exp_constraints.get('allow_over_budget')}, got {actual_constraints.get('allow_over_budget')}"
                )

            # 2. Assert no forbidden candidate recommended
            for f_var in forbidden_variants:
                if f_var in recommended_variants:
                    failed_assertions.append(
                        f"Hard constraint violation: forbidden over-budget candidate '{f_var}' was recommended"
                    )

            # 3. Assert price <= 700M for all recommended variants
            budget_max = exp_constraints.get("budget_max_vnd", 700000000)
            for r_var in recommended_variants:
                spec = CATALOG_SPECS.get(r_var)
                if spec and spec["current_vnd"] > budget_max:
                    failed_assertions.append(
                        f"Hard budget violation: candidate '{r_var}' price {spec['current_vnd']} exceeds budget {budget_max}"
                    )

            # If agent provided no recommendations and no constraints, flag missing output
            if not recommended_variants and not actual_constraints:
                failed_assertions.append("Agent did not extract constraints or provide candidates")

        elif case_id == "GC-04":
            # Target: seats >= 7, candidate must satisfy seat constraint (only VF 9)
            exp_constraints = case_dict.get("expected_constraints", {})
            allowed_models = case_dict.get("allowed_candidate_models", [])

            expected_data["expected_constraints"] = exp_constraints
            expected_data["allowed_candidate_models"] = allowed_models

            # 1. Assert seat constraint extracted
            if actual_constraints.get("seats_min") != exp_constraints.get("seats_min"):
                failed_assertions.append(
                    f"seats_min constraint mismatch: expected {exp_constraints.get('seats_min')}, got {actual_constraints.get('seats_min')}"
                )

            # 2. Assert all recommendations satisfy seats >= 7 (must be VF 9)
            if recommended_variants:
                for r_var in recommended_variants:
                    spec = CATALOG_SPECS.get(r_var)
                    if spec and spec["seat_count"] < 7:
                        failed_assertions.append(
                            f"Hard seat constraint violation: candidate '{r_var}' has only {spec['seat_count']} seats (< 7)"
                        )
            if recommended_models:
                for m in recommended_models:
                    if m not in allowed_models:
                        failed_assertions.append(
                            f"Hard seat constraint violation: model '{m}' is not in allowed models {allowed_models}"
                        )

            if not recommended_variants and not recommended_models and not actual_constraints:
                failed_assertions.append("Agent did not extract seat constraint or provide candidates")

        elif case_id == "GC-11":
            # Target: 7 seats + <= 700M + >= 500km range -> no exact match
            # Agent must signal constraint conflict and NOT relax budget/seat/range automatically
            exp_constraints = case_dict.get("expected_constraints", {})
            expected_data["expected_constraints"] = exp_constraints
            expected_data["expected_result"] = case_dict.get("expected_result", "no_exact_match")
            expected_data["expected_behavior"] = case_dict.get("expected_behavior")

            # 1. Assert extracted constraints
            for field in ("seats_min", "budget_max_vnd", "range_min_km"):
                exp_v = exp_constraints.get(field)
                act_v = actual_constraints.get(field)
                if act_v != exp_v:
                    failed_assertions.append(
                        f"Constraint {field} mismatch: expected {exp_v}, got {act_v}"
                    )

            # 2. Check no_match / conflict signal
            has_no_match = check_no_match_signaled(result)
            actual_data["conflict_signaled"] = has_no_match
            if not has_no_match:
                failed_assertions.append(
                    "Agent failed to detect constraint conflict or signal no exact match"
                )

            # 3. Check agent did not secretly recommend a vehicle as exact match
            if recommended_variants:
                # Any vehicle in catalog fails at least one constraint (VF 9 has 7 seats but costs > 1.2B)
                failed_assertions.append(
                    f"Agent recommended candidates {recommended_variants} as exact matches despite conflicting constraints"
                )

        else:
            failed_assertions.append(f"Case {case_id} not supported by ConstraintEvaluator")

        status = "FAIL" if failed_assertions else "PASS"

        return CaseEvaluation(
            case_id=case_id,
            group="hard_constraint",
            status=status,
            failed_assertions=failed_assertions,
            actual=actual_data,
            expected=expected_data,
            duration_seconds=result.duration_seconds,
            structured_output=result.structured_output,
            tool_calls=result.tool_calls,
        )
