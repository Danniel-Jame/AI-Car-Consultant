"""Check legacy golden-set shape and exact claims against the controlled catalog."""

import json
from collections import Counter
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from eval.runner.loader import load_and_validate_dataset
from src.database import Base
from src.services.catalog_loader import load_catalog_document, read_catalog_document
from src.services.grounded_answers import answer, is_grounded_fallback


def main() -> None:
    legacy_16 = load_and_validate_dataset("eval/Golden/golden_cases_16.json")
    legacy_200 = json.loads(Path("eval/Golden/golden_cases_200.json").read_text(encoding="utf-8"))
    assert len(legacy_16.cases) == legacy_16.total_cases == 16
    assert len(legacy_200["cases"]) == legacy_200["total_cases"] == 200
    assert len({case["id"] for case in legacy_200["cases"]}) == 200
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    selected = {"FACTUAL_SPECS", "PRICE", "BATTERY", "CHARGING", "WARRANTY",
                "VEHICLE_COMPARISON", "VARIANT_DIFFERENCE"}
    result = Counter()
    supported_ids = []
    with Session(engine) as db:
        load_catalog_document(db, read_catalog_document(Path("data/catalog/catalog_normalized.json")))
        for case in legacy_200["cases"]:
            if case["category"] not in selected:
                continue
            expected = case.get("expected_answer_contains")
            if not isinstance(expected, list) or not expected:
                result["no_exact_expected_text"] += 1
                continue
            response = answer(case["question"], db=db)
            if is_grounded_fallback(response):
                result["not_resolved_by_catalog_answer"] += 1
            elif all(str(fragment) in response for fragment in expected):
                result["exact_claim_supported"] += 1
                supported_ids.append(case["id"])
            else:
                result["claim_needs_review"] += 1
    engine.dispose()
    print(json.dumps({"legacy_16_schema_valid": 16, "legacy_200_count": 200,
                      "legacy_200_shape": "question/expected_answer_contains (not runner GoldenCase)",
                      "audited_exact_claims": dict(result),
                      "supported_legacy_case_ids": supported_ids}, ensure_ascii=False))


if __name__ == "__main__":
    main()
