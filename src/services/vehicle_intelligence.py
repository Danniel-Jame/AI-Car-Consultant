"""Vehicle Intelligence service — product understanding, not conversation.

Responsibility: given a validated (vehicle, variant, part) triple, return
canonical deterministic data plus an optional cached LLM explanation.
This service owns NO chat state, reads NO conversation history, and
shares only infrastructure (catalog data, LLM factory, database) with
the Sales Advisor agent.

Failure isolation: if the LLM is unavailable, the deterministic payload
is still returned with ``ai_explanation=None``.
"""

import logging
import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.catalog import CatalogFact, Source, VariantFeature, Vehicle, VehicleVariant
from src.models.foundation import PartVehicle
from src.models.vehicle_intel_schemas import (
    ComparePartResponse,
    CompareSide,
    ExplainPartResponse,
    QueryPartResponse,
    SourceItem,
    VerifiedFactItem,
    VerifiedFeatureItem,
)
from src.services.llm_gateway import get_vehicle_intel_llm
from src.services.part import PartNotFoundError, PartService, PartVehicleNotFoundError
from src.services.vehicle_intel_prompts import (
    COMPARE_PART_SYSTEM,
    EXPLAIN_PART_SYSTEM,
    PROMPT_VERSION,
    QUERY_PART_SYSTEM,
    render_compare_user,
    render_explain_user,
    render_query_user,
)

logger = logging.getLogger(__name__)

_CACHE_TTL_SECONDS = 15 * 60
_CACHE_MAX_ENTRIES = 500
_explain_cache: dict[tuple[str, str, str, str], tuple[float, str]] = {}


def clear_vehicle_intel_cache() -> None:
    """Reset the in-memory explanation cache (tests / admin)."""
    _explain_cache.clear()


def _cache_get(key: tuple[str, str, str, str]) -> str | None:
    hit = _explain_cache.get(key)
    if hit is None:
        return None
    expires, text = hit
    if expires < time.monotonic():
        _explain_cache.pop(key, None)
        return None
    return text


def _cache_put(key: tuple[str, str, str, str], text: str) -> None:
    if len(_explain_cache) >= _CACHE_MAX_ENTRIES:
        oldest = min(_explain_cache, key=lambda k: _explain_cache[k][0])
        _explain_cache.pop(oldest, None)
    _explain_cache[key] = (time.monotonic() + _CACHE_TTL_SECONDS, text)


class VehicleIntelligenceError(LookupError):
    pass


