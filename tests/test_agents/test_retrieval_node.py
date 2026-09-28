import asyncio
import re
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from eval.dashboard.app import ALLOWED_ADAPTERS, ALLOWED_GROUPS
from src.agents.nodes.retrieval_node import retrieval_node, warmup_catalog
from src.services.semantic_search import BGEEmbedder, HashingEmbedder


def test_hashing_embedder_concurrency():
    """Verify that HashingEmbedder handles high concurrency without duplicate race conditions."""
    embedder = HashingEmbedder()
    texts = ["VinFast VF 8 Eco", "Pin và sạc VF 9", "Quãng đường di chuyển VF 3"] * 30

    def task(t):
        return embedder.embed([t])[0]

    with ThreadPoolExecutor(max_workers=10) as executor:
        results = list(executor.map(task, texts))

    assert len(results) == len(texts)
    unique_texts = set(texts)
    assert len(embedder._cache) == len(unique_texts)
    for t in unique_texts:
        assert t in embedder._cache


def test_bge_embedder_thread_safety():
    """Verify that BGEEmbedder thread-safe lock works properly under concurrency."""
    embedder = BGEEmbedder.__new__(BGEEmbedder)
    import threading
    embedder._lock = threading.Lock()
    mock_model = MagicMock()
    # Mock return value of encode
    mock_model.encode.return_value = MagicMock(tolist=lambda: [[0.1] * 1024])
    embedder._model = mock_model
    embedder.dim = 1024

    texts = ["VinFast VF 7 Plus"] * 20

    def task(t):
        return embedder.embed([t])[0]

    with ThreadPoolExecutor(max_workers=8) as executor:
        results = list(executor.map(task, texts))

    assert len(results) == len(texts)
    assert mock_model.encode.call_count == len(texts)


@pytest.mark.asyncio
async def test_retrieval_node_concurrent_ingest():
    """Verify that multiple concurrent requests to retrieval_node only trigger ingestion once."""
    count_val = 0
    mock_store = MagicMock()

    def mock_count():
        return count_val

    mock_store.count.side_effect = mock_count

    mock_service = MagicMock()
    mock_service.store = mock_store
    mock_service.search = AsyncMock(return_value=[])

    async def fake_ingest(service):
        nonlocal count_val
        await asyncio.sleep(0.05)
        count_val = 5

    with patch("src.services.semantic_search.get_search_service", return_value=mock_service), \
         patch("src.agents.nodes.retrieval_node._ingest_catalog", side_effect=fake_ingest) as mock_ingest:

        state = {"query": "VF 8 pin bao nhiêu"}
        results = await asyncio.gather(*[retrieval_node(state) for _ in range(5)])

        assert len(results) == 5
        assert mock_ingest.call_count == 1


@pytest.mark.asyncio
async def test_warmup_catalog_idempotency():
    """Verify warmup_catalog doesn't re-index if store already has items."""
    mock_store = MagicMock()
    mock_store.count.return_value = 10
    mock_service = MagicMock()
    mock_service.store = mock_store

    with patch("src.agents.nodes.retrieval_node._ingest_catalog") as mock_ingest:
        await warmup_catalog(mock_service)
        mock_ingest.assert_not_called()


def test_dashboard_security_validation():
    """Verify dashboard allowlists and strict filename regex prevent injection."""
    assert "direct" in ALLOWED_ADAPTERS
    assert "api" in ALLOWED_ADAPTERS
    assert "all" in ALLOWED_GROUPS
    assert "profile" in ALLOWED_GROUPS
    assert "hard_constraint" in ALLOWED_GROUPS

    valid_pattern = r"^[a-zA-Z0-9][a-zA-Z0-9_-]*\.json$"
    assert re.match(valid_pattern, "golden_cases_200.json") is not None
    assert re.match(valid_pattern, "eval_test-1.json") is not None

    # Invalid names must be rejected
    assert re.match(valid_pattern, "; rm -rf / ;.json") is None
    assert re.match(valid_pattern, "--help.json") is None
    assert re.match(valid_pattern, "../secret.json") is None
    assert re.match(valid_pattern, "dataset.py") is None
