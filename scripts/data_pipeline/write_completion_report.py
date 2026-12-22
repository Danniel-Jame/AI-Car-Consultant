"""Write the completion handback with fixed-registry before/after metrics."""
import json
from pathlib import Path

from scripts.data_pipeline.completeness import ROOT, generate, inspect_evidence, summary
from scripts.data_pipeline.field_registry import evidence_state, priority

DATA = ROOT / "data"


def baseline_summary(before, after):
    sources = json.loads((DATA / "normalized/sources.json").read_text(encoding="utf-8"))["sources"]
    source_map = {s["source_id"]: s for s in sources}
    archived = set()
    for path in (DATA / "raw").rglob("*.json"):
        row = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(row, dict) and row.get("source_id"):
            archived.add(row["source_id"])
    cells = []
    for variant in before["variants"]:
        index = {c["field"]: c for c in variant["fields"]}
        for field in after["registry"]:
            cell = index.get(field, {"field": field, "state": "MISSING_SOURCE", "priority": priority(field), "evidence": []})
            state = cell["state"]
            if variant.get("status") == "SUPERSEDED":
                state = "SUPERSEDED"
            elif state == "VERIFIED":
                rows = inspect_evidence(cell["evidence"], DATA, source_map, archived)
                # Collections of choices/contextual policies are not scalar contradictions.
                if field in {"colors", "vehicle_warranty", "battery_warranty"}:
                    state = "VERIFIED" if any(evidence_state([r]) == "VERIFIED" for r in rows) else "UNVERIFIED"
                else:
                    state = evidence_state(rows)
            cells.append({**cell, "state": state})
    return summary(cells)


