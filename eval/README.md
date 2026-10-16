# Evaluation Infrastructure

## Overview
The **Eval** package provides a production‑grade harness to validate the VinFast AI Copilot behavior across multiple functional domains. It ships with:
- A **CLI runner** (`scripts/run_golden_eval.py`) that executes a golden‑dataset and produces markdown and JSON reports.
- A **Streamlit dashboard** (`eval/dashboard/app.py`) for interactive inspection of results.
- GitHub Actions workflows for CI‑integrated regression detection.
- A set of **golden datasets** covering core MVP, sales flows, factual checks and large‑scale regression.

---

## Quick‑Start Workflow
```bash
# 1. Prepare the core 200‑case suite (optional, only needed once)
python scripts/prepare_golden_200.py

# 2. Merge the desired suites into a single dataset
python scripts/prepare_combined_dataset.py \
    eval/Golden/golden_cases_16.json \
    eval/Golden/golden_cases_200_prepared.json \
    eval/Golden/test_sales.json \
    --out eval/Golden/golden_combined_mvp.json \
    --clean-200   # apply cleaning to the 200‑case source

# 3. Trim to 50 MVP cases, clear assertions and add dummy sales cases
python scripts/adjust_test_cases_for_mvp.py

# 4. Run the evaluation
python scripts/run_golden_eval.py \
    --dataset eval/Golden/golden_combined_mvp.json \
    --report-md eval/results/report.md \
    --report-json eval/results/golden_eval_summary.json
```
All three scripts are idempotent; you can re‑run any step without side effects.

---

## Scripts
| Script | Purpose | Typical Invocation |
|--------|---------|--------------------|
| `scripts/prepare_golden_200.py` | Clean `golden_cases_200.json`, normalise fields and add required metadata. | `python scripts/prepare_golden_200.py` |
| `scripts/prepare_combined_dataset.py` | Merge an arbitrary list of golden JSON sources into a single dataset. Supports the `--clean-200` flag to apply the cleaning logic above. | See **Quick‑Start** step 2 |
| `scripts/adjust_test_cases_for_mvp.py` | Trim the combined dataset to **exactly 50 cases**, clear all `must_contain`/`must_not_contain`/`assertions`, pad with dummy *sales* cases and ensure dummy cases are marked as `sales`. | See **Quick‑Start** step 3 |
| `scripts/run_golden_eval.py` | Execute the dataset, produce markdown (`--report‑md`) and JSON (`--report‑json`) reports, optionally save or compare against a baseline. | See **Quick‑Start** step 4 |

---

## Running the Evaluation
The runner accepts the following flags (most common usage shown above):
- `--dataset <path>` – path to the golden JSON file.
- `--report-md <path>` – markdown report destination (`eval/results/report.md`).
- `--report-json <path>` – JSON summary destination (`eval/results/golden_eval_summary.json`).
- `--baseline <path>` – baseline JSON for regression detection.
- `--save-baseline` – overwrite the baseline with the current run.
- `--fail-on-regression` – exit code `2` if regression is detected (useful in CI).

Exit codes:
- `0` – success, no regression.
- `1` – evaluation error (missing dataset, runner exception).
- `2` – regression detected (when `--fail‑on‑regression` is used).

---

## Reporting & Dashboard
- **Markdown report**: `eval/results/report.md` – human‑readable summary, metrics table and per‑case status.
- **JSON summary**: `eval/results/golden_eval_summary.json` – machine‑readable snapshot consumed by the dashboard and CI.
- **Dashboard**: Run `streamlit run eval/dashboard/app.py` to explore the results interactively (pass/fail heatmaps, latency charts, regression view).

---

## Continuous Integration
The workflow `.github/workflows/golden-eval.yml` automatically:
1. Spins up a temporary Postgres instance.
2. Runs migrations and seeds the vehicle catalog.
3. Executes the **full Golden Eval** (default 16‑case suite).
4. Compares the JSON summary against `eval/baselines/main.json`.
5. Posts a PR comment with the pass‑rate and fails the build on regression.

---

## Datasets
| Dataset | Cases | Focus | Remarks |
|---------|-------|-------|--------|
| `eval/Golden/golden_cases_16.json` | 16 | Core MVP – profile, hard constraints, grounding, comparison, TCO, safety & memory. | Default CI suite. |
| `eval/Golden/golden_cases_200.json` | 200 | Full regression – price, variants, budget, family, charging, safety, ADAS, colors, warranties, sales policy, hallucination traps, etc. | Use with `prepare_combined_dataset.py --clean-200`. |
| `eval/Golden/test_sales.json` | 28 | Sales‑focused dialogs – objection handling, scenario planning, financial calculations, after‑sales, hand‑off. | Integrated in MVP via `adjust_test_cases_for_mvp.py`. |
| `eval/Golden/catalog_factual_50.json` | 50 | Fact‑checking against the vehicle catalog (prices, range, battery, dimensions). | Results stored in `eval/results/latest_run.json`; not directly used for the markdown report. |

---

## Baselines & Regression Detection
- Baseline file: `eval/baselines/main.json`. Updated when a new stable pass‑rate is released:
  ```bash
  python scripts/run_golden_eval.py --save-baseline --baseline eval/baselines/main.json
  ```
- Regression detection script (`eval/runner/regression.py`) compares the current JSON snapshot with the baseline and prints a human‑readable report.

---

## Maintaining the README
Whenever a new dataset, script, or CI change is introduced, update the relevant section above to keep the documentation in sync.

---

*Generated automatically by the evaluation infrastructure.*
