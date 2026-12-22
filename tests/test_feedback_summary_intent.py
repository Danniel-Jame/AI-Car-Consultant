"""Tests for the feedback_summary LangGraph path (concern #1 from bot review).

Before this change, the agent could not consult the aggregate satisfaction_rate
because no tool exposed it to the routing layer — the agent had to hallucinate.
"""
from contextlib import contextmanager

from src.agents.tools import business_tools


@contextmanager
def _temp_session(db):
    """Bind the module-level session factory to return the given Session for
    the duration of the test.

    ``get_session_factory()`` is a sessionmaker (a callable that, when called,
    returns a context-manager yielding a Session). The tool does
        ``with get_session_factory()() as db:``
    So we replace the factory with an object that is BOTH callable (returns
    the context manager) AND a valid context manager itself (so a second call
    to ``()`` also works).
    """
    import src.database
    from src.agents.tools import business_tools

    original_db = src.database.get_session_factory
    original_tool = business_tools.get_session_factory

    class _TestSessionFactory:
        """Mimics sqlalchemy.sessionmaker for a single pre-existing session."""
        def __call__(self):
            return _TestSession(db)

        def __enter__(self):
            return db

        def __exit__(self, *args):
            pass

    class _TestSession:
        """A context manager that yields the pre-existing test session."""
        def __init__(self, session):
            self._session = session

        def __enter__(self):
            return self._session

        def __exit__(self, *args):
            pass

    factory = _TestSessionFactory()
    src.database.get_session_factory = lambda: factory
    business_tools.get_session_factory = lambda: factory
    try:
        yield
    finally:
        src.database.get_session_factory = original_db
        business_tools.get_session_factory = original_tool


def test_feedback_summary_tool_returns_aggregate(db_session):
    """get_feedback_summary should return {total, up, down, satisfaction_rate}."""
    from src.models.feedback_schemas import FeedbackCreate
    from src.models.session import SessionStateRecord
    from src.models.user import User, UserRole
    from src.services.feedback import FeedbackService

    # message_feedback.session_id FK → sessions.session_id
    db_session.add(User(id="seed-user", username="seed-user", password_hash="unused", role=UserRole.CUSTOMER))
    db_session.add(SessionStateRecord(session_id="seed-fb", user_id="seed-user"))
    db_session.commit()

    svc = FeedbackService(db_session)
    # Seed: 3 up + 1 down = 0.75 satisfaction
    for i in range(3):
        svc.create(FeedbackCreate(session_id="seed-fb", message_id=f"m{i}", rating="up"),
                   user_id="seed-user")
    svc.create(FeedbackCreate(session_id="seed-fb", message_id="m3", rating="down"),
               user_id="seed-user")

    with _temp_session(db_session):
        result = business_tools.get_feedback_summary.invoke({"limit": 50})

    assert result["total"] == 4
    assert result["up"] == 3
    assert result["down"] == 1
    assert result["satisfaction_rate"] == 0.75
    assert "scope" in result


def test_feedback_summary_tool_empty_database_returns_zero(db_session):
    """When there is no feedback at all, the tool should return 0/0 and rate 0.0."""
    with _temp_session(db_session):
        result = business_tools.get_feedback_summary.invoke({"limit": 50})

    assert result["total"] == 0
    assert result["up"] == 0
    assert result["down"] == 0
    assert result["satisfaction_rate"] == 0.0


def test_feedback_summary_tool_validates_limit(db_session):
    """Out-of-range limit should produce a structured error, not crash."""
    with _temp_session(db_session):
        result = business_tools.get_feedback_summary.invoke({"limit": 0})
    assert "error" in result

    with _temp_session(db_session):
        result = business_tools.get_feedback_summary.invoke({"limit": 1000})
    assert "error" in result


def test_intent_node_recognises_feedback_summary_question():
    """Vietnamese satisfaction-rate questions should fast-route to feedback_summary."""
    from src.agents.nodes.intent_node import intent_node

    state = {"query": "Mọi người đánh giá thế nào về tư vấn viên?", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] == "feedback_summary"

    state = {"query": "Tỷ lệ hài lòng của khách hàng bao nhiêu?", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] == "feedback_summary"


def test_intent_node_regression_non_feedback_intents_unchanged():
    """Adding feedback_summary fast-rule must not steal intent from other categories."""
    from src.agents.nodes.intent_node import intent_node

    state = {"query": "so sánh VF 8 và VF 9", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] == "compare"

    state = {"query": "ngân sách 700 triệu", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] == "profile_update"


def await_or_run(coro):
    """Run an async function from sync pytest (no pytest-asyncio needed for small tests)."""
    import asyncio
    if asyncio.iscoroutine(coro):
        return asyncio.run(coro)
    return coro


def test_intent_node_feedback_marker_two_condition():
    """Two-condition gate (aggregate term + opinion term) prevents the substring
    ``in`` match from stealing unrelated intents.

    Regression for bot review round-5 concern #3: substring match could
    route profile_update or recommendation to feedback_summary just because
    the phrase ``đánh giá của khách`` appeared in a longer sentence.
    """
    from src.agents.nodes.intent_node import intent_node

    # Câu chỉ chứa 'danh gia' nhưng KHÔNG có aggregate term (ty le, moi nguoi,
    # satisfaction, ...) — không phải feedback_summary.
    state = {"query": "tôi đang đánh giá lại chiếc VF8 cho gia đình", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] != "feedback_summary", (
        f"false-positive on bare 'danh gia'; got {result['intent']} "
        f"(metadata={result.get('metadata')})"
    )

    # Clear-cut satisfaction question still matches.
    state = {"query": "Tỷ lệ hài lòng của khách hàng bao nhiêu?", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] == "feedback_summary"

    # 'moi nguoi' + 'danh gia' together is aggregate satisfaction.
    state = {"query": "mọi người đánh giá tư vấn viên thế nào", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] == "feedback_summary"


def test_intent_node_qa_keywords_diacritic_insensitive():
    """ASR / transliterated input ('sac' without diacritic) still routes to factual_qa."""
    from src.agents.nodes.intent_node import intent_node

    state = {"query": "VF9 sac bao lau day pin kwh", "history": []}
    result = await_or_run(intent_node(state))
    assert result["intent"] == "factual_qa", (
        f"diacritic-insensitive mismatch; got {result['intent']}"
    )
