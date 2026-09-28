"""Regression detection for Golden Eval runs.

Compares current run results against a baseline JSON report and flags:
- **NEW_FAIL**: cases that passed before but now fail
- **NEW_ERROR**: cases that didn't error before but now error
- **IMPROVED**: cases that were failing and now pass
- **REGRESSED_PASS_RATE**: overall pass rate dropped by >= threshold

Usage:
    from eval.runner.regression import detect_regression, format_regression_report
    report = detect_regression(current_results, baseline_path)
    print(format_regression_report(report))
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class CaseStatusChange:
    """A change in a single case's status."""

    case_id: str
    baseline_status: str
    current_status: str
    baseline_failed: list[str] = field(default_factory=list)
    current_failed: list[str] = field(default_factory=list)

    @property
    def is_regression(self) -> bool:
        # PASS → FAIL or PASS → ERROR is a regression
        return self.baseline_status == "PASS" and self.current_status in ("FAIL", "ERROR")

    @property
    def is_improvement(self) -> bool:
        return self.baseline_status in ("FAIL", "ERROR") and self.current_status == "PASS"


@dataclass
class RegressionReport:
    """Summary of regression analysis."""

    baseline_path: str
    baseline_pass_rate: float
    current_pass_rate: float
    pass_rate_delta: float
    regressions: list[CaseStatusChange]
    improvements: list[CaseStatusChange]
    unchanged: int
    is_regression: bool  # Overall verdict

    @property
    def summary(self) -> str:
        if self.is_regression:
            return f"REGRESSION: pass rate {self.baseline_pass_rate:.1f}% → {self.current_pass_rate:.1f}% ({self.pass_rate_delta:+.1f}%)"
        return f"OK: pass rate {self.baseline_pass_rate:.1f}% → {self.current_pass_rate:.1f}% ({self.pass_rate_delta:+.1f}%)"


def _index_by_case_id(report: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Build {case_id: case_report_item} from a FullReport dict."""
    return {c["case_id"]: c for c in report.get("cases", [])}


def detect_regression(
    current_report: dict[str, Any],
    baseline_path: Path | str,
    *,
    regression_threshold: float = 2.0,
) -> RegressionReport:
    """Compare current run against a saved baseline report.

    Args:
        current_report: FullReport dict from the latest run
        baseline_path: path to baseline JSON report (previous successful run)
        regression_threshold: minimum pass_rate drop (in percentage points)
            to flag overall regression. Individual case regressions are always
            reported regardless of this threshold.

    Returns:
        RegressionReport with summary, regressions, improvements.
    """
    baseline_path = Path(baseline_path)
    if not baseline_path.exists():
        raise FileNotFoundError(f"Baseline report not found: {baseline_path}")

    with open(baseline_path, encoding="utf-8") as f:
        baseline = json.load(f)

    baseline_cases = _index_by_case_id(baseline)
    current_cases = _index_by_case_id(current_report)

    regressions: list[CaseStatusChange] = []
    improvements: list[CaseStatusChange] = []
    unchanged = 0

    for case_id, current_item in current_cases.items():
        baseline_item = baseline_cases.get(case_id)
        if not baseline_item:
            continue  # New case, skip

        change = CaseStatusChange(
            case_id=case_id,
            baseline_status=baseline_item.get("status", "SKIP"),
            current_status=current_item.get("status", "SKIP"),
            baseline_failed=baseline_item.get("failed_assertions", []),
            current_failed=current_item.get("failed_assertions", []),
        )
        if change.is_regression:
            regressions.append(change)
        elif change.is_improvement:
            improvements.append(change)
        elif change.baseline_status != "SKIP":
            unchanged += 1

    baseline_overall = baseline.get("overall", {})
    current_overall = current_report.get("overall", {})
    baseline_rate = float(baseline_overall.get("pass_rate", 0.0))
    current_rate = float(current_overall.get("pass_rate", 0.0))
    delta = current_rate - baseline_rate

    return RegressionReport(
        baseline_path=str(baseline_path),
        baseline_pass_rate=baseline_rate,
        current_pass_rate=current_rate,
        pass_rate_delta=delta,
        regressions=regressions,
        improvements=improvements,
        unchanged=unchanged,
        is_regression=(delta < -regression_threshold) or len(regressions) > 0,
    )


def format_regression_report(report: RegressionReport, *, color: bool = True) -> str:
    """Format a RegressionReport for terminal output.

    Args:
        report: the RegressionReport
        color: if True, use ANSI colors (auto-disabled on Windows legacy console)
    """
    RED = "\033[91m" if color else ""
    GREEN = "\033[92m" if color else ""
    YELLOW = "\033[93m" if color else ""
    CYAN = "\033[96m" if color else ""
    RESET = "\033[0m" if color else ""
    BOLD = "\033[1m" if color else ""

    lines: list[str] = [
        "=" * 80,
        f"{BOLD}REGRESSION ANALYSIS{RESET}",
        f"Baseline: {report.baseline_path}",
        f"Baseline pass rate: {report.baseline_pass_rate:.1f}%",
        f"Current pass rate:  {report.current_pass_rate:.1f}%",
        f"Delta:              {report.pass_rate_delta:+.1f}%",
        "=" * 80,
    ]

    if report.regressions:
        lines.append(f"\n{RED}{BOLD}REGRESSIONS ({len(report.regressions)}):{RESET}")
        for change in report.regressions:
            lines.append(
                f"  {RED}✗ {change.case_id}{RESET}: {change.baseline_status} → {change.current_status}"
            )
            for assertion in change.current_failed:
                lines.append(f"    {RED}  - {assertion}{RESET}")
    else:
        lines.append(f"\n{GREEN}No regressions detected.{RESET}")

    if report.improvements:
        lines.append(f"\n{GREEN}{BOLD}IMPROVEMENTS ({len(report.improvements)}):{RESET}")
        for change in report.improvements:
            lines.append(
                f"  {GREEN}✓ {change.case_id}{RESET}: {change.baseline_status} → {change.current_status}"
            )

    lines.append(f"\n{CYAN}Unchanged: {report.unchanged}{RESET}")
    lines.append(f"\n{BOLD}Verdict: {report.summary}{RESET}")
    lines.append("=" * 80)

    return "\n".join(lines)
