from decimal import Decimal

from sqlalchemy.orm import Session

from src.models.catalog import VehicleVariant
from src.models.recommendation_schemas import (
    ChargingAvailability,
    CustomerProfile,
    PriorityFactor,
    RecommendationCandidate,
    RecommendationConflict,
    RecommendationResponse,
    UsageType,
)
from src.repositories.catalog import CatalogRepository


class RecommendationService:
    """Deterministic Catalog-backed filtering, scoring, and explanation."""

    RANGE_WEIGHT = 30.0
    BUDGET_WEIGHT = 20.0
    SEAT_WEIGHT = 10.0
    FEATURE_WEIGHT = 10.0
    USAGE_WEIGHT = 30.0

    def __init__(self, session: Session):
        self.repository = CatalogRepository(session)

    @staticmethod
    def _feature_codes(variant: VehicleVariant) -> set[str]:
        return {item.feature.code for item in variant.features
                if item.available is True or item.value == "included"}

    @staticmethod
    def _is_commercial_cargo(variant: VehicleVariant) -> bool:
        v_name = (variant.name or "").lower()
        v_id = (variant.id or "").lower()
        veh_id = (getattr(variant, "vehicle_id", "") or "").lower()
        return "ec van" in v_name or "ecvan" in v_id or "ec-van" in v_id or "ecvan" in veh_id

    def hard_filter(self, variants: list[VehicleVariant], profile: CustomerProfile) -> list[VehicleVariant]:
        required_features = set(profile.required_features)
        wants_cargo = (
            str(profile.usage or "").lower() == "cargo"
            or (profile.priorities and PriorityFactor.CARGO in profile.priorities)
        )
        return [
            variant
            for variant in variants
            if (profile.budget_max_vnd is None or (variant.price_vnd > 0 and variant.price_vnd <= profile.budget_max_vnd))
            and (profile.required_seats is None or variant.seat_count >= profile.required_seats)
            and (profile.range_min_km is None or (variant.range_km is not None and variant.range_km >= profile.range_min_km))
            and required_features.issubset(self._feature_codes(variant))
            and (wants_cargo or not self._is_commercial_cargo(variant))
        ]

    @staticmethod
    def _ratio(value: float | int | Decimal | None, maximum: float | int | Decimal) -> float:
        if value is None or not maximum:
            return 0.0
        return min(float(value) / float(maximum), 1.0)

    @staticmethod
    def _budget_headroom(variant: VehicleVariant, profile: CustomerProfile) -> float:
        if profile.budget_max_vnd is None or profile.budget_max_vnd <= 0:
            return 0.0
        is_cheapest = getattr(profile, "is_cheapest", False) or (profile.priorities and profile.priorities[0] == PriorityFactor.BUDGET)
        if is_cheapest:
            return max(0.0, 1.0 - (variant.price_vnd / profile.budget_max_vnd))
        ratio = variant.price_vnd / profile.budget_max_vnd
        if ratio <= 1.0:
            if 0.5 <= ratio <= 0.98:
                return 0.8 + 0.2 * ratio
            return max(0.2, ratio)
        return 0.0

    def score_candidate(
        self,
        variant: VehicleVariant,
        profile: CustomerProfile,
        *,
        max_range: float,
        max_seats: int,
    ) -> float:
        range_ratio = self._ratio(variant.range_km, max_range)
        budget_headroom = self._budget_headroom(variant, profile)
        score = self.RANGE_WEIGHT * range_ratio

        if profile.budget_max_vnd is not None:
            score += self.BUDGET_WEIGHT * budget_headroom
        if profile.required_seats is not None:
            score += self.SEAT_WEIGHT
        if profile.required_features:
            score += self.FEATURE_WEIGHT

        if profile.usage == UsageType.FAMILY:
            score += self.USAGE_WEIGHT * (0.67 * self._ratio(variant.seat_count, max_seats) + 0.33 * range_ratio)
        elif profile.usage == UsageType.URBAN:
            score += self.USAGE_WEIGHT * budget_headroom
        elif profile.usage == UsageType.LONG_DISTANCE:
            score += self.USAGE_WEIGHT * range_ratio
        elif profile.usage == UsageType.MIXED:
            score += self.USAGE_WEIGHT * (0.5 * range_ratio + 0.5 * budget_headroom)

        # Daily distance: penalize if range < 2× daily need (roundtrip margin)
        if profile.daily_distance_km and variant.range_km:
            margin = variant.range_km / (profile.daily_distance_km * 2)
            if margin >= 1.0:
                score += 5.0 * min(margin, 2.0) / 2.0  # Up to +5 bonus
            else:
                score -= 10.0 * (1.0 - margin)  # Penalty for insufficient range

        # Charging availability: if public_only, no home charging — favor larger battery/range
        if profile.charging_availability == ChargingAvailability.PUBLIC_ONLY:
            score += 5.0 * range_ratio  # Extra weight on range for public-only

        # Priorities: boost the top priority factor
        if profile.priorities:
            top = profile.priorities[0]
            if top == PriorityFactor.RANGE:
                score += 8.0 * range_ratio
            elif top == PriorityFactor.BUDGET and profile.budget_max_vnd is not None:
                score += 8.0 * budget_headroom
            elif top == PriorityFactor.COMFORT:
                seat_ratio = self._ratio(variant.seat_count, max_seats)
                score += 8.0 * seat_ratio
            elif top == PriorityFactor.SAFETY:
                safety_codes = self._feature_codes(variant)
                adas_count = len(safety_codes & {
                    "blind_spot_warning", "emergency_braking_assist",
                    "adaptive_cruise_control", "adas_highway_assist",
                    "traffic_sign_recognition", "automatic_parking",
                })
                score += 8.0 * min(adas_count / 4.0, 1.0)

        return round(score, 4)

    def build_explanation(
        self,
        variant: VehicleVariant,
        profile: CustomerProfile,
        *,
        highest_range: float,
        highest_seat_count: int,
    ) -> tuple[list[str], list[str]]:
        reasons: list[str] = []
        trade_offs: list[str] = []

        if profile.budget_max_vnd is not None:
            reasons.append(f"Phù hợp ngân sách {profile.budget_max_vnd:,} VNĐ (giá xe: {variant.price_vnd:,} VNĐ)")
            if variant.price_vnd >= profile.budget_max_vnd * 0.9:
                trade_offs.append("Giá sát mức ngân sách tối đa")
        if profile.required_seats is not None:
            reasons.append(f"Đáp ứng đủ {variant.seat_count} chỗ ngồi theo nhu cầu ({profile.required_seats} chỗ)")
        for feature in profile.required_features:
            reasons.append(f"Trang bị tính năng yêu cầu: {feature}")

        if profile.usage == UsageType.FAMILY:
            reasons.append(f"Không gian {variant.seat_count} chỗ rộng rãi cho gia đình")
        elif profile.usage == UsageType.URBAN and profile.budget_max_vnd is not None:
            headroom = profile.budget_max_vnd - variant.price_vnd
            reasons.append(f"Tiết kiệm {headroom:,} VNĐ dưới mức ngân sách tối đa cho nhu cầu đi phố")
        elif profile.usage in {UsageType.LONG_DISTANCE, UsageType.MIXED} and variant.range_km is not None:
            reasons.append(f"Tầm hoạt động catalog đạt {variant.range_km:g} km/lần sạc")

        if not reasons:
            reasons.append("Mẫu xe tối ưu từ danh mục VinFast")

        if variant.range_km is None:
            trade_offs.append("Tầm hoạt động chưa có trong Catalog")
        elif variant.range_km < highest_range:
            trade_offs.append("Tầm hoạt động thấp hơn phiên bản cao nhất")
        if profile.usage == UsageType.FAMILY and variant.seat_count < highest_seat_count:
            trade_offs.append("Số chỗ ngồi ít hơn so với lựa chọn lớn nhất")

        return reasons, trade_offs

    def _build_conflicts(
        self,
        variants: list[VehicleVariant],
        profile: CustomerProfile,
    ) -> list[RecommendationConflict]:
        if not variants:
            return [RecommendationConflict(constraint="catalog", message="Hiện chưa có mẫu xe nào trong danh mục.")]

        conflicts: list[RecommendationConflict] = []
        if profile.budget_max_vnd is not None and not any(
            variant.price_vnd <= profile.budget_max_vnd for variant in variants
        ):
            conflicts.append(
                RecommendationConflict(
                    constraint="budget_max_vnd",
                    message="Không có mẫu xe nào nằm trong mức ngân sách yêu cầu.",
                )
            )
        if profile.required_seats is not None and not any(
            variant.seat_count >= profile.required_seats for variant in variants
        ):
            conflicts.append(
                RecommendationConflict(
                    constraint="seat_count",
                    message="Không có mẫu xe nào đáp ứng số chỗ ngồi yêu cầu.",
                )
            )
        if profile.range_min_km is not None and not any(
            variant.range_km is not None and variant.range_km >= profile.range_min_km for variant in variants
        ):
            conflicts.append(
                RecommendationConflict(
                    constraint="range_min_km",
                    message="Không có mẫu xe nào đáp ứng quãng đường di chuyển tối thiểu yêu cầu.",
                )
            )

        if profile.required_features:
            available_features = set().union(*(self._feature_codes(variant) for variant in variants))
            missing_features = sorted(set(profile.required_features) - available_features)
            if missing_features:
                conflicts.append(
                    RecommendationConflict(
                        constraint="required_features",
                        message=f"Trang bị bắt buộc hiện chưa có: {', '.join(missing_features)}.",
                    )
                )
            elif not any(
                set(profile.required_features).issubset(self._feature_codes(variant)) for variant in variants
            ):
                conflicts.append(
                    RecommendationConflict(
                        constraint="required_features",
                        message="Không có mẫu xe nào trang bị đầy đủ các trang bị bắt buộc.",
                    )
                )

        if not conflicts:
            conflicts.append(
                RecommendationConflict(
                    constraint="constraint_combination",
                    message="Không có mẫu xe nào thỏa mãn đồng thời toàn bộ các yêu cầu của anh/chị.",
                )
            )
        return conflicts

    def rank_candidates(
        self,
        variants: list[VehicleVariant],
        profile: CustomerProfile,
        *,
        catalog_variants: list[VehicleVariant],
    ) -> list[RecommendationCandidate]:
        max_range = max((variant.range_km or 0.0 for variant in catalog_variants), default=0.0)
        max_seats = max((variant.seat_count for variant in catalog_variants), default=1)
        highest_range = max((variant.range_km or 0.0 for variant in variants), default=0.0)
        highest_seat_count = max((variant.seat_count for variant in variants), default=0)

        ranked: list[RecommendationCandidate] = []
        for variant in variants:
            reasons, trade_offs = self.build_explanation(
                variant,
                profile,
                highest_range=highest_range,
                highest_seat_count=highest_seat_count,
            )
            ranked.append(
                RecommendationCandidate(
                    vehicle_id=variant.vehicle_id,
                    variant_id=variant.id,
                    score=self.score_candidate(
                        variant,
                        profile,
                        max_range=max_range,
                        max_seats=max_seats,
                    ),
                    price_vnd=variant.price_vnd,
                    seat_count=variant.seat_count,
                    range_km=variant.range_km,
                    battery_kwh=variant.battery_kwh,
                    features=sorted(self._feature_codes(variant)),
                    match_reasons=reasons,
                    trade_offs=trade_offs,
                )
            )

        ranked.sort(key=lambda item: (-item.score, item.price_vnd, item.variant_id))
        return ranked[:3]

    def recommend(
        self,
        profile: CustomerProfile,
        exclude_variant_ids: set[str] | list[str] | None = None,
    ) -> RecommendationResponse:
        catalog_variants = self.repository.list_active_variants()
        eligible = self.hard_filter(catalog_variants, profile)
        if exclude_variant_ids:
            excluded_set = set(exclude_variant_ids)
            filtered_eligible = [v for v in eligible if v.id not in excluded_set]
            if filtered_eligible:
                eligible = filtered_eligible
        if not eligible:
            return RecommendationResponse(candidates=[], conflicts=self._build_conflicts(catalog_variants, profile))
        return RecommendationResponse(
            candidates=self.rank_candidates(eligible, profile, catalog_variants=catalog_variants),
            conflicts=[],
        )

