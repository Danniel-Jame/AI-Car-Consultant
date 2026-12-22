import os
import subprocess

import uvicorn

from src.config import get_settings

_SEED_TRUTHY_VALUES = {"1", "true", "yes"}


def seed_enabled() -> bool:
    return os.environ.get("RUN_STARTUP_SEED", "").strip().lower() in _SEED_TRUTHY_VALUES


def run_startup_migrations() -> None:
    try:
        print("[Startup] Running database migrations...")
        subprocess.run(["python", "-m", "alembic", "upgrade", "head"], check=True)
        print("[Startup] Database migrations ready.")
    except Exception as exc:
        print(f"[Startup] Warning: migration skipped or failed: {exc}")


def run_startup_seed() -> None:
    if not seed_enabled():
        print("[Startup] Skipping catalog and demo user seeding; set RUN_STARTUP_SEED=true to enable.")
        return
    try:
        print("[Startup] Seeding catalog and demo users...")
        subprocess.run(["python", "-m", "scripts.load_catalog"], check=False)
        subprocess.run(["python", "-m", "scripts.seed_demo_users"], check=False)
        print("[Startup] Catalog and demo users ready.")
    except Exception as exc:
        print(f"[Startup] Warning: seed skipped or failed: {exc}")


def main() -> None:
    settings = get_settings()
    run_startup_migrations()
    run_startup_seed()
    uvicorn.run(
        "src.main:app",
        host=settings.app_host,
        port=settings.app_port,
        log_level=settings.log_level.lower(),
    )


if __name__ == "__main__":
    main()
