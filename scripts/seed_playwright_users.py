"""Seed disposable browser-E2E accounts in the LOCAL dev database.

Creates a consultant (customers self-register through the UI under test).
Idempotent: re-running with the same env keeps a single account.

  PLAYWRIGHT_CONSULTANT_USERNAME (default: pw_consultant)
  PLAYWRIGHT_CONSULTANT_PASSWORD (default: pw-consultant-local-dev-only)

Never run against production data. Refuses when APP_ENV=production.
"""

import os

from sqlalchemy import select

from src.config import get_settings
from src.database import get_session_factory
from src.models.user import User, UserRole
from src.services.auth import get_password_hash


def main() -> None:
    if get_settings().app_env == "production":
        raise RuntimeError("Refusing to seed E2E accounts in production")
    username = os.getenv("PLAYWRIGHT_CONSULTANT_USERNAME", "pw_consultant").strip()
    password = os.getenv("PLAYWRIGHT_CONSULTANT_PASSWORD", "pw-consultant-local-dev-only")
    if not username or not password:
        raise ValueError("Consultant username/password must be non-empty")
    with get_session_factory()() as db:
        user = db.scalar(select(User).where(User.username == username))
        if user is None:
            from uuid import uuid4

            db.add(
                User(
                    id=str(uuid4()),
                    username=username,
                    password_hash=get_password_hash(password),
                    role=UserRole.CONSULTANT,
                    active=True,
                )
            )
            print(f"created consultant {username!r}")
        elif user.role != UserRole.CONSULTANT:
            raise ValueError(f"Username {username!r} already exists with a different role")
        else:
            print(f"consultant {username!r} already present")
        db.commit()


if __name__ == "__main__":
    main()
