import json
from pathlib import Path

from eval.runner.schemas import GoldenCase, GoldenDataset

CASE_GROUPS = {
    "profile": ["GC-01", "GC-02", "GC-06", "GC-12"],
    "hard_constraint": ["GC-03", "GC-04", "GC-11"],
    "grounding": ["GC-07", "GC-08", "GC-09"],
    "comparison": ["GC-05", "GC-10"],
    "tco": ["GC-13"],
    "safety_memory": ["GC-14", "GC-15", "GC-16"],
    "sales": [
        "GC-SALES-01",
        "GC-SALES-02",
        "GC-SALES-03",
        "GC-SALES-04",
        "GC-SALES-05",
        "GC-AFTERSALES-01",
        "GC-FINANCIAL-DISCLAIMER-01",
        "GC-OBJECTION-DISCLAIMER-01",
    ],
}


def load_and_validate_dataset(file_path: Path | str) -> GoldenDataset:
    """Read and validate the golden dataset file."""
    path = Path(file_path)
    if not path.is_file():
        raise FileNotFoundError(f"Golden dataset file not found at: {path.resolve()}")

    with open(path, encoding="utf-8") as f:
        data = json.load(f)

    # Validate schema via Pydantic
    dataset = GoldenDataset.model_validate(data)
    return dataset


def filter_cases(
    cases: list[GoldenCase],
    case_id: str | None = None,
    group: str | None = None,
    limit: int | None = None,
) -> list[GoldenCase]:
    """Filter golden cases according to CLI flags."""
    filtered = list(cases)

    # Filter by specific case ID
    if case_id:
        target_id = case_id.strip().upper()
        filtered = [c for c in filtered if c.id.upper() == target_id]

    # Filter by priority group
    elif group and group.lower() == "sales":
        filtered = [c for c in filtered if c.category in (
            "sales", "objection", "lifestyle", "aftersales", "closing", "scenario", "financial", "competitor", "technical", "handoff"
        ) or c.id.startswith(("GC-SALES-", "GC-AFTERSALES-", "GC-FINANCIAL-", "GC-OBJECTION-", "GC-TECH-", "GC-FIN-", "GC-LIFE-", "GC-SCEN-", "GC-COMP-", "GC-OBJ-", "GC-AFTER-", "GC-CLOSE-", "GC-HANDOFF-"))]

    elif group and group.lower() in CASE_GROUPS:
        allowed_ids = set(CASE_GROUPS[group.lower()])
        filtered = [c for c in filtered if c.id in allowed_ids]

    # Apply limit
    if limit is not None and limit > 0:
        filtered = filtered[:limit]

    return filtered
