"""Two-stage recommender service.

Pipeline:
  Stage 1 (Recall): Heuristic hard filter from `RecommendationService`
                    → typically ~5-10 candidate variants.
  Stage 2 (Rerank): LightGBM LambdaRank model scores each candidate using
                    28 hand-crafted features → re-orders candidates and
                    returns top-3.

The LTR model learns to:
- Boost candidates that match all required features (no false negatives).
- Penalize variants that miss the user's priority (range/budget/safety).
- Reward variants with better value (price/feature ratio).
- Handle trade-offs the heuristic can't capture (e.g., 7-seat with lower range
  vs. 5-seat with higher range for family + long_distance usage).

If the model is unavailable (file missing), falls back to heuristic ranking.
"""

from __future__ import annotations

import logging
from pathlib import Path

import numpy as np
from sqlalchemy.orm import Session

from src.models.catalog import VehicleVariant
from src.models.recommendation_schemas import (
    CustomerProfile,
    RecommendationCandidate,
    RecommendationResponse,
)
from src.repositories.catalog import CatalogRepository
from src.services.ltr.features import (
    CatalogStats,
    compute_catalog_stats,
    extract_features,
    features_to_array,
)
from src.services.recommendation import RecommendationService

logger = logging.getLogger(__name__)


# Default model location (override via env LTR_MODEL_PATH)
DEFAULT_MODEL_PATH = Path("ml/data/models/ltr/ltr_model.txt")


class TwoStageRecommender:
    """Two-stage recommendation: heuristic recall + LTR rerank.

    Falls back gracefully if model is missing.
    """

    def __init__(
        self,
        session: Session,
        model_path: Path | str | None = None,
    ):
        self.session = session
        self.heuristic_service = RecommendationService(session)
        self.repository = CatalogRepository(session)
        self._booster = None
        self._feature_names: tuple[str, ...] | None = None

        path = Path(model_path) if model_path else DEFAULT_MODEL_PATH
        if path.exists():
            try:
                from src.services.ltr.trainer import load_model
                self._booster = load_model(path)
                # LightGBM stores feature names in the model
                self._feature_names = tuple(self._booster.feature_name())
                logger.info(f"Loaded LTR model from {path} with {len(self._feature_names)} features")
                # Guard: a corrupt model (e.g. CRLF line endings) parses its headers fine but
                # aborts the process with SIGABRT inside LightGBM's C++ layer on first predict().
                # A cheap zero-vector probe here keeps the worker alive so we can fall back
                # to deterministic heuristic ranking instead of crashing every request.
                self._booster.predict(np.zeros((1, len(self._feature_names)), dtype=np.float64))
            except Exception as exc:
                logger.warning(f"Failed to load LTR model from {path}: {exc}")
                self._booster = None
        else:
            logger.info(f"LTR model not found at {path}; using heuristic ranking only")

    @property
    def has_model(self) -> bool:
        return self._booster is not None

    def recommend(
        self,
        profile: CustomerProfile,
        exclude_variant_ids: set[str] | list[str] | None = None,
    ) -> RecommendationResponse:
        """Return top-3 candidates using two-stage pipeline."""
        catalog_variants = self.repository.list_active_variants()
        stats = compute_catalog_stats(catalog_variants)

        # Stage 1: hard filter (recall)
        eligible = self.heuristic_service.hard_filter(catalog_variants, profile)
        if exclude_variant_ids:
            excluded_set = set(exclude_variant_ids)
            filtered_eligible = [v for v in eligible if v.id not in excluded_set]
            if filtered_eligible:
                eligible = filtered_eligible

        if not eligible:
            return RecommendationResponse(
                candidates=[],
                conflicts=self.heuristic_service._build_conflicts(catalog_variants, profile),
            )

        # Stage 2: rerank
        if self._booster is not None and stats.max_range_km > 0:
            candidates = self._rerank_with_ltr(eligible, profile, stats)
        else:
            candidates = self._heuristic_rank(eligible, profile, stats, catalog_variants)

        return RecommendationResponse(candidates=candidates, conflicts=[])


    def _heuristic_rank(
        self,
        eligible: list[VehicleVariant],
        profile: CustomerProfile,
        stats: CatalogStats,
        catalog_variants: list[VehicleVariant],
    ) -> list[RecommendationCandidate]:
        """Fallback: use the deterministic heuristic ranker."""
        return self.heuristic_service.rank_candidates(
            eligible, profile, catalog_variants=catalog_variants
        )

    def _rerank_with_ltr(
        self,
        eligible: list[VehicleVariant],
        profile: CustomerProfile,
        stats: CatalogStats,
    ) -> list[RecommendationCandidate]:
        """Rerank eligible variants using LightGBM model."""
        # Extract features for all candidates
        x = np.array(
            [features_to_array(extract_features(v, profile, stats)) for v in eligible],
            dtype=np.float64,
        )
        # Predict scores
        scores = self._booster.predict(x)

        # Blend with domain heuristic score so segment/fit rules (e.g. 4-person family preferring VF 5 Plus) are respected
        heuristic_scores = [
            self.heuristic_service.score_candidate(v, profile, max_range=stats.max_range_km, max_seats=stats.max_seats)
            for v in eligible
        ]
        max_h = max(heuristic_scores) if heuristic_scores else 1.0
        min_h = min(heuristic_scores) if heuristic_scores else 0.0
        h_range = (max_h - min_h) if (max_h > min_h) else 1.0
        norm_h = [(h - min_h) / h_range for h in heuristic_scores]
        combined_scores = [s + 0.3 * h for s, h in zip(scores, norm_h)]

        # Sort by combined score (descending)
        order = np.argsort(-np.array(combined_scores))
        ranked_variants = [eligible[i] for i in order]
        ranked_scores = [float(combined_scores[i]) for i in order]

        # Build explanation for each top variant
        max_range = max((v.range_km or 0.0 for v in eligible), default=0.0)
        max_seats = max((v.seat_count for v in eligible), default=0)
        top3 = ranked_variants[:3]
        candidates: list[RecommendationCandidate] = []
        for variant, ltr_score in zip(top3, ranked_scores[:3]):
            reasons, trade_offs = self.heuristic_service.build_explanation(
                variant, profile, highest_range=max_range, highest_seat_count=max_seats,
            )
            # Do not leak internal ML debug score (LTR score) into customer match reasons
            candidates.append(
                RecommendationCandidate(
                    vehicle_id=variant.vehicle_id,
                    variant_id=variant.id,
                    score=ltr_score,
                    price_vnd=variant.price_vnd,
                    seat_count=variant.seat_count,
                    range_km=variant.range_km,
                    battery_kwh=variant.battery_kwh,
                    features=sorted({item.feature.code for item in variant.features
                                       if item.available is True or item.value == "included"}),
                    match_reasons=reasons,
                    trade_offs=trade_offs,
                )
            )

        return candidates
