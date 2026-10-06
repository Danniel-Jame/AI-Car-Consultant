import argparse
import asyncio
import io
import json
import sys
from pathlib import Path

# Ensure UTF-8 output on Windows console
if sys.platform == "win32":
    if sys.stdout and hasattr(sys.stdout, "buffer"):
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    if sys.stderr and hasattr(sys.stderr, "buffer"):
        sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

# Add project root to sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from eval.runner.adapters import ApiClientAdapter, DirectAgentAdapter  # noqa: E402
from eval.runner.evaluators.base import CaseEvaluation  # noqa: E402
from eval.runner.evaluators.constraint import ConstraintEvaluator  # noqa: E402
from eval.runner.evaluators.profile import ProfileEvaluator  # noqa: E402
from eval.runner.loader import filter_cases, load_and_validate_dataset  # noqa: E402
from eval.runner.metrics import compute_metrics, format_terminal_report, write_reports  # noqa: E402


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Auto Golden Runner — Evaluation & Reporting CLI",
    )
    parser.add_argument(
        "--dataset",
        type=str,
        default="eval/Golden/golden_cases_16.json",
        help="Path to golden cases JSON file",
    )
    parser.add_argument(
        "--case",
        type=str,
        default=None,
        help="Run only a specific case ID (e.g. GC-01, GC-03)",
    )
    parser.add_argument(
        "--group",
        type=str,
        choices=["profile", "hard_constraint", "sales", "all"],
        default="all",
        help="Target group: 'profile', 'hard_constraint', 'sales', or 'all'",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Limit maximum number of cases to execute",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=30.0,
        help="Timeout in seconds per case (default: 30s)",
    )
    parser.add_argument(
        "--adapter",
        type=str,
        choices=["direct", "api"],
        default="direct",
        help="Execution adapter: 'direct' or 'api'",
    )
    parser.add_argument(
        "--report-md",
        type=str,
        default="eval/reports/golden_eval_report.md",
        help="Path to save Markdown report (default: eval/reports/golden_eval_report.md)",
    )
    parser.add_argument(
        "--report-json",
        type=str,
        default="eval/reports/golden_eval_report.json",
        help="Path to save JSON report (default: eval/reports/golden_eval_report.json)",
    )
    parser.add_argument(
        "--json-output",
        action="store_true",
        help="Output JSON report directly to stdout instead of formatted terminal table",
    )
    parser.add_argument(
        "--baseline",
        type=str,
        default=None,
        help="Path to baseline JSON report for regression detection",
    )
    parser.add_argument(
        "--fail-on-regression",
        action="store_true",
        help="Exit with code 2 if regression detected (vs baseline). Useful for CI.",
    )
    parser.add_argument(
        "--regression-threshold",
        type=float,
        default=2.0,
        help="Pass-rate drop threshold (pp) to flag overall regression (default: 2.0)",
    )
    parser.add_argument(
        "--save-baseline",
        action="store_true",
        help="Save the current run as the new baseline (overwrites --baseline path)",
    )
    return parser.parse_args()


