from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from src.database import Base, get_db
from src.main import app
from src.services.catalog_loader import load_catalog_document, read_catalog_document
from src.services.rate_limit import reset_all as reset_rate_limits


@pytest.fixture(autouse=True)
def mock_external_dependencies():
    """Auto-mock LLM and external HTTP calls so pytest runs offline + fast.

    Without this, tests that hit ``/api/v1/chat`` or any agent node wait on
    real Gemini/OpenAI API calls (50-100s each), pushing full-suite runtime
    over 4 minutes. See Mục 3 in WORKLOG-2026-09-29.

    Individual tests can override by passing ``mock_llm`` and patching
    ``src.agents.llm.get_llm`` themselves.
    """
    mock_response = MagicMock()
    mock_response.content = "Mocked LLM response"
    async_mock = AsyncMock()
    async_mock.ainvoke.return_value = mock_response
    async_mock.invoke.return_value = mock_response

    with patch("src.agents.llm.get_llm", return_value=async_mock), \
         patch("src.services.llm.get_llm", return_value=async_mock), \
         patch("src.agents.nodes.respond_node.get_llm", return_value=async_mock), \
         patch("src.agents.timing.invoke_llm", new=AsyncMock(return_value=mock_response)), \
         patch.dict("os.environ", {
             # OpenBLAS crashes silently on Windows when memory is fragmented
             # in the test process. Force single-threaded mode.
             "OPENBLAS_NUM_THREADS": "1",
             "OMP_NUM_THREADS": "1",
             "MKL_NUM_THREADS": "1",
         }):
        yield async_mock



@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Abuse counters are process-global; each test starts from zero."""
    reset_rate_limits()
    yield
    reset_rate_limits()


@pytest.fixture
def db_session():
    """Isolated in-memory catalog database for each test."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with testing_session() as session:
        yield session
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def seeded_catalog(db_session: Session):
    document = read_catalog_document(Path("data/catalog/catalog_seed.json"))
    load_catalog_document(db_session, document)
    return db_session


@pytest_asyncio.fixture
async def client(db_session: Session):
    """Async HTTP client for testing API endpoints."""

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.fixture
def mock_llm():
    """Mock LLM to avoid calling OpenAI during tests.

    Usage in test:
        def test_something(mock_llm):
            # LLM calls will return mock response instead of hitting OpenAI
            ...
    """
    mock = AsyncMock()
    mock.ainvoke.return_value = AsyncMock(content="Mocked LLM response")
    return mock