def main():
    report = generate()
    before = json.loads((DATA / "quality/completeness_before.json").read_text(encoding="utf-8"))
    baseline = baseline_summary(before, report)
    comparison = {"method": "Same final registry and capture-availability rule applied to retained pre-pass evidence; additional keys absent before are source gaps. Original declared coverage used a smaller registry and did not require available captures, so it is not directly comparable.",
                  "before": {k: v for k, v in baseline.items() if k != "remaining_priority_fields"},
                  "after": {k: v for k, v in report["summary"].items() if k != "remaining_priority_fields"}}
    (DATA / "quality/completeness_comparison.json").write_text(json.dumps(comparison, indent=2) + "\n", encoding="utf-8")
    lines = ["# Data normalization completion pass — partial result", "", "2026-10-02. No commit, push, merge, rebase, or destructive Git operations.", "",
             "Acceptance remains open: unavailable historical evidence, current PostgreSQL source-ID limits, and unresolved comparison-critical fields prevent completion.", "",
             "## A–B. Coverage and canonical aliases", "",
             "The checkout contained no executable occurrence of `battery_capacity_usable_kwh`; the new canonical registry maps that stale name to `battery_usable_kwh`, with a populated-battery regression. Input-only mappings also cover `ac_charge_power_kw` → `ac_max_kw`, `dc_charge_power_kw` → `dc_max_kw`, `trunk_capacity_l` → `cargo_capacity_l`, and `list_vnd` → `list_price_vnd`. Existing consumer names are retained; serving facts contain no duplicate aliases.", "",
             "Coverage now reports VERIFIED, NOT_NORMALIZED, MISSING_SOURCE, CONFLICT, NOT_APPLICABLE, SUPERSEDED and UNVERIFIED at model and variant levels. NULL and False/zero differ. Inapplicable and superseded cells leave the denominator. Unavailable captures demote retained declared claims to UNVERIFIED in the report; source data is preserved. A locally available capture is necessary, but semantic audit is a separate gate.", "",
             "## C–D. VF 2 and VF MPV 7", "",
             "10 VF 2 and 22 VF MPV 7 feature states were normalized from recovered manufacturer PDFs. Each reviewed source phrase is checked against its exact PDF page before writing. Canonical keys, categories, source text, edition context and variant applicability are retained. No features were inferred from another vehicle or from omission in a brochure. VF 2's 7-inch instrument display is represented separately from infotainment. Software activation caveats remain in MPV 7 source context.", "",
             "## E–G. Nerio, charging and colors", "",
             "The recovered Nerio product page directly confirms 41.9 kWh usable battery, 60 kW maximum DC and 27 minutes over 10–70% SOC. The populated total-battery conflict is now NULL with retained candidates. Existing dealer-mirror 11 kW AC and the cached manufacturer brochure's 6.6 kW are retained as a conflict; both contexts/sources survive.", "",
             "Two official Nerio exterior/banner assets were recovered. Earlier catalog counts are not supported by the present asset inventory. Nerio's five pre-existing color entries remain preserved; the old brochure URLs return 404, so source-type/swatches/current-edition verification remains open. No new color words or sampled hex values were invented. Eight pre-existing VF e34 exterior names were re-grounded in an official historical palette, with four official image URLs and NULL hex values. Prior provenance is retained. Color count stays 106.", "",
             "VF 3 and VF e34 charger/station ratings were not substituted for maximum vehicle acceptance. VF 9's official FAQ defers maximum DC power. EC Van AC maximum remains unconfirmed in inspected sources. No time-to-power calculation was performed.", "",
             "## H–I. Policies and VF 7 AWD price", "",
             "Policy capture/version/usage context is retained. VF 2's unconfirmed separate battery warranty is quarantined as a candidate rather than published as a verified duration. A generic MiniCar policy or old VF 8 schedule does not establish model-specific applicability. VF 8 new-generation maintenance remains unconfirmed. The official dated VF 7 AWD option surcharge is not a separate current Plus AWD MSRP; that variant remains unpriced.", "",
             "## J–L. Images, conflicts, Lac Hong and trunk semantics", "",
             "Image metrics count existing local serving assets by hash, with exterior, interior, banner, color-specific, technical and lifestyle categories. Two new Nerio assets increase normalized asset count from 60 to 62; no interior image was falsely classified. Local guards reject duplicate image content per model, canonical feature keys, conflict scalars and incorrect charging units. Raw data is excluded from Docker context. Git ignore policy is retained.", "",
             "Lac Hong 800S/900S receive no inferred colors, interior images, specs or policies. Existing announcement candidates are kept separately from scalar factual values. They remain LOW_COVERAGE_EARLY_PUBLIC_DATA. Existing 900LX claims are retained but are unverified in the report when their captures are absent. Existing trunk claims remain source-associated; no additional trunk value was estimated. Most stored trunk values lack measurement-standard metadata and require original-source semantic review before uniform comparison.", "",
             "## M. Coverage before and after", "",
             f"With {len(report['registry'])} fixed canonical fields, capture-aware coverage changes from **{baseline['verified_coverage_pct']}%** to **{report['summary']['verified_coverage_pct']}%**. Both use {report['summary']['applicable_count']} applicable variant cells. The earlier {before['summary']['verified_coverage_pct']}% measured declared statuses on a smaller registry and must not be interpreted as source-reverified coverage.", "",
             "| Model | Verified % | Not normalized | Missing source | Conflicts | Unverified | Local images |",
             "|---|---:|---:|---:|---:|---:|---:|"]
    for row in report["models"]:
        c = row["counts"]
        lines.append(f"| {row['vehicle_id']} | {row['verified_coverage_pct']} | {c['NOT_NORMALIZED']} | {c['MISSING_SOURCE']} | {c['CONFLICT']} | {c['UNVERIFIED']} | {row['images']['total']} |")
    lines += ["", "### Variant-level gaps", "", "Counts below use the same fixed denominator. Missing priority fields include retained claims whose source captures are unavailable.", ""]
    for model in report["models"]:
        lines += [f"#### {model['vehicle_id']}", ""]
        for row in (v for v in report["variants"] if v["vehicle_id"] == model["vehicle_id"]):
            c = row["counts"]
            gaps = [f"{g['field']} ({g['state']})" for g in row["remaining_priority_fields"] if g["priority"] == 1]
            lines += [f"- **{row['variant_id']}**: verified {row['verified_coverage_pct']}%; NOT_NORMALIZED {c['NOT_NORMALIZED']}; MISSING_SOURCE {c['MISSING_SOURCE']}; CONFLICT {c['CONFLICT']}; UNVERIFIED {c['UNVERIFIED']}; SUPERSEDED {c['SUPERSEDED']}.",
                      "  Priority 1: " + (", ".join(gaps) if gaps else "none") + "."]
        lines.append("")
    lines += ["## N. Observed validation", "",
              "- New regressions: 16 passed (`pytest tests/data_pipeline/test_completeness.py`).",
              "- Pipeline validator, validated serving rebuild and canonical coverage generator: passed; unpriced variants and unmapped parts remain warnings.",
              "- Baseline full suite: 190 passed, 5 failed, 7 errors. Earlier focused baseline: 16 passed, 5 failed, 6 errors.",
              "- Full suite after implementation: **211 passed, 1 failed, 1 error in 93.93s** (`output/data-quality-full-after.txt`). The remaining failure is the strict evidence audit; PostgreSQL E2E setup fails on source IDs longer than 64 characters.",
              "- Strict evidence audit remains INVALID: missing raw captures/images and existing schema-specific reconciliation errors. Its checks were not bypassed.",
              "- `python -m scripts.run_factual_eval`: 52/52 passed against the existing configured database. The rebuilt serving catalog evaluated in isolated SQLite gives 32/52: eighteen source-ID/fixture mismatches and two already-populated dimensions expected missing by stale fixtures. The pre-pass canonical evidence carries the same values and source IDs for these cases. The configured-database result alone does not prove the new snapshot passes factual acceptance.",
              "", "## O. Remaining priorities", "",
              "1. Restore historical raw captures and image metadata; resolve semantic provenance audit before calling retained claims verified. Product_specs.json is absent in this checkout. Validate source IDs against PostgreSQL's 64-character contract; seven existing source IDs exceed it. Resolve factual fixture/source alignment against actual source evidence, without inventing compatibility facts.",
              "2. Compare/TCO/detail: distinct VF7 AWD price; VF3/EC Van/VF e34 maximum AC; VF9/VF e34 maximum DC; Nerio AC/battery conflicts; feature normalization gaps; Lac Hong early-public-data gaps. Restore trunk measurement semantics and color edition applicability.",
              "3. Model-specific maintenance schedules and separately supported VF2 battery warranty. Keep commercial exceptions and dated policy history separate.",
              "4. Restore missing original image inventory, then enrich low-coverage models and classify additional interior assets from direct official sources.",
              "", "Local validation is integrated into pipeline --validate and exercised positively and negatively. No hooks or CI settings were installed or changed; CI execution and branch protection were not verified.", ""]
    path = ROOT / "docs/data-normalization-gap-report.md"
    path.write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({"before_pct": baseline["verified_coverage_pct"], "after_pct": report["summary"]["verified_coverage_pct"], "models": len(report["models"]), "variants": len(report["variants"])}))


if __name__ == "__main__":
    main()
