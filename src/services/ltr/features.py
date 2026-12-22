"""Feature extraction for two-stage recommender (LTR rerank).

Extracts a deterministic feature vector for (variant, profile) pairs.
This is the input to the LightGBM LambdaRank model.

Features are designed to be:
- Fast (no DB calls, pure computation)
- Stable (same input → same features)
- Discriminative (help the model distinguish good vs. bad candidates)

Total: 28 features across 7 categories.
"""

from __future__ import annotations

import math
from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from src.models.catalog import VehicleVariant
from src.models.recommendation_schemas import (
    ChargingAvailability,
    CustomerProfile,
    PriorityFactor,
    UsageType,
)

# ADAS feature codes that count toward "safety score"
_ADAS_FEATURES: frozenset[str] = frozenset({
    "blind_spot_warning",
    "emergency_braking_assist",
    "adaptive_cruise_control",
    "adas_highway_assist",
    "traffic_sign_recognition",
    "automatic_parking",
    "lane_keeping_assist",
    "forward_collision_warning",
})

# Comfort features
_COMFORT_FEATURES: frozenset[str] = frozenset({
    "leather_seats",
    "panoramic_sunroof",
    "ventilated_seats",
    "heated_seats",
    "premium_audio",
    "ambient_lighting",
    "wireless_charging",
})

# Tech features
_TECH_FEATURES: frozenset[str] = frozenset({
    "head_up_display",
    "ota_updates",
    "voice_assistant",
    "digital_key",
    "augmented_reality_navigation",
})

# Cargo features
_CARGO_FEATURES: frozenset[str] = frozenset({
    "roof_rails",
    "tow_hitch",
    "third_row_seats",
    "power_tailgate",
    "frunk",
})


@dataclass(frozen=True)
class CatalogStats:
    """Pre-computed global catalog statistics for normalization."""

    max_range_km: float
    max_seats: int
    min_price_vnd: int
    max_price_vnd: int
    max_battery_kwh: float


def _feature_codes(variant: VehicleVariant) -> set[str]:
    return {item.feature.code for item in variant.features
            if item.available is True or item.value == "included"}


def _safe_div(numerator: float, denominator: float) -> float:
    if denominator == 0 or denominator is None:
        return 0.0
    return float(numerator) / float(denominator)


def _to_float(value: float | int | Decimal | None) -> float:
    if value is None:
        return 0.0
    return float(value)


