import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from eval.runner.evaluators.base import CaseEvaluation
from eval.runner.schemas import sanitize_text


class GroupMetrics(BaseModel):
    """Metrics for a specific evaluation track."""
    group_name: str
    total: int = 0
    executed: int = 0
    passed: int = 0
    failed: int = 0
    errors: int = 0
    skipped: int = 0
    pass_rate: float = 0.0

    def compute_rate(self) -> None:
        self.executed = self.passed + self.failed + self.errors
        if self.executed > 0:
            self.pass_rate = round((self.passed / self.executed) * 100, 2)
        else:
            self.pass_rate = 0.0


class OverallMetrics(BaseModel):
    """Overall aggregated metrics across all tracks."""
    total: int = 0
    executed: int = 0
    passed: int = 0
    failed: int = 0
    errors: int = 0
    skipped: int = 0
    pass_rate: float = 0.0

    def compute_rate(self) -> None:
        self.executed = self.passed + self.failed + self.errors
        if self.executed > 0:
            self.pass_rate = round((self.passed / self.executed) * 100, 2)
        else:
            self.pass_rate = 0.0


class CaseReportItem(BaseModel):
    """Detailed case execution and evaluation item."""
    case_id: str
    group: str
    status: str  # PASS / FAIL / ERROR / SKIP
    failed_assertions: list[str] = Field(default_factory=list)
    duration_seconds: float = 0.0
    expected: dict[str, Any] = Field(default_factory=dict)
    actual: dict[str, Any] = Field(default_factory=dict)
    reason: str = ""
    error_type: str | None = None
    error_message: str | None = None
    execution_stage: str | None = None
    skip_reason: str | None = None
    structured_output: dict[str, Any] = Field(default_factory=dict)
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)


class FullReport(BaseModel):
    """Complete evaluation report model used for both Markdown and JSON generation."""
    title: str = "Golden Evaluation Report"
    timestamp: str = Field(default_factory=lambda: datetime.now(UTC).isoformat())
    command: str = ""
    dataset_path: str = ""
    dataset_version: str = ""
    profile: GroupMetrics
    hard_constraint: GroupMetrics
    grounding: GroupMetrics
    comparison: GroupMetrics
    tco: GroupMetrics
    safety_memory: GroupMetrics
    sales: GroupMetrics  # NEW
    overall: OverallMetrics
    cases: list[CaseReportItem] = Field(default_factory=list)


def _sanitize_data(data: Any) -> Any:
    """Recursively sanitize strings inside nested dicts/lists."""
    if isinstance(data, str):
        return sanitize_text(data)
    elif isinstance(data, dict):
        return {k: _sanitize_data(v) for k, v in data.items()}
    elif isinstance(data, list):
        return [_sanitize_data(item) for item in data]
    return data


