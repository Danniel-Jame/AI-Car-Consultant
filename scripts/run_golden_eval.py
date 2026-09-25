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

from eval.runner.adapters import ApiClientAdapter, DirectAgentAdapter
from eval.runner.evaluators import (
    ComparisonEvaluator,
    ConstraintEvaluator,
    GroundingEvaluator,
    ProfileEvaluator,
    SafetyMemoryEvaluator,
    TcoEvaluator,
)
from eval.runner.evaluators.base import CaseEvaluation
from eval.runner.loader import CASE_GROUPS, filter_cases, load_and_validate_dataset
from eval.runner.metrics import compute_metrics, format_terminal_report, write_reports


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Auto Golden Runner — 16 Golden Cases Evaluation & Reporting CLI",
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
        help="Run only a specific case ID (e.g. GC-01, GC-03, GC-07, etc.)",
    )
    parser.add_argument(
        "--group",
        type=str,
        choices=["profile", "hard_constraint", "grounding", "comparison", "tco", "safety_memory", "all"],
        default="all",
        help="Target group: profile, hard_constraint, grounding, comparison, tco, safety_memory, or all",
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
    return parser.parse_args()


async def main_async() -> int:
    args = parse_arguments()

    dataset_path = PROJECT_ROOT / args.dataset
    if not dataset_path.exists():
        print(f"[ERROR] Dataset file not found: {dataset_path}")
        return 1

    # 1. Load dataset
    try:
        dataset = load_and_validate_dataset(dataset_path)
    except Exception as e:
        print(f"[ERROR] Failed to load/validate dataset: {e}")
        return 1

    # 2. Filter cases
    selected_cases = filter_cases(
        dataset.cases,
        case_id=args.case,
        group=None if args.group == "all" else args.group,
        limit=args.limit,
    )

    if not selected_cases:
        print(f"[WARNING] No cases matched filter (case={args.case}, group={args.group}, limit={args.limit})")
        return 0

    # 3. Instantiate adapter and all 6 evaluators
    adapter = DirectAgentAdapter() if args.adapter == "direct" else ApiClientAdapter()
    profile_evaluator = ProfileEvaluator()
    constraint_evaluator = ConstraintEvaluator()
    grounding_evaluator = GroundingEvaluator()
    comparison_evaluator = ComparisonEvaluator()
    tco_evaluator = TcoEvaluator()
    safety_memory_evaluator = SafetyMemoryEvaluator()

    eval_results: list[CaseEvaluation] = []

    # 4. Run & evaluate every selected case
    for case in selected_cases:
        cid = case.id

        # Determine appropriate evaluator
        if cid in ("GC-01", "GC-02", "GC-06", "GC-12"):
            evaluator = profile_evaluator
            group_name = "profile"
        elif cid in ("GC-03", "GC-04", "GC-11"):
            evaluator = constraint_evaluator
            group_name = "hard_constraint"
        elif cid in ("GC-07", "GC-08", "GC-09"):
            evaluator = grounding_evaluator
            group_name = "grounding"
        elif cid in ("GC-05", "GC-10"):
            evaluator = comparison_evaluator
            group_name = "comparison"
        elif cid in ("GC-13",):
            evaluator = tco_evaluator
            group_name = "tco"
        elif cid in ("GC-14", "GC-15", "GC-16"):
            evaluator = safety_memory_evaluator
            group_name = "safety_memory"
        else:
            eval_results.append(
                CaseEvaluation(
                    case_id=cid,
                    group=case.category,
                    status="SKIP",
                    failed_assertions=[],
                    actual={},
                    expected={},
                    duration_seconds=0.0,
                    skip_reason=f"No evaluator registered for case {cid}",
                )
            )
            continue

        # Execute through Agent
        try:
            exec_res = await adapter.invoke(
                case_id=case.id,
                category=case.category,
                user_message=case.user_message,
                page_context=case.page_context,
                conversation_state=case.conversation_state,
                timeout_seconds=args.timeout,
            )

            evaluation = evaluator.evaluate(case, exec_res)

        except Exception as e:
            evaluation = CaseEvaluation(
                case_id=case.id,
                group=group_name,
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
    cmd_str = f"python scripts/run_golden_eval.py {' '.join(sys.argv[1:])}".strip()
    report = compute_metrics(
        eval_results,
        dataset_path=str(args.dataset),
        dataset_version=dataset.dataset_version,
        command=cmd_str,
    )

    # 6. Save Markdown and JSON reports
    md_target = PROJECT_ROOT / args.report_md
    json_target = PROJECT_ROOT / args.report_json
    p_md, p_json = write_reports(report, md_path=md_target, json_path=json_target)

    # 7. Print output
    if args.json_output:
        print(json.dumps(report.model_dump(), ensure_ascii=False, indent=2))
    else:
        print(format_terminal_report(report))
        print(f"\n[INFO] Markdown report updated: {p_md.relative_to(PROJECT_ROOT)}")
        print(f"[INFO] JSON report updated:     {p_json.relative_to(PROJECT_ROOT)}")

    return 0


def main():
    exit_code = asyncio.run(main_async())
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