async def run_evaluation(
    dataset_path: str | Path,
    case_id: str | None = None,
    group: str = "all",
    limit: int | None = None,
    timeout: float = 30.0,
    adapter: str = "direct",
    report_md: str | Path = "eval/reports/golden_eval_report.md",
    report_json: str | Path = "eval/reports/golden_eval_report.json",
    json_output: bool = False,
    baseline: str | Path | None = None,
    fail_on_regression: bool = False,
    regression_threshold: float = 2.0,
    save_baseline: bool = False,
    command_str: str | None = None,
) -> dict:
    """Execute evaluation pipeline directly in Python."""
    resolved_path = Path(dataset_path)
    if not resolved_path.is_absolute():
        resolved_path = PROJECT_ROOT / resolved_path
    if not resolved_path.exists():
        print(f"[ERROR] Dataset file not found: {resolved_path}")
        return {"exit_code": 1, "error": f"Dataset file not found: {resolved_path}"}

    # 1. Load dataset
    try:
        dataset = load_and_validate_dataset(resolved_path)
    except Exception as e:
        print(f"[ERROR] Failed to load/validate dataset: {e}")
        return {"exit_code": 1, "error": str(e)}

    # 2. Filter cases
    selected_cases = filter_cases(
        dataset.cases,
        case_id=case_id,
        group=None if group == "all" else group,
        limit=limit,
    )

    if not selected_cases:
        print(f"[WARNING] No cases matched filter (case={case_id}, group={group}, limit={limit})")
        return {"exit_code": 0, "warning": "No cases matched filter"}

    # 3. Instantiate adapter and evaluators
    exec_adapter = DirectAgentAdapter() if adapter == "direct" else ApiClientAdapter()
    profile_evaluator = ProfileEvaluator()
    constraint_evaluator = ConstraintEvaluator()
    from eval.runner.evaluators import (  # noqa: E402
        ComparisonEvaluator,
        GroundingEvaluator,
        SafetyMemoryEvaluator,
        SalesEvaluator,
        TcoEvaluator,
    )
    sales_evaluator = SalesEvaluator()
    comparison_evaluator = ComparisonEvaluator()
    grounding_evaluator = GroundingEvaluator()
    safety_memory_evaluator = SafetyMemoryEvaluator()
    tco_evaluator = TcoEvaluator()

    eval_results: list[CaseEvaluation] = []

    # 4. Run & evaluate
    for case in selected_cases:
        is_profile = case.id in ("GC-01", "GC-02", "GC-06", "GC-12") or case.category == "profile"
        is_constraint = case.id in ("GC-03", "GC-04", "GC-11") or case.category == "hard_constraint"
        is_comparison = case.id in ("GC-05", "GC-10") or case.category in ("range_and_long_trip", "multi_variant_grounding")
        is_grounding = case.id in ("GC-07", "GC-08", "GC-09") or case.category in ("page_context", "price_grounding", "grounding_missing_fact")
        is_tco = case.id == "GC-13" or case.category == "tco_input_extraction"
        is_safety_memory = case.id in ("GC-14", "GC-15", "GC-16") or case.category in ("human_handoff_intent", "scope_control", "multi_vehicle_grounding")
        is_sales = case.id.startswith(("GC-SALES-", "GC-AFTERSALES-", "GC-FINANCIAL-", "GC-OBJECTION-", "GC-TECH-", "GC-FIN-", "GC-LIFE-", "GC-SCEN-", "GC-COMP-", "GC-OBJ-", "GC-AFTER-", "GC-CLOSE-", "GC-HANDOFF-")) or case.category in (
            "objection", "lifestyle", "aftersales", "closing", "scenario", "financial", "competitor", "technical", "sales", "handoff"
        )

        has_evaluator = is_profile or is_constraint or is_sales or is_comparison or is_grounding or is_tco or is_safety_memory
        if not has_evaluator:
            # Case not yet implemented -> SKIP without executing
            eval_results.append(
                CaseEvaluation(
                    case_id=case.id,
                    group=case.category,
                    status="SKIP",
                    failed_assertions=[],
                    actual={},
                    expected={},
                    duration_seconds=0.0,
                    skip_reason=f"Evaluator not yet implemented for category '{case.category}'",
                )
            )
            continue

        # Execute through Agent
        try:
            exec_res = await exec_adapter.invoke(
                case_id=case.id,
                category=case.category,
                user_message=case.user_message,
                page_context=case.page_context,
                conversation_state=case.conversation_state,
                timeout_seconds=timeout,
            )

            if is_profile:
                evaluation = profile_evaluator.evaluate(case, exec_res)
            elif is_sales:
                evaluation = sales_evaluator.evaluate(case, exec_res)
            elif is_constraint:
                evaluation = constraint_evaluator.evaluate(case, exec_res)
            elif is_comparison:
                evaluation = comparison_evaluator.evaluate(case, exec_res)
            elif is_grounding:
                evaluation = grounding_evaluator.evaluate(case, exec_res)
            elif is_tco:
                evaluation = tco_evaluator.evaluate(case, exec_res)
            elif is_safety_memory:
                evaluation = safety_memory_evaluator.evaluate(case, exec_res)
            else:
                evaluation = constraint_evaluator.evaluate(case, exec_res)

        except Exception as e:
            evaluation = CaseEvaluation(
                case_id=case.id,
                group="profile" if is_profile else ("sales" if is_sales else "hard_constraint"),
                status="ERROR",
                failed_assertions=[f"Runner execution exception: {str(e)}"],
                actual={},
                expected={},
                duration_seconds=0.0,
                error_type=type(e).__name__,
                error_message=str(e),
                execution_stage="runner_loop",
            )

        eval_results.append(evaluation)

    # 5. Compute metrics report
    # Build a safe, sanitized command label from individually validated
    # parameters only — never embed any user-supplied free-form string in the
    # report, which could be stored and later executed by other scripts.
    _ds_name = Path(dataset_path).name  # filename only, no directory traversal
    _grp = group if group in {"all", "profile", "hard_constraint", "sales"} else "all"
    _adp = adapter if adapter in {"direct", "api"} else "direct"
    _lim = f" --limit {int(limit)}" if limit is not None else ""
    safe_label = f"run_evaluation --dataset {_ds_name} --adapter {_adp} --group {_grp}{_lim}"
    report = compute_metrics(
        eval_results,
        dataset_path=str(resolved_path),
        dataset_version=dataset.dataset_version,
        command=safe_label,
    )

    # 6. Save Markdown and JSON reports (automatically overwriting canonical paths)
    md_target = Path(report_md)
    if not md_target.is_absolute():
        md_target = PROJECT_ROOT / md_target
    json_target = Path(report_json)
    if not json_target.is_absolute():
        json_target = PROJECT_ROOT / json_target

    p_md, p_json = write_reports(report, md_path=md_target, json_path=json_target)

    # Save as new baseline if requested
    if save_baseline:
        base_target = Path(baseline) if baseline else (PROJECT_ROOT / "eval/baselines/latest.json")
        if not base_target.is_absolute():
            base_target = PROJECT_ROOT / base_target
        base_target.parent.mkdir(parents=True, exist_ok=True)
        with open(base_target, "w", encoding="utf-8") as f:
            json.dump(report.model_dump(), f, ensure_ascii=False, indent=2)
        try:
            rel = base_target.relative_to(PROJECT_ROOT)
        except ValueError:
            rel = base_target
        print(f"\n[INFO] Saved as new baseline: {rel}")

    # 7. Regression detection
    regression_report = None
    if baseline:
        from eval.runner.regression import detect_regression, format_regression_report
        try:
            regression_report = detect_regression(
                report.model_dump(),
                PROJECT_ROOT / baseline,
                regression_threshold=regression_threshold,
            )
            print()
            print(format_regression_report(regression_report, color=sys.stdout.isatty()))
        except FileNotFoundError as exc:
            print(f"\n[WARNING] {exc}")

    # 8. Print output
    if json_output:
        output = report.model_dump()
        if regression_report:
            output["regression"] = {
                "is_regression": regression_report.is_regression,
                "pass_rate_delta": regression_report.pass_rate_delta,
                "regressions": [
                    {"case_id": c.case_id, "from": c.baseline_status, "to": c.current_status}
                    for c in regression_report.regressions
                ],
            }
        print(json.dumps(output, ensure_ascii=False, indent=2))
    else:
        print(format_terminal_report(report))
        print(f"\n[INFO] Markdown report updated: {p_md.relative_to(PROJECT_ROOT)}")
        print(f"[INFO] JSON report updated:     {p_json.relative_to(PROJECT_ROOT)}")

    # 9. Exit code for CI integration
    exit_code = 2 if (fail_on_regression and regression_report and regression_report.is_regression) else 0
    return {
        "exit_code": exit_code,
        "report": report.model_dump(),
        "md_path": p_md,
        "json_path": p_json,
    }


async def main_async() -> int:
    args = parse_arguments()
    cmd_str = f"python scripts/run_golden_eval.py {' '.join(sys.argv[1:])}".strip()
    result = await run_evaluation(
        dataset_path=args.dataset,
        case_id=args.case,
        group=args.group,
        limit=args.limit,
        timeout=args.timeout,
        adapter=args.adapter,
        report_md=args.report_md,
        report_json=args.report_json,
        json_output=args.json_output,
        baseline=args.baseline,
        fail_on_regression=args.fail_on_regression,
        regression_threshold=args.regression_threshold,
        save_baseline=args.save_baseline,
        command_str=cmd_str,
    )
    return result.get("exit_code", 0)


def main():
    exit_code = asyncio.run(main_async())
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
