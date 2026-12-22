"""Offline deterministic catalog and answer grounding regression."""

import json
from pathlib import Path

from sqlalchemy import select

from src.database import get_session_factory
from src.models.catalog import CatalogFact, Source
from src.services.grounded_answers import answer, format_vnd

DATASET = Path("eval/Golden/catalog_factual_50.json")


def run() -> tuple[int, list[str]]:
    dataset = json.loads(DATASET.read_text(encoding="utf-8"))
    cases = dataset["cases"]
    failures = []
    with get_session_factory()() as db:
        for case in cases:
            fact = db.scalar(select(CatalogFact).where(
                CatalogFact.vehicle_variant_id == case["variant_id"],
                CatalogFact.attribute == case["attribute"],
                CatalogFact.source_id == case["source_id"],
            ))
            source = db.get(Source, case["source_id"])
            if fact is None and case.get("verification_status") == "missing" and case["expected_value"] is None:
                if "chưa có dữ liệu" not in answer(case["question"], db=db):
                    failures.append(f"{case['id']}: missing specification was fabricated")
                continue
            if fact is None or source is None:
                failures.append(f"{case['id']}: fact or source missing")
                continue
            if case["expected_value"] is None:
                response = answer(case["question"], db=db)
                if fact.value_numeric is not None or fact.verification_status.lower() != case["verification_status"].lower() or "chưa có dữ liệu" not in response:
                    failures.append(f"{case['id']}: unresolved configuration was presented as a scalar fact")
                continue
            if (float(fact.value_numeric) != float(case["expected_value"])
                    or fact.unit != case["unit"]
                    or fact.verification_status.lower() != "verified"
                    or source.url != case["source_url"]):
                failures.append(f"{case['id']}: catalog value or provenance changed")
                continue
            response = answer(case["question"], db=db)
            # Prices are shown as "285 triệu"; other numbers as plain values like "215".
            value = format_vnd(case["expected_value"]) if case["unit"] == "VND" else f"{float(case['expected_value']):g}"
            if value not in response or case["source_url"] not in response:
                failures.append(f"{case['id']}: answer omitted exact value or source")
        for case in dataset["reused_legacy_cases"]:
            response = answer(case["question"], db=db)
            if not all(str(fragment) in response for fragment in case["expected_answer_contains"]):
                failures.append(f"{case['id']}: legacy exact claim regressed")
    return len(cases) + len(dataset["reused_legacy_cases"]), failures


if __name__ == "__main__":
    count, failures = run()
    for failure in failures:
        print(failure)
    print(f"Factual grounding: {count - len(failures)}/{count} passed")
    raise SystemExit(1 if failures else 0)
