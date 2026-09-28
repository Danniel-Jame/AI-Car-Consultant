"""Synthetic training data generator for LTR rerank model.

Real-world recommendation logs are unavailable, so we generate high-quality
synthetic data using:

1. **Catalog-grounded labels**: Use the existing heuristic service
   (`RecommendationService.score_candidate`) as a *teacher* — its score becomes
   the relevance label. We add controlled noise to simulate user preference
   variance and prevent the model from just imitating the teacher.

2. **Profile perturbation**: Sample profiles from a structured distribution
   matching real conversation patterns observed in golden cases (family, urban,
   long-distance, mixed, budget-conscious, range-conscious, etc.).

3. **Per-query grouping**: LightGBM LambdaRank requires `group` array where
   each group is the number of documents for that query (rank within query).

Output: JSONL file `ml/data/training/ltr_dataset.jsonl` ready for LightGBM.
"""

from __future__ import annotations

import json
import random
from dataclasses import asdict
from pathlib import Path
from typing import Iterator

from src.models.catalog import VehicleVariant
from src.models.recommendation_schemas import (
    ChargingAvailability,
    CustomerProfile,
    PriorityFactor,
    UsageType,
)
from src.services.ltr.features import (
    CatalogStats,
    compute_catalog_stats,
    extract_features,
    features_to_array,
)
from src.services.recommendation import RecommendationService

# ---------------------------------------------------------------------------
# Synthetic profile distributions — derived from Vietnamese market + GC cases
# ---------------------------------------------------------------------------

USAGE_DISTRIBUTION: list[tuple[UsageType, float]] = [
    (UsageType.FAMILY, 0.30),
    (UsageType.URBAN, 0.25),
    (UsageType.LONG_DISTANCE, 0.15),
    (UsageType.CITY, 0.15),
    (UsageType.MIXED, 0.10),
    (UsageType.WEEKEND_TRIP, 0.05),
]

# Budget brackets (in VND) — VinFast price tiers
BUDGET_BUCKETS: list[tuple[int, int, float]] = [
    (300_000_000, 500_000_000, 0.25),    # entry-level (VF 3, VF 5)
    (500_000_000, 700_000_000, 0.30),    # mid-range (VF 6, VF 7 Eco)
    (700_000_000, 1_000_000_000, 0.25),  # premium (VF 7 Plus, VF 8 Eco)
    (1_000_000_000, 1_500_000_000, 0.15),  # high-end (VF 8 Plus, VF 9)
    (1_500_000_000, 2_000_000_000, 0.05),  # luxury (VF 9 Plus)
]

# Seat count distribution
SEAT_DISTRIBUTION: list[tuple[int, float]] = [
    (4, 0.10),
    (5, 0.55),
    (7, 0.30),
    (8, 0.05),
]

# Daily distance (km)
DAILY_DISTANCE_DISTRIBUTION: list[tuple[float, float, float]] = [
    (10.0, 40.0, 0.40),    # city commuter
    (40.0, 80.0, 0.35),    # mixed use
    (80.0, 200.0, 0.20),   # long-distance
    (200.0, 500.0, 0.05),  # heavy highway use
]

CHARGING_OPTIONS: list[tuple[ChargingAvailability, float]] = [
    (ChargingAvailability.HOME, 0.50),
    (ChargingAvailability.WORKPLACE, 0.15),
    (ChargingAvailability.PUBLIC_ONLY, 0.15),
    (ChargingAvailability.HOME_AND_WORKPLACE, 0.20),
]

# Common VinFast features customers care about
FEATURE_POOL: list[str] = [
    "panoramic_sunroof",
    "leather_seats",
    "ventilated_seats",
    "heated_seats",
    "head_up_display",
    "adas_highway_assist",
    "adaptive_cruise_control",
    "blind_spot_warning",
    "automatic_parking",
    "wireless_charging",
    "premium_audio",
    "third_row_seats",
    "roof_rails",
    "tow_hitch",
    "augmented_reality_navigation",
    "digital_key",
    "voice_assistant",
    "lane_keeping_assist",
    "emergency_braking_assist",
    "forward_collision_warning",
    "ota_updates",
    "traffic_sign_recognition",
    "ambient_lighting",
    "power_tailgate",
    "frunk",
]