def compute_metrics(
    evaluations: list[CaseEvaluation],
    dataset_path: str = "",
    dataset_version: str = "",
    command: str = "",
) -> FullReport:
    """Aggregate case evaluations into group metrics and full report.

    Formula: pass_rate = passed / executed_cases * 100
    SKIP cases are NOT included in the denominator (executed).
    """
    profile = GroupMetrics(group_name="Profile/State")
    hard_constraint = GroupMetrics(group_name="Hard Constraint")
    grounding = GroupMetrics(group_name="Grounding")
    comparison = GroupMetrics(group_name="Comparison & Range")
    tco = GroupMetrics(group_name="Deterministic TCO")
    safety_memory = GroupMetrics(group_name="Safety & Memory")
    sales = GroupMetrics(group_name="Sales")  # NEW
    overall = OverallMetrics()
    cases_summary: list[CaseReportItem] = []

    for ev in evaluations:
        status = ev.status
        sanitized_fails = [sanitize_text(f) for f in ev.failed_assertions]
        sanitized_actual = _sanitize_data(ev.actual)
        sanitized_expected = _sanitize_data(ev.expected)
        sanitized_structured = _sanitize_data(ev.structured_output)
        sanitized_tool_calls = _sanitize_data(ev.tool_calls)

        reason = ""
        if status == "FAIL":
            reason = f"Failed {len(sanitized_fails)} assertion(s): " + "; ".join(sanitized_fails[:2])
        elif status == "ERROR":
            reason = sanitize_text(ev.error_message or "Execution exception occurred")
        elif status == "SKIP":
            reason = sanitize_text(ev.skip_reason or "Case skipped")
        else:
            reason = "All assertions passed"

        item = CaseReportItem(
            case_id=ev.case_id,
            group=ev.group,
            status=status,
            failed_assertions=sanitized_fails,
            duration_seconds=ev.duration_seconds,
            expected=sanitized_expected,
            actual=sanitized_actual,
            reason=reason,
            error_type=ev.error_type,
            error_message=sanitize_text(ev.error_message or "") if ev.error_message else None,
            execution_stage=ev.execution_stage,
            skip_reason=ev.skip_reason,
            structured_output=sanitized_structured,
            tool_calls=sanitized_tool_calls,
        )
        cases_summary.append(item)

        # Map to specific group metrics
        target_group = None
        cid = ev.case_id
        if ev.group == "profile" or cid in ("GC-01", "GC-02", "GC-06", "GC-12"):
            target_group = profile
        elif ev.group == "hard_constraint" or cid in ("GC-03", "GC-04", "GC-11"):
            target_group = hard_constraint
        elif ev.group == "grounding" or cid in ("GC-07", "GC-08", "GC-09"):
            target_group = grounding
        elif ev.group == "comparison" or cid in ("GC-05", "GC-10"):
            target_group = comparison
        elif ev.group == "tco" or cid in ("GC-13",):
            target_group = tco
        elif ev.group == "safety_memory" or cid in ("GC-14", "GC-15", "GC-16"):
            target_group = safety_memory
        elif ev.group == "sales" or cid.startswith("GC-SALES-"):
            target_group = sales

        if target_group:
            target_group.total += 1
            if status == "PASS":
                target_group.passed += 1
            elif status == "FAIL":
                target_group.failed += 1
            elif status == "ERROR":
                target_group.errors += 1
            elif status == "SKIP":
                target_group.skipped += 1

        overall.total += 1
        if status == "PASS":
            overall.passed += 1
        elif status == "FAIL":
            overall.failed += 1
        elif status == "ERROR":
            overall.errors += 1
        elif status == "SKIP":
            overall.skipped += 1

    profile.compute_rate()
    hard_constraint.compute_rate()
    grounding.compute_rate()
    comparison.compute_rate()
    tco.compute_rate()
    safety_memory.compute_rate()
    sales.compute_rate()  # NEW
    overall.compute_rate()

    return FullReport(
        timestamp=datetime.now(UTC).isoformat(),
        command=command,
        dataset_path=dataset_path,
        dataset_version=dataset_version,
        profile=profile,
        hard_constraint=hard_constraint,
        grounding=grounding,
        comparison=comparison,
        tco=tco,
        safety_memory=safety_memory,
        sales=sales,  # NEW
        overall=overall,
        cases=cases_summary,
    )


