"""Streamlit Eval Dashboard for VinFast AI Copilot.

World-class observability for Golden Eval runs:
- Run new eval from the browser
- Compare current vs baseline (regression detection)
- Drill down into individual cases (structured output, assertions, timing)
- Charts: pass rate over time, group breakdown, latency distribution

Run with:
    streamlit run eval/dashboard/app.py

The dashboard uses the existing eval infrastructure (no new code paths).
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

# Make eval runner importable
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from eval.runner.regression import detect_regression  # noqa: E402

REPORTS_DIR = PROJECT_ROOT / "eval/reports"
BASELINES_DIR = PROJECT_ROOT / "eval/baselines"
GOLDEN_DIR = PROJECT_ROOT / "eval/Golden"

# Safety: ensure GOLDEN_DIR is always inside the project tree — prevents path
# traversal attacks if this constant is ever refactored to read from env/config.
assert GOLDEN_DIR.resolve().is_relative_to(PROJECT_ROOT.resolve()), (
    f"GOLDEN_DIR ({GOLDEN_DIR}) must be inside PROJECT_ROOT ({PROJECT_ROOT})"
)

ALLOWED_ADAPTERS = {"direct", "api"}
ALLOWED_GROUPS = {"all", "profile", "hard_constraint"}

# Resource exhaustion guard: cap limit and prevent concurrent eval runs
MAX_EVAL_LIMIT = 50  # Never allow more than 50 LLM calls in a single dashboard run
_eval_running = False  # Streamlit is single-threaded per session; used as concurrency flag

# Color palette (VinFast-style: deep blue + accent orange)
PALETTE = {
    "PASS": "#10b981",     # emerald
    "FAIL": "#ef4444",     # red
    "ERROR": "#f59e0b",    # amber
    "SKIP": "#64748b",     # slate
    "primary": "#146cff",  # VinFast blue
    "accent": "#f97316",   # orange
}


def list_reports() -> list[Path]:
    """List all JSON eval reports, sorted newest first."""
    if not REPORTS_DIR.exists():
        return []
    return sorted(REPORTS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)


def list_baselines() -> list[Path]:
    if not BASELINES_DIR.exists():
        return []
    return sorted(BASELINES_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)


def load_report(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def render_header(report: dict | None) -> None:
    st.markdown(
        f"""
        <div style="background: linear-gradient(135deg, {PALETTE['primary']} 0%, #0a3a99 100%);
                    padding: 24px 32px; border-radius: 12px; color: white; margin-bottom: 24px;">
            <h1 style="margin: 0; font-size: 28px;">VinFast AI Copilot — Eval Dashboard</h1>
            <p style="margin: 8px 0 0 0; opacity: 0.85; font-size: 14px;">
                LangGraph Agent · Two-Stage Recommender (Heuristic + LTR Rerank) · BGE-M3 Retrieval
            </p>
        </div>
        """,
        unsafe_allow_html=True,
    )


def render_summary_cards(report: dict) -> None:
    overall = report.get("overall", {})
    cases = report.get("cases", [])

    cols = st.columns(5)
    with cols[0]:
        st.metric("Total Cases", overall.get("total", 0))
    with cols[1]:
        delta_pct = None
        if "previous_pass_rate" in st.session_state:
            delta_pct = overall.get("pass_rate", 0) - st.session_state.previous_pass_rate
        st.metric("Pass Rate", f"{overall.get('pass_rate', 0):.1f}%",
                  delta=f"{delta_pct:+.1f}pp" if delta_pct is not None else None,
                  delta_color="normal")
    with cols[2]:
        st.metric("Passed", overall.get("passed", 0))
    with cols[3]:
        st.metric("Failed", overall.get("failed", 0))
    with cols[4]:
        avg_duration = (
            sum(c.get("duration_seconds", 0) for c in cases) / max(len(cases), 1)
        )
        st.metric("Avg Latency", f"{avg_duration:.2f}s")


def render_group_breakdown(report: dict) -> None:
    """Group-level pass-rate bar chart."""
    groups = [
        report.get("profile"),
        report.get("hard_constraint"),
        report.get("grounding"),
        report.get("comparison"),
        report.get("tco"),
        report.get("safety_memory"),
    ]
    rows = [g for g in groups if g and g.get("total", 0) > 0]

    if not rows:
        return

    df = pd.DataFrame([
        {
            "Group": g["group_name"],
            "Pass Rate": g["pass_rate"],
            "Passed": g["passed"],
            "Failed": g["failed"],
            "Errors": g["errors"],
            "Skipped": g["skipped"],
        }
        for g in rows
    ])

    st.subheader("Pass Rate by Group")

    fig = go.Figure()
    fig.add_trace(go.Bar(
        x=df["Group"], y=df["Pass Rate"],
        marker_color=[PALETTE["PASS"] if v >= 80 else (PALETTE["accent"] if v >= 50 else PALETTE["FAIL"])
                      for v in df["Pass Rate"]],
        text=[f"{v:.0f}%" for v in df["Pass Rate"]],
        textposition="outside",
    ))
    fig.update_layout(
        yaxis_title="Pass Rate (%)",
        yaxis_range=[0, 105],
        height=320,
        margin=dict(l=20, r=20, t=20, b=20),
        plot_bgcolor="rgba(0,0,0,0)",
    )
    st.plotly_chart(fig, use_container_width=True)

    # Detailed group table
    with st.expander("Detailed Group Metrics", expanded=False):
        st.dataframe(
            df.style.background_gradient(subset=["Pass Rate"], cmap="RdYlGn", vmin=0, vmax=100),
            use_container_width=True,
        )


def render_case_table(report: dict) -> None:
    """Interactive table of all cases with filters."""
    st.subheader("Case Results")

    cases = report.get("cases", [])
    if not cases:
        st.info("No cases in this report.")
        return

    df = pd.DataFrame([
        {
            "Case": c["case_id"],
            "Group": c["group"],
            "Status": c["status"],
            "Duration (s)": c.get("duration_seconds", 0),
            "Failed Assertions": len(c.get("failed_assertions", [])),
            "Reason": c.get("reason", "")[:120],
        }
        for c in cases
    ])

    # Filters
    col1, col2 = st.columns(2)
    with col1:
        status_filter = st.multiselect(
            "Status", options=df["Status"].unique(),
            default=list(df["Status"].unique()),
        )
    with col2:
        group_filter = st.multiselect(
            "Group", options=df["Group"].unique(),
            default=list(df["Group"].unique()),
        )

    filtered = df[df["Status"].isin(status_filter) & df["Group"].isin(group_filter)]

    # Color-code status
    def color_status(val: str) -> str:
        color = PALETTE.get(val, "#000")
        return f"background-color: {color}33; color: {color}; font-weight: 600;"

    styled = filtered.style.map(color_status, subset=["Status"])
    st.dataframe(styled, use_container_width=True, height=400)

    # Drill-down
    st.subheader("Drill-down")
    selected = st.selectbox(
        "Select case to inspect",
        options=df["Case"].tolist(),
    )
    if selected:
        case = next((c for c in cases if c["case_id"] == selected), None)
        if case:
            render_case_detail(case)


def render_case_detail(case: dict) -> None:
    """Detailed view of a single case."""
    tab1, tab2, tab3, tab4 = st.tabs(["Summary", "Tool Calls", "Structured Output", "Expected vs Actual"])

    with tab1:
        st.markdown(f"### {case['case_id']} — `{case['group']}`")
        status_color = PALETTE.get(case["status"], "#000")
        st.markdown(
            f"<span style='background-color: {status_color}33; color: {status_color}; "
            f"padding: 4px 12px; border-radius: 4px; font-weight: 600;'>{case['status']}</span>",
            unsafe_allow_html=True,
        )
        st.markdown(f"**Duration:** {case.get('duration_seconds', 0):.3f}s")
        st.markdown(f"**Reason:** {case.get('reason', 'N/A')}")

        if case.get("failed_assertions"):
            st.markdown("**Failed Assertions:**")
            for fa in case["failed_assertions"]:
                st.markdown(f"- ❌ {fa}")

        if case.get("error_message"):
            st.markdown("**Error:**")
            st.code(case["error_message"], language="text")

    with tab2:
        tool_calls = case.get("tool_calls", [])
        if tool_calls:
            st.json(tool_calls)
        else:
            st.info("No tool calls recorded.")

    with tab3:
        structured = case.get("structured_output", {})
        if structured:
            st.json(structured)
        else:
            st.info("No structured output.")

    with tab4:
        col1, col2 = st.columns(2)
        with col1:
            st.markdown("**Expected:**")
            st.json(case.get("expected", {}))
        with col2:
            st.markdown("**Actual:**")
            st.json(case.get("actual", {}))


def render_regression_panel(current_report: dict, baseline_path: Path | None) -> None:
    """Show regression analysis against a baseline."""
    if not baseline_path or not baseline_path.exists():
        st.info("No baseline selected — pick one from the sidebar to enable regression analysis.")
        return

    try:
        reg = detect_regression(current_report, baseline_path)
        st.session_state.previous_pass_rate = reg.baseline_pass_rate
    except Exception as exc:
        st.error(f"Regression analysis failed: {exc}")
        return

    if reg.is_regression:
        st.error(f"### ⛔ Regression Detected\n{reg.summary}")
    else:
        st.success(f"### ✓ No Regression\n{reg.summary}")

    col1, col2, col3 = st.columns(3)
    with col1:
        st.metric("Regressions", len(reg.regressions))
    with col2:
        st.metric("Improvements", len(reg.improvements))
    with col3:
        st.metric("Unchanged", reg.unchanged)

    if reg.regressions:
        with st.expander(f"🔻 {len(reg.regressions)} Regression(s)", expanded=True):
            for change in reg.regressions:
                st.markdown(
                    f"- **{change.case_id}**: `{change.baseline_status}` → "
                    f"`{change.current_status}`"
                )
                for fa in change.current_failed:
                    st.markdown(f"  - {fa}")

    if reg.improvements:
        with st.expander(f"🔺 {len(reg.improvements)} Improvement(s)", expanded=False):
            for change in reg.improvements:
                st.markdown(
                    f"- **{change.case_id}**: `{change.baseline_status}` → `{change.current_status}`"
                )


def render_run_panel() -> None:
    """Panel to trigger a new eval run."""
    st.subheader("Run New Evaluation")

    datasets = sorted(p.name for p in GOLDEN_DIR.glob("*.json")) if GOLDEN_DIR.exists() else []
    if not datasets:
        st.error("No golden datasets found.")
        return

    col1, col2 = st.columns(2)
    with col1:
        dataset = st.selectbox("Dataset", options=datasets)
    with col2:
        adapter = st.selectbox("Adapter", options=sorted(ALLOWED_ADAPTERS), index=0)

    col3, col4 = st.columns(2)
    with col3:
        group = st.selectbox("Group", options=sorted(ALLOWED_GROUPS), index=0)
    with col4:
        limit = st.number_input("Limit (cases)", min_value=1, max_value=200, value=16)

    if st.button("🚀 Run Eval", type="primary"):
        global _eval_running
        if _eval_running:
            st.warning("⏳ Another eval run is already in progress. Please wait.")
            return

        # Validate inputs strictly against allowlists to prevent injection or unexpected arguments
        if adapter not in ALLOWED_ADAPTERS:
            st.error(f"Invalid adapter: {adapter}. Allowed: {', '.join(sorted(ALLOWED_ADAPTERS))}")
            return
        if group not in ALLOWED_GROUPS:
            st.error(f"Invalid group: {group}. Allowed: {', '.join(sorted(ALLOWED_GROUPS))}")
            return
        if not dataset or dataset not in datasets or Path(dataset).name != dataset:
            st.error("Invalid dataset selection.")
            return

        # Strict validation on dataset filename to prevent command or argument injection
        if not re.match(r"^[a-zA-Z0-9][a-zA-Z0-9_-]*\.json$", dataset):
            st.error("Invalid dataset filename. Must be alphanumeric and end with .json")
            return

        dataset_path = (GOLDEN_DIR / dataset).resolve()
        if not dataset_path.is_file() or not dataset_path.is_relative_to(GOLDEN_DIR.resolve()):
            st.error("Dataset file path is invalid or outside allowed directory.")
            return

        try:
            val_limit = int(limit)
            if not (1 <= val_limit <= MAX_EVAL_LIMIT):
                st.error(f"Limit must be between 1 and {MAX_EVAL_LIMIT} to prevent resource exhaustion.")
                return
        except (ValueError, TypeError):
            st.error("Invalid limit value.")
            return

        _eval_running = True
        with st.spinner("Running eval... this can take a few minutes."):
            try:
                import asyncio
                import concurrent.futures

                from scripts.run_golden_eval import run_evaluation

                def _run_in_worker():
                    return asyncio.run(
                        run_evaluation(
                            dataset_path=dataset_path,
                            adapter=adapter,
                            group=group,
                            limit=val_limit,
                        )
                    )

                with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                    eval_res = pool.submit(_run_in_worker).result(timeout=900)

                exit_code = eval_res.get("exit_code", 0)
                if exit_code == 0:
                    st.success("✓ Eval completed!")
                    st.balloons()
                    st.rerun()
                else:
                    err_msg = eval_res.get("error", f"Exit code {exit_code}")
                    st.error(f"Eval completed with code {exit_code}: {err_msg}")
            except Exception as exc:
                st.error(f"Eval execution failed: {exc}")
            finally:
                _eval_running = False


def render_history(reports: list[Path]) -> None:
    """Pass-rate trend chart across reports."""
    if len(reports) < 2:
        return

    st.subheader("Pass Rate Trend")
    rows = []
    for p in reports[:30][::-1]:  # Last 30 reports, oldest first
        try:
            r = load_report(p)
            overall = r.get("overall", {})
            rows.append({
                "Timestamp": pd.to_datetime(r.get("timestamp", p.stat().st_mtime), unit="s", errors="coerce"),
                "Pass Rate": overall.get("pass_rate", 0),
                "Total": overall.get("total", 0),
                "Report": p.name,
            })
        except Exception:
            continue

    if not rows:
        return

    df = pd.DataFrame(rows)
    fig = px.line(
        df, x="Timestamp", y="Pass Rate",
        markers=True, title="Pass rate over recent runs",
        color_discrete_sequence=[PALETTE["primary"]],
    )
    fig.update_layout(yaxis_range=[0, 105], height=300, plot_bgcolor="rgba(0,0,0,0)")
    fig.add_hline(y=80, line_dash="dash", line_color=PALETTE["accent"],
                  annotation_text="Target: 80%")
    st.plotly_chart(fig, use_container_width=True)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    st.set_page_config(
        page_title="VinFast Eval Dashboard",
        page_icon="🚗",
        layout="wide",
    )

    render_header(None)

    # Sidebar
    with st.sidebar:
        st.markdown("## 📁 Reports")
        reports = list_reports()
        baselines = list_baselines()

        if not reports:
            st.warning("No reports yet. Run an eval first.")
            return

        report_path = st.selectbox(
            "Current Report",
            options=reports,
            format_func=lambda p: f"{p.name} ({p.stat().st_mtime:.0f})",
            index=0,
        )

        baseline_path = None
        if baselines:
            baseline_path = st.selectbox(
                "Baseline (for regression)",
                options=[None, *baselines],
                format_func=lambda p: "—" if p is None else f"{p.name}",
                index=0,
            )

        st.markdown("---")
        st.markdown("## ⚙️ Settings")
        st.caption("All data refreshes from disk on page reload.")

    # Load selected report
    if not report_path.exists():
        st.error(f"Report not found: {report_path}")
        return

    current_report = load_report(report_path)
    st.session_state.current_report = current_report

    render_summary_cards(current_report)
    render_regression_panel(current_report, baseline_path)
    render_group_breakdown(current_report)

    tab_cases, tab_run, tab_history = st.tabs(["📋 Cases", "🚀 Run", "📈 History"])
    with tab_cases:
        render_case_table(current_report)
    with tab_run:
        render_run_panel()
    with tab_history:
        render_history(reports)


if __name__ == "__main__":
    main()
