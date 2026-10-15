"""Tests for scripts.start_backend startup migration and seed gating."""
import pytest

from scripts import start_backend


@pytest.fixture
def recorded_runs(monkeypatch):
    calls = []

    def fake_run(command, **kwargs):
        calls.append(command)
        return None

    monkeypatch.setattr(start_backend.subprocess, "run", fake_run)
    return calls


def test_default_env_runs_only_migrations(monkeypatch, recorded_runs):
    monkeypatch.delenv("RUN_STARTUP_SEED", raising=False)

    start_backend.run_startup_migrations()
    start_backend.run_startup_seed()

    assert recorded_runs == [["python", "-m", "alembic", "upgrade", "head"]]


@pytest.mark.parametrize("value", ["1", "true", "TRUE", "Yes", " yes "])
def test_seed_enabled_runs_all_commands_in_order(monkeypatch, recorded_runs, value):
    monkeypatch.setenv("RUN_STARTUP_SEED", value)

    start_backend.run_startup_migrations()
    start_backend.run_startup_seed()

    assert recorded_runs == [
        ["python", "-m", "alembic", "upgrade", "head"],
        ["python", "-m", "scripts.load_catalog"],
        ["python", "-m", "scripts.seed_demo_users"],
    ]


@pytest.mark.parametrize("value", ["", "0", "false", "no", "off"])
def test_seed_disabled_values_skip_seeding(monkeypatch, recorded_runs, value):
    monkeypatch.setenv("RUN_STARTUP_SEED", value)

    start_backend.run_startup_migrations()
    start_backend.run_startup_seed()

    assert recorded_runs == [["python", "-m", "alembic", "upgrade", "head"]]
