"""Retrieval node - performs semantic search over the catalog.

Uses the SemanticSearchService to embed the user query, search the catalog,
and return top-k relevant chunks as part of the agent state.

This complements the LTR reranker by:
- Enriching `factual_qa` intents (e.g. "VF 8 pin bao nhiêu kWh?" needs
  grounding in catalog specs).
- Adding conversational context for `respond` node so the LLM can cite
  specific variant attributes.

For low-resource environments without BGE-M3, falls back to BM25 over the
same chunks (still better than no retrieval).
"""

from __future__ import annotations

import asyncio
import logging
import os
import tempfile
import time
from contextlib import asynccontextmanager
from pathlib import Path

from src.agents.state import AgentState
from src.database import get_session_factory
from src.repositories.catalog import CatalogRepository

logger = logging.getLogger(__name__)

# Lock to ensure only one indexing task runs concurrently per process
_ingest_lock = asyncio.Lock()

# File-based lock path for cross-process synchronization (e.g. multi-worker deployments)
INDEXING_LOCK_PATH = Path(tempfile.gettempdir()) / "vinfast_catalog_indexing.lock"

# Top-k retrieval results to attach to state
RETRIEVAL_TOP_K = 5


@asynccontextmanager
async def interprocess_indexing_lock(timeout_sec: float = 60.0):
    """File-based async lock to prevent race conditions across multiple worker processes without blocking the event loop."""
    start_time = time.time()
    fd = None
    _lock_acquired = False  # True only when THIS context manager holds the lock

    while True:
        try:
            fd = os.open(str(INDEXING_LOCK_PATH), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            try:
                os.write(fd, f"{os.getpid()}:{time.time()}".encode())
                _lock_acquired = True
            except BaseException:
                # Write failed: close descriptor and unlink OUR file before re-raising
                try:
                    os.close(fd)
                except OSError:
                    pass
                try:
                    INDEXING_LOCK_PATH.unlink(missing_ok=True)
                except OSError:
                    pass
                fd = None
                raise
            break
        except FileExistsError:
            try:
                stat = INDEXING_LOCK_PATH.stat()
                mtime_age = time.time() - stat.st_mtime
                is_stale = (
                    (stat.st_size == 0 and mtime_age > 2.0)  # Crashed before write
                    or mtime_age > 120.0                      # Held too long
                )
                if is_stale:
                    # Atomic rename-then-unlink: if two processes both detect
                    # stale simultaneously, only one rename succeeds.  The
                    # loser gets FileNotFoundError and harmlessly retries.
                    # This prevents process A from deleting a *fresh* lock
                    # that process B just acquired between A's stat and unlink.
                    stale_path = INDEXING_LOCK_PATH.with_suffix(f".stale.{os.getpid()}")
                    try:
                        INDEXING_LOCK_PATH.rename(stale_path)
                        stale_path.unlink(missing_ok=True)
                        logger.debug("Removed stale lock file (age=%.1fs, size=%d)", mtime_age, stat.st_size)
                    except (FileNotFoundError, OSError):
                        # Another process already renamed/removed it — safe to retry
                        pass
                    continue
            except OSError:
                pass

            if time.time() - start_time > timeout_sec:
                logger.warning("Timed out waiting for inter-process indexing lock")
                break
            await asyncio.sleep(0.2)

    try:
        yield _lock_acquired
    finally:
        # Only release if WE acquired the lock — never unlink a lock created by another process/thread
        if _lock_acquired and fd is not None:
            try:
                os.close(fd)
            except OSError:
                pass
            try:
                INDEXING_LOCK_PATH.unlink(missing_ok=True)
            except OSError:
                pass


async def ensure_catalog_indexed(service) -> None:
    """Safely index catalog if store is empty, guarding against thread and process races without blocking event loop."""
    if service.store.count() == 0:
        async with _ingest_lock:
            async with interprocess_indexing_lock():
                # Re-check count after acquiring cross-process lock in case another worker just finished
                if service.store.count() == 0:
                    logger.info("Indexing catalog into vector store...")
                    await _ingest_catalog(service)


async def warmup_catalog(service=None) -> None:
    """Pre-warm and index the catalog store during application startup.

    Calling this during startup prevents multiple concurrent indexing operations
    and CPU/memory spikes when the first user requests arrive.
    """
    if service is None:
        from src.services.semantic_search import get_search_service
        service = get_search_service()

    await ensure_catalog_indexed(service)


async def retrieval_node(state: AgentState) -> dict:
    """Run semantic search and attach results to state.

    Returns:
        Dict with `retrieval_hits` (list of SearchHit dicts).
    """
    query = state.get("query", "").strip()
    if not query:
        return {"retrieval_hits": []}

    # Lazy import to avoid loading embeddings on cold start if not needed
    from src.services.semantic_search import (
        SemanticSearchService,
        get_search_service,
    )

    try:
        service: SemanticSearchService = get_search_service()

        # Lazy ingest on first call (concurrency- and process-safe)
        await ensure_catalog_indexed(service)

        hits = await service.search(query, top_k=RETRIEVAL_TOP_K)
        return {
            "retrieval_hits": [
                {
                    "id": h.id,
                    "chunk_id": h.chunk_id,
                    "score": h.score,
                    "payload": h.payload,
                    "text": h.text,
                }
                for h in hits
            ]
        }
    except Exception as exc:
        logger.warning(f"Semantic search failed: {exc}; continuing without retrieval")
        return {"retrieval_hits": [], "retrieval_error": str(exc)}


async def _ingest_catalog(service) -> None:
    """Load all active variants from DB and index them."""
    from contextlib import nullcontext
    db_session = None
    if hasattr(service, "_db_session") and service._db_session is not None:
        db_session = service._db_session

    # Use a fresh session if none injected
    with (nullcontext(db_session) if db_session is not None else get_session_factory()()) as session:
        repo = CatalogRepository(session)
        variants = repo.list_active_variants()
        variant_dicts = []
        for v in variants:
            vehicle = v.vehicle
            variant_dicts.append({
                "id": v.id,
                "vehicle_id": v.vehicle_id,
                "vehicle_name": vehicle.name if vehicle else v.vehicle_id,
                "name": v.name,
                "slug": v.slug,
                "description": vehicle.description if vehicle else None,
                "price_vnd": v.price_vnd,
                "seat_count": v.seat_count,
                "range_km": v.range_km,
                "battery_kwh": float(v.battery_kwh) if v.battery_kwh is not None else None,
                "power_kw": getattr(v, "power_kw", None),
                "features": sorted({
                    item.feature.code for item in v.features
                    if item.available is True or item.value == "included"
                }),
            })
        await service.ingest_catalog(variant_dicts)