def generate_markdown_report(report: FullReport) -> str:
    """Generate Markdown report complying with exact specified structure."""
    lines: list[str] = [
        "# Golden Evaluation Report",
        "",
        "## 1. Run Summary",
        f"- **Timestamp**: `{report.timestamp}`",
        f"- **Command**: `{report.command}`",
        f"- **Dataset Path**: `{report.dataset_path}`",
        f"- **Dataset Version**: `{report.dataset_version}`",
        f"- **Total Cases**: {report.overall.total}",
        f"- **Executed**: {report.overall.executed}",
        f"- **Passed**: {report.overall.passed}",
        f"- **Failed**: {report.overall.failed}",
        f"- **Errors**: {report.overall.errors}",
        f"- **Skipped**: {report.overall.skipped}",
        f"- **Overall Pass Rate**: `{report.overall.pass_rate:.1f}%`",
        "",
        "## 2. Metrics by Group",
        "",
        "| Group | Total | Executed | Passed | Failed | Errors | Skipped | Pass Rate |",
        "|---|---|---|---|---|---|---|---|",
    ]

    all_groups = [
        report.profile,
        report.hard_constraint,
        report.grounding,
        report.comparison,
        report.tco,
        report.safety_memory,
        report.sales,
    ]
    # Filter groups that were part of this run (or show all if full run)
    for g in all_groups:
        if g.total > 0:
            lines.append(
                f"| **{g.group_name}** | {g.total} | {g.executed} | {g.passed} | {g.failed} | {g.errors} | {g.skipped} | {g.pass_rate:.1f}% |"
            )

    o = report.overall
    lines.append(
        f"| **Overall** | {o.total} | {o.executed} | {o.passed} | {o.failed} | {o.errors} | {o.skipped} | {o.pass_rate:.1f}% |"
    )

    lines.extend([
        "",
        "## 3. Case Results",
        "",
        "| Case | Group | Status | Failed Assertions | Error |",
        "|---|---|---|---|---|",
    ])

    for c in report.cases:
        fa_text = "<br>".join(c.failed_assertions) if c.failed_assertions else "None"
        err_text = c.error_message or "None"
        lines.append(f"| `{c.case_id}` | {c.group} | **{c.status}** | {fa_text} | {err_text} |")

    # Section 4: Failed Cases
    lines.extend([
        "",
        "## 4. Failed Cases",
    ])
    failed_cases = [c for c in report.cases if c.status == "FAIL"]
    if not failed_cases:
        lines.append("\n*No failed cases in this run.*")
    else:
        for c in failed_cases:
            lines.extend([
                f"\n### Case `{c.case_id}` ({c.group})",
                f"- **Reason**: {c.reason}",
                "- **Failed Assertions**:",
            ])
            for fa in c.failed_assertions:
                lines.append(f"  - ❌ {fa}")
            lines.extend([
                "- **Expected**:",
                "```json",
                json.dumps(c.expected, ensure_ascii=False, indent=2),
                "```",
                "- **Actual**:",
                "```json",
                json.dumps(c.actual, ensure_ascii=False, indent=2),
                "```",
            ])

    # Section 5: Error Cases
    lines.extend([
        "",
        "## 5. Error Cases",
    ])
    error_cases = [c for c in report.cases if c.status == "ERROR"]
    if not error_cases:
        lines.append("\n*No error cases in this run.*")
    else:
        for c in error_cases:
            lines.extend([
                f"\n### Case `{c.case_id}`",
                f"- **Error Type**: `{c.error_type or 'UnknownError'}`",
                f"- **Error Message**: {c.error_message or 'Unknown'}",
                f"- **Execution Stage**: `{c.execution_stage or 'unknown'}`",
            ])

    # Section 6: Skipped Cases
    lines.extend([
        "",
        "## 6. Skipped Cases",
    ])
    skipped_cases = [c for c in report.cases if c.status == "SKIP"]
    if not skipped_cases:
        lines.append("\n*No skipped cases in this run.*")
    else:
        for c in skipped_cases:
            lines.append(f"- **`{c.case_id}`**: {c.skip_reason or 'Skipped'}")

    # Section 7: Detailed Execution Evidence
    lines.extend([
        "",
        "## 7. Detailed Execution Evidence",
    ])
    executed_cases = [c for c in report.cases if c.status != "SKIP"]
    if not executed_cases:
        lines.append("\n*No execution evidence available.*")
    else:
        for c in executed_cases:
            lines.extend([
                f"\n### Evidence for `{c.case_id}`",
                f"- **Evaluator Result**: **{c.status}** ({c.duration_seconds:.3f}s)",
                "- **Tool Calls**:",
                "```json",
                json.dumps(c.tool_calls, ensure_ascii=False, indent=2),
                "```",
                "- **Structured Output**:",
                "```json",
                json.dumps(c.structured_output, ensure_ascii=False, indent=2),
                "```",
                "- **Relevant Normalized State**:",
                "```json",
                json.dumps(c.actual, ensure_ascii=False, indent=2),
                "```",
            ])

    return "\n".join(lines)


