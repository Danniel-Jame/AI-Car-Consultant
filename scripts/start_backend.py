import uvicorn
from alembic import command
from alembic.config import Config

from src.config import get_settings


def main() -> None:
    command.upgrade(Config("alembic.ini"), "head")
    settings = get_settings()
    uvicorn.run(
        "src.main:app",
        host=settings.app_host,
        port=settings.app_port,
        log_level=settings.log_level.lower(),
    )


if __name__ == "__main__":
    main()
