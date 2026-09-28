# Eval Infrastructure (World-Class Edition)

Production-grade evaluation harness for the VinFast AI Copilot agent.

## Components

### 1. CLI Runner — `scripts/run_golden_eval.py`

```bash
# Run full eval
python scripts/run_golden_eval.py

# Run a specific group
python scripts/run_golden_eval.py --group hard_constraint

# Run with regression detection (CI mode)
python scripts/run_golden_eval.py \
  --baseline eval/baselines/main.json \
  --fail-on-regression

# Save current run as new baseline
python scripts/run_golden_eval.py --save-baseline --baseline eval/baselines/main.json

# JSON output for piping into other tools
python scripts/run_golden_eval.py --json-output > eval/results.json
```

Exit codes:
- `0`: all good
- `1`: eval error (dataset missing, runner exception)
- `2`: regression detected (only with `--fail-on-regression`)

### 2. Streamlit Dashboard — `eval/dashboard/app.py`

```bash
streamlit run eval/dashboard/app.py
```

Features:
- Summary cards (total/passed/failed/latency)
- Group breakdown bar chart with color-coded health
- Case table with multi-select filters
- Drill-down: summary, tool calls, structured output, expected vs actual
- Regression panel (vs selectable baseline)
- Pass-rate trend chart over recent runs
- One-click run new eval from the browser

### 3. GitHub Actions — `.github/workflows/golden-eval.yml`

Triggers:
- Every push to `main`/`develop` that touches `src/`, `eval/`, or `ml/`
- Every PR to `main` that touches those paths

Behavior:
- Boots ephemeral Postgres, runs migrations, seeds catalog
- Downloads LTR model if present
- Runs full Golden Eval (16 cases)
- Compares against `eval/baselines/main.json`
- Posts PR comment with summary
- Fails the build if regression detected

### 4. Regression Detection — `eval/runner/regression.py`

```python
from eval.runner.regression import detect_regression, format_regression_report
import json

current = json.loads(open("eval/reports/latest.json").read())
report = detect_regression(current, "eval/baselines/main.json")
print(format_regression_report(report))
```

Detects:
- **Regressions** (PASS → FAIL/ERROR)
- **Improvements** (FAIL/ERROR → PASS)
- **Pass rate delta** (overall)
- Per-case failure assertions that changed

## Datasets

`eval/Golden/golden_cases_16.json` — 16 hand-crafted golden cases covering:
- Profile extraction (4 cases: GC-01, 02, 06, 12)
- Hard constraints (3 cases: GC-03, 04, 11)
- Grounding (3 cases: GC-07, 08, 09)
- Comparison & Range (2 cases: GC-05, 10)
- Deterministic TCO (1 case: GC-13)
- Safety & Memory (3 cases: GC-14, 15, 16)

Each case asserts both expected behavior and (where applicable) required artifacts
(extracted profile fields, recommended variants, conflicts).

## Baselines

`eval/baselines/main.json` — golden baseline for `main` branch.
Updated by merging PRs that explicitly improve the eval pass rate.

To rotate the baseline:
```bash
python scripts/run_golden_eval.py --save-baseline --baseline eval/baselines/main.json
```