def format_terminal_report(report: FullReport) -> str:
    """Format an easy-to-read ASCII report table for terminal output."""
    lines: list[str] = [
        "=" * 100,
        "                                AUTO GOLDEN RUNNER REPORT                               ",
        "=" * 100,
    ]
    if report.dataset_version:
        lines.append(f"Dataset: {report.dataset_path} ({report.dataset_version}) | Timestamp: {report.timestamp}")
        lines.append(f"Command: {report.command}")
        lines.append("-" * 100)

    lines.extend([
        "CASE RESULTS:",
        f"{'CASE_ID':<8} | {'GROUP':<16} | {'STATUS':<7} | {'FAILED_ASSERTIONS / ERROR'}",
        "-" * 100,
    ])

    for c in report.cases:
        if c.status == "FAIL" and c.failed_assertions:
            msg = "; ".join(c.failed_assertions)
        elif c.status == "ERROR":
            msg = c.error_message or "Error"
        elif c.status == "SKIP":
            msg = c.skip_reason or "Skipped"
        else:
            msg = "None"

        if len(msg) > 62:
            msg = msg[:59] + "..."

        lines.append(f"{c.case_id:<8} | {c.group:<16} | {c.status:<7} | {msg}")

    lines.extend([
        "=" * 100,
        "METRICS BREAKDOWN:",
        "-" * 100,
        f"{'Group':<22} | {'Total':>5} | {'Executed':>8} | {'Passed':>6} | {'Failed':>6} | {'Errors':>6} | {'Skipped':>7} | {'Pass Rate':>9}",
        "-" * 100,
    ])

    all_groups = [
        report.profile,
        report.hard_constraint,
        report.grounding,
        report.comparison,
        report.tco,
        report.safety_memory,
        report.sales,
    ]
    for g in all_groups:
        if g.total > 0:
            lines.append(
                f"{g.group_name:<22} | {g.total:>5} | {g.executed:>8} | {g.passed:>6} | {g.failed:>6} | {g.errors:>6} | {g.skipped:>7} | {g.pass_rate:>8.1f}%"
            )

    lines.append("-" * 100)
    o = report.overall
    lines.append(
        f"{'Overall':<22} | {o.total:>5} | {o.executed:>8} | {o.passed:>6} | {o.failed:>6} | {o.errors:>6} | {o.skipped:>7} | {o.pass_rate:>8.1f}%"
    )
    lines.append("=" * 100)

    return "\n".join(lines)


def write_reports(
    report: FullReport,
    md_path: Path | str = "eval/reports/golden_eval_report.md",
    json_path: Path | str = "eval/reports/golden_eval_report.json",
) -> tuple[Path, Path]:
    """Write both Markdown and JSON reports with consistent overwrite strategy."""
    p_md = Path(md_path)
    p_json = Path(json_path)

    p_md.parent.mkdir(parents=True, exist_ok=True)
    p_json.parent.mkdir(parents=True, exist_ok=True)

    # 1. Write Markdown
    md_content = generate_markdown_report(report)
    with open(p_md, "w", encoding="utf-8") as f:
        f.write(md_content)

    # 2. Write JSON
    with open(p_json, "w", encoding="utf-8") as f:
        json.dump(report.model_dump(), f, ensure_ascii=False, indent=2)

    return p_md, p_json
