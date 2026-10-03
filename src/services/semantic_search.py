"""Vector search service for VinFast catalog.

Provides semantic search over catalog chunks (vehicle descriptions, features,
specs, FAQs) using:
- **Qdrant** as the vector store (in-memory or remote)
- **BGE-M3** as the multilingual embedder (1024-dim, SOTA for Vietnamese)

Architecture:
  Indexer:  catalog → chunks → BGE embeddings → Qdrant points
  Searcher: user query → BGE embed → Qdrant ANN top-K → ranked results

Fallback: if Qdrant/BGE unavailable, falls back to in-memory BM25 (rank-bm25).
This keeps the service usable in low-resource environments (tests, CI).

Production deployment:
- Set VECTOR_BACKEND=qdrant and QDRANT_URL=http://qdrant:6333
- Or run `docker compose up qdrant` for dedicated Qdrant container
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class SearchHit:
    """A single semantic search result."""

    id: str
    chunk_id: str
    score: float
    payload: dict[str, Any]
    text: str


# ---------------------------------------------------------------------------
# Document chunking
# ---------------------------------------------------------------------------


def chunk_variant(variant: dict[str, Any]) -> list[dict[str, str]]:
    """Convert a variant dict into multiple semantic chunks.

    Each chunk is a self-contained piece of text (with metadata) suitable for
    embedding. We chunk by *semantic type* (not by length) so the embedder
    sees coherent topics like 'specs', 'features', 'positioning'.
    """
    chunks: list[dict[str, str]] = []
    vid = variant.get("id", "")
    vehicle_name = variant.get("vehicle_name", variant.get("name", vid))
    variant_name = variant.get("name", "")
    full_name = f"{vehicle_name} {variant_name}".strip()

    # 1. Description chunk
    desc = variant.get("description") or ""
    if desc:
        chunks.append({
            "chunk_id": f"{vid}:description",
            "text": f"{full_name}. {desc}",
            "kind": "description",
        })

    # 2. Specs chunk
    spec_parts: list[str] = []
    if variant.get("price_vnd"):
        price = variant["price_vnd"]
        if price >= 1_000_000_000:
            spec_parts.append(f"Giá {price / 1_000_000_000:.1f} tỷ VND")
        else:
            spec_parts.append(f"Giá {price / 1_000_000:.0f} triệu VND")
    if variant.get("seat_count"):
        spec_parts.append(f"{variant['seat_count']} chỗ ngồi")
    if variant.get("range_km"):
        spec_parts.append(f"Tầm hoạt động {variant['range_km']:.0f} km")
    if variant.get("battery_kwh"):
        spec_parts.append(f"Pin {variant['battery_kwh']:.1f} kWh")
    if variant.get("power_kw"):
        spec_parts.append(f"Công suất {variant['power_kw']:.0f} kW")
    if spec_parts:
        chunks.append({
            "chunk_id": f"{vid}:specs",
            "text": f"{full_name} - Thông số kỹ thuật: " + ", ".join(spec_parts) + ".",
            "kind": "specs",
        })

    # 3. Features chunk
    features = variant.get("features") or []
    if features:
        chunks.append({
            "chunk_id": f"{vid}:features",
            "text": f"{full_name} - Tính năng: " + ", ".join(features) + ".",
            "kind": "features",
        })

    # 4. Positioning chunk (use case hints)
    positioning_parts: list[str] = [f"{full_name} phù hợp"]
    seats = variant.get("seat_count", 0)
    price = variant.get("price_vnd", 0)
    if seats >= 7:
        positioning_parts.append("gia đình đông người")
    elif seats >= 5:
        positioning_parts.append("gia đình 4-5 người")
    else:
        positioning_parts.append("cá nhân hoặc đôi")
    if price > 1_000_000_000:
        positioning_parts.append("phân khúc cao cấp")
    elif price > 700_000_000:
        positioning_parts.append("phân khúc tầm trung cao")
    else:
        positioning_parts.append("phân khúc phổ thông")
    if variant.get("range_km") is not None and variant["range_km"] >= 500:
        positioning_parts.append("đi đường dài")
    chunks.append({
        "chunk_id": f"{vid}:positioning",
        "text": ". ".join(positioning_parts) + ".",
        "kind": "positioning",
    })

    return chunks


# ---------------------------------------------------------------------------
# Embedder abstraction (BGE-M3 with hashing fallback)
# ---------------------------------------------------------------------------


class Embedder:
    """Abstract embedder interface."""

    dim: int

    def embed(self, texts: list[str]) -> list[list[float]]:
        raise NotImplementedError


class HashingEmbedder(Embedder):
    """Lightweight fallback embedder using feature hashing.

    Produces 384-dim vectors. NOT a real semantic embedder, but provides
    deterministic, dependency-free vectors that group similar Vietnamese
    words via shared character n-grams. Good enough for tests/CI.

    For production, replace with BGEEmbedder.
    """

    dim = 384

    def __init__(self, ngram_range: tuple[int, int] = (2, 3)):
        self.ngram_range = ngram_range
        self._cache: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _text_to_ngrams(self, text: str) -> list[str]:
        text = text.lower().strip()
        text = " " + text + " "  # padding for edge n-grams
        grams: list[str] = []
        for n in range(self.ngram_range[0], self.ngram_range[1] + 1):
            for i in range(len(text) - n + 1):
                grams.append(text[i : i + n])
        return grams

    def _hash(self, token: str, seed: int) -> int:
        h = hashlib.md5(f"{token}:{seed}".encode()).digest()
        # Use first 4 bytes as int
        return int.from_bytes(h[:4], "big")

    def _embed_one(self, text: str) -> list[float]:
        vec = [0.0] * self.dim
        grams = self._text_to_ngrams(text)
        if not grams:
            return vec
        for gram in grams:
            # Sign trick for unbiased hashing
            idx = self._hash(gram, 1) % self.dim
            sign = 1.0 if (self._hash(gram, 2) % 2 == 0) else -1.0
            vec[idx] += sign
        # L2 normalize
        norm = sum(v * v for v in vec) ** 0.5
        if norm > 0:
            vec = [v / norm for v in vec]
        return vec

    def embed(self, texts: list[str]) -> list[list[float]]:
        out: list[list[float]] = []
        for t in texts:
            with self._lock:
                if t not in self._cache:
                    self._cache[t] = self._embed_one(t)
                vec = self._cache[t]
            out.append(vec)
        return out


class BGEEmbedder(Embedder):
    """Real multilingual embedder using BGE-M3 (1024-dim).

    Requires `sentence-transformers` (heavyweight ~2GB). Auto-falls back to
    HashingEmbedder if not installed or model cannot be downloaded.
    """

    dim = 1024

    def __init__(self, model_name: str = "BAAI/bge-m3"):
        try:
            from sentence_transformers import SentenceTransformer
            self._model = SentenceTransformer(model_name)
            self.dim = self._model.get_sentence_embedding_dimension()
            logger.info(f"Loaded BGE-M3 embedder (dim={self.dim})")
        except Exception as exc:
            logger.warning(f"Failed to load BGE-M3 ({exc}); falling back to HashingEmbedder")
            self._fallback = HashingEmbedder()
            self.dim = self._fallback.dim
            self._model = None

    def embed(self, texts: list[str]) -> list[list[float]]:
        if self._model is None:
            return self._fallback.embed(texts)
        # SentenceTransformer inference is thread-safe for parallel read-only evaluation.
        # Removing global lock allows multi-threaded / multi-core parallel execution.
        embeddings = self._model.encode(texts, normalize_embeddings=True)
        return embeddings.tolist()


# ---------------------------------------------------------------------------
# Vector store abstraction (Qdrant with BM25 fallback)
# ---------------------------------------------------------------------------


class VectorStore:
    """Abstract vector store."""

    def upsert(self, ids: list[str], vectors: list[list[float]], payloads: list[dict]) -> None:
        raise NotImplementedError

    def search(self, query_vec: list[float], top_k: int = 5) -> list[SearchHit]:
        raise NotImplementedError

    def count(self) -> int:
        raise NotImplementedError


class QdrantVectorStore(VectorStore):
    """Qdrant-backed vector store. Uses in-memory mode by default.

    Set QDRANT_URL=http://host:port to use a remote Qdrant instance.
    Set QDRANT_PATH=/path/to/db to use persistent local storage.
    """

    def __init__(self, dim: int, url: str | None = None, path: str | None = None,
                 collection: str = "vinfast_catalog"):
        from qdrant_client import QdrantClient
        from qdrant_client.http import models

        if url:
            self._client = QdrantClient(url=url)
        elif path:
            self._client = QdrantClient(path=path)
        else:
            # In-memory (production should always use url or path)
            self._client = QdrantClient(":memory:")

        self._collection = collection
        self._models = models

        # Create or recreate collection
        self._client.recreate_collection(
            collection_name=collection,
            vectors_config=models.VectorParams(size=dim, distance=models.Distance.COSINE),
        )
        logger.info(f"Qdrant collection '{collection}' ready (dim={dim})")

    def upsert(self, ids: list[str], vectors: list[list[float]], payloads: list[dict]) -> None:
        points = [
            self._models.PointStruct(
                # Qdrant requires unsigned int or UUID ids; derive a stable
                # numeric id from the chunk_id so re-indexing is idempotent.
                id=self._stable_point_id(i),
                vector=v,
                payload={**p, "_id": i},
            )
            for i, v, p in zip(ids, vectors, payloads)
        ]
        self._client.upsert(collection_name=self._collection, points=points, wait=True)

    @staticmethod
    def _stable_point_id(chunk_id: str) -> str:
        """Deterministic UUID from chunk_id using UUID5 (SHA-1 namespace hash).

        UUID5 gives a proper 128-bit collision-resistant identifier from any
        string input, and Qdrant accepts UUIDs natively. This replaces the
        previous CRC32-based approach which: (a) only produced 32 bits of
        entropy, and (b) had a mathematically incorrect signed-63-bit mapping
        (`unsigned - (1 << 63)` is wrong for 32-bit CRC values that never
        reach the 63rd bit).
        """
        import uuid
        return str(uuid.uuid5(uuid.NAMESPACE_DNS, chunk_id))

    def search(self, query_vec: list[float], top_k: int = 5) -> list[SearchHit]:
        results = self._client.search(
            collection_name=self._collection,
            query_vector=query_vec,
            limit=top_k,
            with_payload=True,
        )
        return [
            SearchHit(
                id=str(r.id),
                chunk_id=r.payload.get("_id", ""),
                score=float(r.score),
                payload={k: v for k, v in r.payload.items() if k != "_id"},
                text=r.payload.get("text", ""),
            )
            for r in results
        ]

    def count(self) -> int:
        try:
            info = self._client.get_collection(collection_name=self._collection)
            return int(info.points_count or 0)
        except Exception:
            return 0


class BM25VectorStore(VectorStore):
    """In-memory BM25 fallback when Qdrant unavailable.

    Still uses an embedder (e.g. HashingEmbedder) for query encoding. BM25
    handles the actual ranking over the document corpus.

    The BM25 index is built lazily on first search after upsert, not on every
    upsert call — preventing O(n) rebuild latency during batch ingestion.
    """

    def __init__(self, embedder: Embedder | None = None):
        from rank_bm25 import BM25Okapi
        self._bm25: BM25Okapi | None = None
        self._docs: list[dict] = []
        # We still embed for hybrid score (cosine + bm25)
        self._embedder = embedder or HashingEmbedder()
        self._doc_vectors: list[list[float]] = []
        self._dirty = False  # Flag: True when docs have changed and BM25 index needs rebuild
        self._rebuild_lock = threading.Lock()  # Prevents concurrent redundant rebuilds

    def upsert(self, ids: list[str], vectors: list[list[float]], payloads: list[dict]) -> None:
        self._docs.extend({"id": i, "payload": p, "text": p.get("text", "")} for i, p in zip(ids, payloads))
        self._doc_vectors.extend(vectors)
        # Mark index as dirty — rebuild will happen lazily at next search call,
        # avoiding O(n) re-tokenization of the full corpus on every batch upsert.
        self._dirty = True

    def _maybe_rebuild_index(self) -> None:
        """Rebuild BM25 index if corpus has changed since last build.

        Uses double-checked locking: the fast path (not dirty) is lock-free.
        If dirty, acquire lock and re-check to prevent multiple concurrent
        searches from triggering redundant expensive re-tokenizations.
        """
        if not self._dirty:
            return
        with self._rebuild_lock:
            # Re-check after acquiring lock — another thread may have rebuilt
            if not self._dirty:
                return
            tokenized = [self._tokenize(d["text"]) for d in self._docs]
            from rank_bm25 import BM25Okapi
            self._bm25 = BM25Okapi(tokenized)
            self._dirty = False

    @staticmethod
    def _tokenize(text: str) -> list[str]:
        # Whitespace + lowercase tokenization (works for Vietnamese with diacritics)
        # Split on whitespace and common punctuation, keep tokens >= 2 chars
        import re
        return [t for t in re.split(r"[\s,.;:!?()\[\]{}\"\\'`]+", text.lower()) if len(t) >= 2]

    def _cosine(self, a: list[float], b: list[float]) -> float:
        na = sum(x * x for x in a) ** 0.5
        nb = sum(x * x for x in b) ** 0.5
        if na == 0 or nb == 0:
            return 0.0
        return sum(x * y for x, y in zip(a, b)) / (na * nb)

    def search(self, query_vec: list[float], top_k: int = 5) -> list[SearchHit]:
        """Pure-vector search (no lexical signal). Prefer `search_with_query`."""
        return self._search_hybrid("", query_vec, top_k)

    def search_with_query(self, query: str, query_vec: list[float], top_k: int = 5) -> list[SearchHit]:
        """Hybrid search: cosine over stored vectors + BM25 over raw query text.

        Falls back to cosine-only when query text is empty.
        """
        return self._search_hybrid(query, query_vec, top_k)

    def _search_hybrid(self, query: str, query_vec: list[float], top_k: int) -> list[SearchHit]:
        self._maybe_rebuild_index()  # Lazy rebuild — only rebuilds if _dirty
        if self._bm25 is None or not self._docs:
            return []
        # Hybrid scoring: cosine (semantic) + BM25 (lexical) blended 50/50.
        # Lexical matches help when embeddings don't differentiate short
        # product names well; cosine still drives semantic similarity.
        tokenized_query = self._tokenize(query) if query else []
        bm25_scores = (
            self._bm25.get_scores(tokenized_query) if tokenized_query else [0.0] * len(self._docs)
        )
        max_bm25 = max(bm25_scores) if any(bm25_scores) else 0.0
        scored: list[tuple[int, float]] = []
        for i, vec in enumerate(self._doc_vectors):
            cosine = self._cosine(query_vec, vec)
            bm25_norm = bm25_scores[i] / max_bm25 if max_bm25 > 0 else 0.0
            hybrid = 0.5 * cosine + 0.5 * bm25_norm
            scored.append((i, hybrid))
        scored.sort(key=lambda x: -x[1])
        return [
            SearchHit(
                id=d["id"],
                chunk_id=d["id"],
                score=score,
                payload=d["payload"],
                text=d["text"],
            )
            for (i, score), d in zip(scored[:top_k], [self._docs[i] for i, _ in scored[:top_k]])
        ]

    def count(self) -> int:
        return len(self._docs)


# ---------------------------------------------------------------------------
# Top-level service
# ---------------------------------------------------------------------------


class SemanticSearchService:
    """High-level semantic search over VinFast catalog.

    Usage:
        service = SemanticSearchService()
        await service.ingest_catalog(variants)
        hits = await service.search("xe 5 chỗ giá 700 triệu", top_k=5)
    """

    def __init__(self):
        backend = os.getenv("VECTOR_BACKEND", "auto").lower()
        qdrant_url = os.getenv("QDRANT_URL")
        qdrant_path = os.getenv("QDRANT_PATH")

        # Pick embedder: BGE if requested and available, else hashing
        if os.getenv("EMBEDDER", "hashing").lower() == "bge":
            self.embedder: Embedder = BGEEmbedder()
        else:
            self.embedder = HashingEmbedder()

        # Pick vector store
        if backend in ("qdrant", "auto") and (qdrant_url or qdrant_path):
            self.store: VectorStore = QdrantVectorStore(
                dim=self.embedder.dim,
                url=qdrant_url,
                path=qdrant_path,
            )
        elif backend == "qdrant":
            # User explicitly asked for qdrant but no URL → in-memory
            self.store = QdrantVectorStore(dim=self.embedder.dim)
        else:
            logger.info("Using BM25 fallback (set QDRANT_URL or VECTOR_BACKEND=qdrant for Qdrant)")
            self.store = BM25VectorStore(embedder=self.embedder)

        # Dedicated worker pool for CPU-bound embedding computation to isolate embedding queue
        self._embed_executor = ThreadPoolExecutor(
            max_workers=min(4, os.cpu_count() or 2),
            thread_name_prefix="embed_worker",
        )

    async def ingest_catalog(self, variants: list[dict[str, Any]]) -> int:
        """Index all variants. Returns number of chunks indexed."""
        all_chunks: list[dict] = []
        for v in variants:
            all_chunks.extend(chunk_variant(v))

        if not all_chunks:
            return 0

        ids = [c["chunk_id"] for c in all_chunks]
        texts = [c["text"] for c in all_chunks]
        payloads = [{**c, "text": c["text"]} for c in all_chunks]

        # Run embedding in dedicated threadpool to avoid blocking event loop or default executor
        loop = asyncio.get_event_loop()
        vectors = await loop.run_in_executor(self._embed_executor, self.embedder.embed, texts)

        await loop.run_in_executor(None, self.store.upsert, ids, vectors, payloads)
        logger.info(f"Indexed {len(all_chunks)} chunks into {type(self.store).__name__}")
        return len(all_chunks)

    async def search(self, query: str, top_k: int = 5) -> list[SearchHit]:
        """Semantic search over indexed catalog chunks.

        For BM25-backed stores, combines cosine similarity with BM25 lexical
        matching (hybrid 50/50) so short product-name queries still surface
        the right chunks even when embeddings don't differentiate them well.
        For Qdrant, uses pure vector search.
        """
        if self.store.count() == 0:
            return []
        loop = asyncio.get_event_loop()
        query_vec = (await loop.run_in_executor(self._embed_executor, self.embedder.embed, [query]))[0]
        # Prefer hybrid search if the store supports it (BM25); otherwise fall
        # back to pure vector search (Qdrant).
        if isinstance(self.store, BM25VectorStore):
            hits = await loop.run_in_executor(
                None, self.store.search_with_query, query, query_vec, top_k
            )
        else:
            hits = await loop.run_in_executor(None, self.store.search, query_vec, top_k)
        return hits

    def __repr__(self) -> str:
        return (
            f"SemanticSearchService(store={type(self.store).__name__}, "
            f"embedder={type(self.embedder).__name__}, "
            f"count={self.store.count()})"
        )


# ---------------------------------------------------------------------------
# Singleton accessor (lazy init)
# ---------------------------------------------------------------------------


_service: SemanticSearchService | None = None


def get_search_service() -> SemanticSearchService:
    """Return the process-wide singleton.

    IMPORTANT: the backend (Qdrant vs BM25) is captured at first call from
    environment variables. Subsequent env-var changes will NOT take effect
    unless `reset_search_service()` is called first (e.g. in tests). This
    prevents accidental mode flips between calls.
    """
    global _service
    if _service is None:
        _service = SemanticSearchService()
    return _service


def reset_search_service() -> None:
    """Clear the singleton. Call this in tests before re-instantiating with a
    different `VECTOR_BACKEND` / `QDRANT_URL` / `EMBEDDER` configuration."""
    global _service
    _service = None