def extract_features(
    variant: VehicleVariant,
    profile: CustomerProfile,
    stats: CatalogStats,
) -> dict[str, float]:
    """Extract 28-dimensional feature vector for a (variant, profile) pair.

    Categories:
      0-4:   Budget-related (5)
      5-8:   Range/battery-related (4)
      9-12:  Seat/capacity-related (4)
      13-16: Usage-pattern-related (4)
      17-20: Feature-match-related (4)
      21-23: Charging/priority-related (3)
      24-27: Variant-tier-related (4)

    Returns dict (LightGBM accepts dict inputs).
    """
    feats: dict[str, float] = {}
    variant_features = _feature_codes(variant)
    price = float(variant.price_vnd)
    range_km = _to_float(variant.range_km)
    battery = _to_float(variant.battery_kwh)
    seats = float(variant.seat_count)

    # ---- Budget (5) ----
    feats["price_vnd"] = price
    if profile.budget_max_vnd is not None:
        budget = float(profile.budget_max_vnd)
        feats["price_to_budget_ratio"] = _safe_div(price, budget)
        feats["budget_headroom_vnd"] = max(0.0, budget - price)
        feats["is_over_budget"] = 1.0 if price > budget else 0.0
        feats["is_close_to_budget"] = 1.0 if price >= budget * 0.9 else 0.0
    else:
        feats["price_to_budget_ratio"] = 0.0
        feats["budget_headroom_vnd"] = 0.0
        feats["is_over_budget"] = 0.0
        feats["is_close_to_budget"] = 0.0

    # ---- Range / battery (4) ----
    feats["range_km"] = range_km
    feats["range_to_catalog_max"] = _safe_div(range_km, stats.max_range_km)
    # Note: range_min_km constraint is enforced via hard filter (recall stage),
    # so all rerank candidates already meet it. We use a sentinel of 1.0 here.
    feats["range_meets_min"] = 1.0
    feats["range_surplus_km"] = 0.0

    # ---- Seats (4) ----
    feats["seat_count"] = seats
    feats["seats_to_catalog_max"] = _safe_div(seats, stats.max_seats)
    required = profile.required_seats
    if required is not None:
        feats["seats_meets_requirement"] = 1.0 if seats >= required else 0.0
        feats["seat_surplus"] = max(0.0, seats - required)
    else:
        feats["seats_meets_requirement"] = 1.0
        feats["seat_surplus"] = 0.0

    # ---- Usage pattern (4) ----
    usage = profile.usage
    feats["usage_is_family"] = 1.0 if usage == UsageType.FAMILY else 0.0
    feats["usage_is_urban"] = 1.0 if usage in (UsageType.URBAN, UsageType.CITY) else 0.0
    feats["usage_is_long_distance"] = 1.0 if usage in (UsageType.LONG_DISTANCE, UsageType.MIXED) else 0.0
    if profile.daily_distance_km is not None and range_km > 0:
        # roundtrip margin (want range ≥ 2× daily distance)
        feats["range_vs_daily_margin"] = _safe_div(range_km, profile.daily_distance_km * 2)
    else:
        feats["range_vs_daily_margin"] = 0.0

    # ---- Feature match (4) ----
    required_features = set(profile.required_features)
    feats["required_features_total"] = float(len(required_features))
    feats["required_features_matched"] = float(len(required_features & variant_features))
    feats["required_features_missing"] = float(len(required_features - variant_features))
    feats["feature_match_ratio"] = (
        feats["required_features_matched"] / feats["required_features_total"]
        if feats["required_features_total"] > 0 else 1.0
    )

    # Bonus: count ADAS / comfort / tech / cargo features
    feats["adas_count"] = float(len(variant_features & _ADAS_FEATURES))
    feats["comfort_count"] = float(len(variant_features & _COMFORT_FEATURES))
    feats["tech_count"] = float(len(variant_features & _TECH_FEATURES))
    feats["cargo_count"] = float(len(variant_features & _CARGO_FEATURES))

    # ---- Charging / priority (3) ----
    feats["charging_public_only"] = 1.0 if profile.charging_availability == ChargingAvailability.PUBLIC_ONLY else 0.0
    feats["charging_home"] = 1.0 if profile.charging_availability in (
        ChargingAvailability.HOME, ChargingAvailability.HOME_AND_WORKPLACE
    ) else 0.0

    top_priority = profile.priorities[0] if profile.priorities else None
    feats["priority_is_range"] = 1.0 if top_priority == PriorityFactor.RANGE else 0.0
    feats["priority_is_budget"] = 1.0 if top_priority == PriorityFactor.BUDGET else 0.0
    feats["priority_is_safety"] = 1.0 if top_priority == PriorityFactor.SAFETY else 0.0

    # ---- Variant tier (4) ----
    feats["battery_kwh"] = battery
    feats["battery_to_max_ratio"] = _safe_div(battery, stats.max_battery_kwh)
    feats["total_features"] = float(len(variant_features))

    # Log-scaled price (helps model handle wide range 400M-1.3B VND)
    feats["log_price"] = math.log1p(price)

    return feats


# Feature name list (stable ordering for LightGBM Booster.predict)
FEATURE_NAMES: tuple[str, ...] = (
    # Budget
    "price_vnd", "price_to_budget_ratio", "budget_headroom_vnd",
    "is_over_budget", "is_close_to_budget",
    # Range / battery
    "range_km", "range_to_catalog_max", "range_meets_min", "range_surplus_km",
    # Seats
    "seat_count", "seats_to_catalog_max", "seats_meets_requirement", "seat_surplus",
    # Usage
    "usage_is_family", "usage_is_urban", "usage_is_long_distance", "range_vs_daily_margin",
    # Features
    "required_features_total", "required_features_matched",
    "required_features_missing", "feature_match_ratio",
    "adas_count", "comfort_count", "tech_count", "cargo_count",
    # Charging / priority
    "charging_public_only", "charging_home",
    "priority_is_range", "priority_is_budget", "priority_is_safety",
    # Variant tier
    "battery_kwh", "battery_to_max_ratio", "total_features", "log_price",
)


def compute_catalog_stats(variants: Iterable[VehicleVariant]) -> CatalogStats:
    """Pre-compute global stats from a list of variants."""
    variants = list(variants)
    if not variants:
        return CatalogStats(0.0, 1, 0, 0, 0.0)

    ranges = [_to_float(v.range_km) for v in variants if v.range_km is not None]
    return CatalogStats(
        max_range_km=max(ranges, default=0.0),
        max_seats=max((v.seat_count for v in variants), default=1),
        min_price_vnd=min((v.price_vnd for v in variants), default=0),
        max_price_vnd=max((v.price_vnd for v in variants), default=0),
        max_battery_kwh=max((_to_float(v.battery_kwh) for v in variants), default=0.0),
    )


def features_to_array(features: dict[str, float]) -> list[float]:
    """Convert features dict to list in canonical order (for LightGBM)."""
    return [features.get(name, 0.0) for name in FEATURE_NAMES]
