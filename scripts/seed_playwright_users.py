"""Seed disposable browser-E2E accounts in the LOCAL dev database.

Creates two consultants attached to a dedicated E2E showroom (``sr-e2e``) and
one admin. Leads booked at that showroom are offered to both consultants;
the first to claim one owns it (decision 0002), which the realtime spec
exercises. Customers self-register through the UI under test.
Idempotent: re-running with the same env keeps a single account each.

  PLAYWRIGHT_CONSULTANT_USERNAME  (default: pw_consultant)
  PLAYWRIGHT_CONSULTANT_PASSWORD  (default: pw-consultant-local-dev-only)
  PLAYWRIGHT_CONSULTANT2_USERNAME (default: pw_consultant_2)
  PLAYWRIGHT_CONSULTANT2_PASSWORD (default: pw-consultant2-local-dev-only)
  PLAYWRIGHT_ADMIN_USERNAME       (default: pw_admin)
  PLAYWRIGHT_ADMIN_PASSWORD       (default: pw-admin-local-dev-only)

Never run against production data. Refuses when APP_ENV=production.
"""

import os
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.config import get_settings
from src.database import get_session_factory
from src.models.showroom import Showroom
from src.models.user import User, UserRole
from src.services.auth import get_password_hash

E2E_SHOWROOM = {"id": "sr-e2e", "name": "Showroom kiểm thử (E2E)", "city": "hcm",
                "address": "Môi trường kiểm thử tự động, không phải địa chỉ thật"}


def _credentials(prefix: str, username: str, password: str) -> tuple[str, str]:
    name = os.getenv(f"{prefix}_USERNAME", username).strip()
    secret = os.getenv(f"{prefix}_PASSWORD", password)
    if not name or not secret:
        raise ValueError(f"{prefix} username/password must be non-empty")
    return name, secret


def _ensure(db: Session, username: str, password: str, role: UserRole, **fields) -> None:
    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        db.add(User(id=str(uuid4()), username=username, password_hash=get_password_hash(password),
                    role=role, active=True, **fields))
        print(f"created {role.value} {username!r}")
    elif user.role != role:
        raise ValueError(f"Username {username!r} already exists with a different role")
    else:
        for key, value in fields.items():
            setattr(user, key, value)
        user.active = True
        print(f"{role.value} {username!r} already present")


def main() -> None:
    if get_settings().app_env == "production":
        raise RuntimeError("Refusing to seed E2E accounts in production")
    consultant = _credentials("PLAYWRIGHT_CONSULTANT", "pw_consultant", "pw-consultant-local-dev-only")
    teammate = _credentials("PLAYWRIGHT_CONSULTANT2", "pw_consultant_2", "pw-consultant2-local-dev-only")
    admin = _credentials("PLAYWRIGHT_ADMIN", "pw_admin", "pw-admin-local-dev-only")
    with get_session_factory()() as db:
        if db.get(Showroom, E2E_SHOWROOM["id"]) is None:
            db.add(Showroom(active=True, **E2E_SHOWROOM))
            db.flush()
        team = {"city": "hcm", "showroom_id": E2E_SHOWROOM["id"]}
        _ensure(db, *consultant, UserRole.CONSULTANT, full_name="Tư vấn viên E2E", **team)
        _ensure(db, *teammate, UserRole.CONSULTANT, full_name="Tư vấn viên E2E 2", **team)
        _ensure(db, *admin, UserRole.ADMIN, full_name="Quản trị viên E2E")
        db.commit()


if __name__ == "__main__":
    main()
