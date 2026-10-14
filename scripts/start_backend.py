import subprocess
import uvicorn

from src.config import get_settings


def run_startup_migrations() -> None:
    try:
        print("[Startup] Running database migrations...")
        subprocess.run(["python", "-m", "alembic", "upgrade", "head"], check=True)
        print("[Startup] Ensuring catalog and demo users are seeded...")
        subprocess.run(["python", "-m", "scripts.load_catalog"], check=False)
        subprocess.run(["python", "-m", "scripts.seed_demo_users"], check=False)
        print("[Startup] Database ready.")
    except Exception as exc:
        print(f"[Startup] Warning: migration/seed skipped or failed: {exc}")


def main() -> None:
    settings = get_settings()
    run_startup_migrations()
    uvicorn.run(
        "src.main:app",
        host=settings.app_host,
        port=settings.app_port,
        log_level=settings.log_level.lower(),
    )


if __name__ == "__main__":
    main()