PRIORITY_OPTIONS: list[PriorityFactor] = [
    PriorityFactor.BUDGET,
    PriorityFactor.RANGE,
    PriorityFactor.SAFETY,
    PriorityFactor.COMFORT,
    PriorityFactor.PERFORMANCE,
    PriorityFactor.TECHNOLOGY,
]


# ---------------------------------------------------------------------------
# Sampling helpers
# ---------------------------------------------------------------------------


def _sample_weighted_tuple(rng: random.Random, items: list[tuple], default=None):
    """Sample one item from weighted list and return the entire tuple.

    For items like (min, max, weight) — returns (min, max, weight).
    """
    r = rng.random()
    cum = 0.0
    for entry in items:
        weight = entry[-1]
        cum += weight
        if r <= cum:
            return entry
    return items[-1] if items else default


def _sample_weighted_value(rng: random.Random, items: list[tuple], default=None):
    """Sample one item from weighted list [(value, weight), ...] and return the value."""
    return _sample_weighted_tuple(rng, items, default)[0]


def sample_profile(rng: random.Random) -> CustomerProfile:
    """Sample a realistic Vietnamese customer profile."""
    usage = _sample_weighted_value(rng, USAGE_DISTRIBUTION, UsageType.FAMILY)
    bucket = _sample_weighted_tuple(rng, BUDGET_BUCKETS, BUDGET_BUCKETS[1])
    budget_min, budget_max, _ = bucket
    # Add some noise to budget (people don't always pick round numbers)
    budget = int(rng.uniform(budget_min, budget_max) // 1_000_000 * 1_000_000)
    seats = _sample_weighted_value(rng, SEAT_DISTRIBUTION, 5)
    distance_bucket = _sample_weighted_tuple(rng, DAILY_DISTANCE_DISTRIBUTION, DAILY_DISTANCE_DISTRIBUTION[0])
    d_min, d_max, _ = distance_bucket
    daily = round(rng.uniform(d_min, d_max), 1)
    charging = _sample_weighted_value(rng, CHARGING_OPTIONS, ChargingAvailability.HOME)

    # Required features: 0-3 random features
    num_required = rng.choices([0, 1, 2, 3], weights=[0.4, 0.3, 0.2, 0.1])[0]
    required_features = rng.sample(FEATURE_POOL, k=num_required) if num_required > 0 else []

    # Priorities: 1-2 priorities
    num_priorities = rng.choices([1, 2, 3], weights=[0.5, 0.35, 0.15])[0]
    priorities = rng.sample(PRIORITY_OPTIONS, k=num_priorities) if num_priorities > 0 else []

    # Range min km (some users explicit about this)
    # Note: range_min_km is not in CustomerProfile schema, so we skip this.

    # Family size can differ from seat count (kids vs adults)
    family_size = seats if rng.random() < 0.7 else max(2, seats - 1)

    return CustomerProfile(
        budget_max_vnd=budget,
        family_size=family_size,
        seat_count=seats,
        daily_distance_km=daily,
        required_features=required_features,
        usage=usage,
        usage_modes=[usage],
        charging_availability=charging,
        priorities=priorities,
    )


# ---------------------------------------------------------------------------
# Label generation
# ---------------------------------------------------------------------------


def _teacher_score(variant: VehicleVariant, profile: CustomerProfile, *,
                   stats: CatalogStats, service: RecommendationService) -> float:
    """Use the deterministic heuristic service as teacher scorer."""
    return service.score_candidate(
        variant,
        profile,
        max_range=stats.max_range_km,
        max_seats=stats.max_seats,
    )


def _add_label_noise(score: float, rng: random.Random) -> int:
    """Convert continuous score to discrete relevance label with controlled noise.

    Labels: 0 (irrelevant) → 4 (perfect).
    Adds Gaussian noise to simulate user-preference variance and break ties.
    """
    noisy = score + rng.gauss(0, 3.0)
    if noisy >= 50:
        return 4
    if noisy >= 35:
        return 3
    if noisy >= 20:
        return 2
    if noisy >= 8:
        return 1
    return 0


# ---------------------------------------------------------------------------
# Main generator
# ---------------------------------------------------------------------------


def generate_dataset(
    variants: list[VehicleVariant],
    *,
    n_queries: int = 1500,
    seed: int = 42,
) -> tuple[list[dict], list[int]]:
    """Generate synthetic LTR training data.

    Returns:
        (rows, group_sizes)
        rows: list of dicts with keys {query_id, variant_id, features, label}
        group_sizes: list[int] where each element is the number of variants
                     ranked for that query (LightGBM `group` format).
    """
    rng = random.Random(seed)
    stats = compute_catalog_stats(variants)
    service = RecommendationService.__new__(RecommendationService)  # avoid __init__ (no DB needed)
    service.repository = None  # we don't need DB for score_candidate

    rows: list[dict] = []
    group_sizes: list[int] = []

    for qid in range(n_queries):
        profile = sample_profile(rng)

        # For each query, score ALL variants (so LightGBM learns to discriminate
        # between high-scoring and low-scoring candidates, not just 3 picks)
        for variant in variants:
            teacher = _teacher_score(variant, profile, stats=stats, service=service)
            features = extract_features(variant, profile, stats)
            label = _add_label_noise(teacher, rng)

            rows.append({
                "query_id": qid,
                "variant_id": variant.id,
                "vehicle_id": variant.vehicle_id,
                "features": features_to_array(features),
                "label": label,
                "teacher_score": teacher,
            })

        group_sizes.append(len(variants))

    return rows, group_sizes


def save_dataset(rows: list[dict], group_sizes: list[int], output_dir: Path) -> Path:
    """Save dataset to JSONL + metadata JSON."""
    output_dir.mkdir(parents=True, exist_ok=True)
    data_path = output_dir / "ltr_dataset.jsonl"
    meta_path = output_dir / "ltr_metadata.json"

    with open(data_path, "w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    metadata = {
        "n_queries": len(group_sizes),
        "total_rows": len(rows),
        "group_sizes": group_sizes,
        "n_features": len(rows[0]["features"]) if rows else 0,
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)

    return data_path


def load_dataset(data_path: Path) -> tuple[list[dict], list[int]]:
    """Load dataset from JSONL + metadata."""
    rows: list[dict] = []
    with open(data_path, "r", encoding="utf-8") as f:
        for line in f:
            rows.append(json.loads(line))

    meta_path = data_path.with_name("ltr_metadata.json")
    with open(meta_path, "r", encoding="utf-8") as f:
        metadata = json.load(f)

    return rows, metadata["group_sizes"]


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

def main():
    """CLI: generate synthetic training data from catalog."""
    import argparse
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from src.config import get_settings
    from src.repositories.catalog import CatalogRepository

    parser = argparse.ArgumentParser()
    parser.add_argument("--queries", type=int, default=1500)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--output", type=str, default="ml/data/training")
    args = parser.parse_args()

    settings = get_settings()
    engine = create_engine(settings.database_url)
    SessionLocal = sessionmaker(bind=engine)

    with SessionLocal() as session:
        repo = CatalogRepository(session)
        variants = repo.list_active_variants()
        print(f"Loaded {len(variants)} active variants from catalog")

        rows, groups = generate_dataset(variants, n_queries=args.queries, seed=args.seed)
        out_path = save_dataset(rows, groups, Path(args.output))
        print(f"Wrote {len(rows)} rows to {out_path}")
        print(f"  queries={len(groups)} avg_per_query={len(rows)/len(groups):.1f}")


if __name__ == "__main__":
    main()