class VehicleIntelligenceService:
    def __init__(self, session: Session):
        self.session = session
        self.parts = PartService(session)

    # ---- validation (deterministic, no LLM) ----

    def _require_vehicle(self, vehicle_id: str) -> Vehicle:
        vehicle = self.session.get(Vehicle, vehicle_id)
        if vehicle is None:
            raise PartVehicleNotFoundError(f"vehicle '{vehicle_id}' was not found")
        return vehicle

    def _require_variant(self, vehicle_id: str, variant_id: str) -> VehicleVariant:
        variant = self.session.get(VehicleVariant, variant_id)
        if variant is None or variant.vehicle_id != vehicle_id:
            raise VehicleIntelligenceError(
                f"variant '{variant_id}' does not belong to vehicle '{vehicle_id}'"
            )
        return variant

    def _require_part_for_vehicle(self, vehicle_id: str, part_id: str) -> None:
        link = self.session.get(PartVehicle, (part_id, vehicle_id))
        if link is None:
            raise PartNotFoundError(
                f"part '{part_id}' is not applicable to vehicle '{vehicle_id}'"
            )

    def _deterministic_block(self, vehicle_id: str, variant_id: str, part_id: str) -> dict[str, Any]:
        """Canonical facts/features/sources for one triple. No LLM involved."""
        detail = self.parts.get_part(vehicle_id, part_id, variant_id=variant_id)
        facts: list[VerifiedFactItem] = []
        sources: dict[str, SourceItem] = {}
        for spec in detail.specs:
            value: str | float | None = (
                spec.value_numeric if spec.value_numeric is not None else spec.value_text
            )
            if value is None or value == "":
                continue
            facts.append(VerifiedFactItem(
                field=spec.field, value=value, unit=spec.unit,
                measurement_standard=spec.measurement_standard,
            ))
        features: list[VerifiedFeatureItem] = []
        unverified = 0
        for feat in detail.features:
            status = str(feat.verification_status or "MISSING").upper()
            if status == "VERIFIED" and feat.available is True:
                features.append(VerifiedFeatureItem(
                    code=feat.code, name=feat.name, available=True, value=feat.value))
            elif status == "VERIFIED" and feat.available is False:
                features.append(VerifiedFeatureItem(
                    code=feat.code, name=feat.name, available=False, value=feat.value))
            else:
                unverified += 1
        # Sources: provenance of the verified specs (fact sources) and the
        # verified features (variant-feature source links) for this variant.
        spec_fields = [s.field for s in detail.specs]
        if spec_fields:
            fact_sources = self.session.execute(
                select(Source.id, Source.name)
                .join(CatalogFact, CatalogFact.source_id == Source.id)
                .where(
                    CatalogFact.vehicle_variant_id == variant_id,
                    CatalogFact.attribute.in_(spec_fields),
                )
            ).all()
            for sid, name in fact_sources:
                if sid not in sources:
                    sources[sid] = SourceItem(id=sid, name=name)
        feature_codes = [f.code for f in detail.features]
        if feature_codes:
            from src.models.catalog import Feature as CatalogFeatureModel

            vf_sources = self.session.execute(
                select(Source.id, Source.name)
                .join(VariantFeature, VariantFeature.source_id == Source.id)
                .join(CatalogFeatureModel, CatalogFeatureModel.id == VariantFeature.feature_id)
                .where(
                    VariantFeature.variant_id == variant_id,
                    CatalogFeatureModel.code.in_(feature_codes),
                )
            ).all()
            for sid, name in vf_sources:
                if sid not in sources:
                    sources[sid] = SourceItem(id=sid, name=name)
        return {
            "title": detail.name,
            "facts": facts,
            "features": features,
            "unverified_count": unverified,
            "sources": list(sources.values()),
        }

    def _verified_text_block(self, block: dict[str, Any]) -> str:
        lines = []
        for f in block["features"]:
            lines.append(f"- Tính năng: {f.name}: {'Có' if f.available else 'Không có'}")
        for fact in block["facts"]:
            unit = f" {fact.unit}" if fact.unit else ""
            lines.append(f"- Thông số: {fact.field}: {fact.value}{unit}")
        if block["unverified_count"]:
            lines.append(f"- ({block['unverified_count']} mục khác chưa có thông tin xác minh)")
        return "\n".join(lines) if lines else "(chưa có dữ liệu xác minh)"

    async def _llm_text(self, purpose: str, system: str, user: str) -> tuple[str | None, str | None]:
        try:
            llm = get_vehicle_intel_llm(purpose)  # type: ignore[arg-type]
            message = await llm.ainvoke([
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ])
            content = getattr(message, "content", "")
            text = content if isinstance(content, str) else str(content)
            model = getattr(llm, "model_name", None) or getattr(llm, "model", None)
            model_name = model if isinstance(model, str) else None
            return (text.strip() or None), model_name
        except Exception as exc:
            logger.warning("vehicle-intelligence LLM unavailable: %s", exc)
            return None, None

    # ---- public operations ----

    async def explain_part(self, vehicle_id: str, variant_id: str, part_id: str) -> ExplainPartResponse:
        vehicle = self._require_vehicle(vehicle_id)
        variant = self._require_variant(vehicle_id, variant_id)
        self._require_part_for_vehicle(vehicle_id, part_id)
        block = self._deterministic_block(vehicle_id, variant_id, part_id)

        cache_key = (vehicle_id, variant_id, part_id, PROMPT_VERSION)
        cached = _cache_get(cache_key)
        if cached is not None:
            return ExplainPartResponse(
                part_id=part_id, title=block["title"],
                vehicle_id=vehicle_id, vehicle_name=vehicle.name,
                variant_id=variant_id, variant_name=variant.name,
                verified_facts=block["facts"], verified_features=block["features"],
                unverified_count=block["unverified_count"], sources=block["sources"],
                ai_explanation=cached, cached=True,
            )
        user_prompt = render_explain_user(
            vehicle.name, variant.name, block["title"], self._verified_text_block(block))
        text, model = await self._llm_text("fast", EXPLAIN_PART_SYSTEM, user_prompt)
        if text:
            _cache_put(cache_key, text)
        return ExplainPartResponse(
            part_id=part_id, title=block["title"],
            vehicle_id=vehicle_id, vehicle_name=vehicle.name,
            variant_id=variant_id, variant_name=variant.name,
            verified_facts=block["facts"], verified_features=block["features"],
            unverified_count=block["unverified_count"], sources=block["sources"],
            ai_explanation=text, ai_model=model, cached=False,
        )

    async def compare_part(self, vehicle_id: str, variant_id: str, part_id: str,
                           other_vehicle_id: str, other_variant_id: str) -> ComparePartResponse:
        vehicle = self._require_vehicle(vehicle_id)
        variant = self._require_variant(vehicle_id, variant_id)
        self._require_part_for_vehicle(vehicle_id, part_id)
        other_vehicle = self._require_vehicle(other_vehicle_id)
        other_variant = self._require_variant(other_vehicle_id, other_variant_id)
        self._require_part_for_vehicle(other_vehicle_id, part_id)

        left_block = self._deterministic_block(vehicle_id, variant_id, part_id)
        right_block = self._deterministic_block(other_vehicle_id, other_variant_id, part_id)

        def present_names(block: dict[str, Any]) -> set[str]:
            return {f.name for f in block["features"] if f.available}

        left_present, right_present = present_names(left_block), present_names(right_block)
        left = CompareSide(
            vehicle_id=vehicle_id, vehicle_name=vehicle.name,
            variant_id=variant_id, variant_name=variant.name,
            verified_facts=left_block["facts"], verified_features=left_block["features"],
            unverified_count=left_block["unverified_count"],
        )
        right = CompareSide(
            vehicle_id=other_vehicle_id, vehicle_name=other_vehicle.name,
            variant_id=other_variant_id, variant_name=other_variant.name,
            verified_facts=right_block["facts"], verified_features=right_block["features"],
            unverified_count=right_block["unverified_count"],
        )
        diff_lines = [
            f"A ({variant.name}):\n{self._verified_text_block(left_block)}",
            f"B ({other_variant.name}):\n{self._verified_text_block(right_block)}",
        ]
        text, _ = await self._llm_text(
            "strong", COMPARE_PART_SYSTEM,
            render_compare_user(variant.name, other_variant.name, left_block["title"], "\n".join(diff_lines)),
        )
        return ComparePartResponse(
            part_id=part_id, title=left_block["title"], left=left, right=right,
            common_present=sorted(left_present & right_present),
            only_left=sorted(left_present - right_present),
            only_right=sorted(right_present - left_present),
            ai_explanation=text,
        )

    async def query_part(self, vehicle_id: str, variant_id: str, part_id: str,
                         question: str, history: list[dict[str, str]]) -> QueryPartResponse:
        vehicle = self._require_vehicle(vehicle_id)
        variant = self._require_variant(vehicle_id, variant_id)
        self._require_part_for_vehicle(vehicle_id, part_id)
        block = self._deterministic_block(vehicle_id, variant_id, part_id)
        history_block = "\n".join(
            f"Khách: {h['question']}\nTrợ lý: {h['answer']}" for h in history[-6:]
        ) or "(chưa có)"
        text, model = await self._llm_text(
            "fast", QUERY_PART_SYSTEM,
            render_query_user(vehicle.name, variant.name, block["title"],
                              self._verified_text_block(block), history_block, question),
        )
        return QueryPartResponse(
            part_id=part_id, title=block["title"],
            vehicle_id=vehicle_id, vehicle_name=vehicle.name,
            variant_id=variant_id, variant_name=variant.name,
            verified_facts=block["facts"], verified_features=block["features"],
            unverified_count=block["unverified_count"], sources=block["sources"],
            ai_explanation=text, ai_model=model, cached=False, answer=text,
        )
