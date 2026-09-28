"""Provision the first consultant after migrations: python -m scripts.create_consultant USERNAME."""

import getpass
import sys
from uuid import uuid4

from sqlalchemy import select, update

from src.database import get_session_factory
from src.models.lead import Lead
from src.models.user import User, UserRole
from src.services.auth import get_password_hash


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python -m scripts.create_consultant USERNAME")
    username = sys.argv[1].strip()
    if not username:
        raise SystemExit("Username required")
    password = getpass.getpass("Password: ")
    with get_session_factory()() as db:
        if db.scalar(select(User.id).where(User.username == username)):
            raise SystemExit("Username already exists")
        consultant_id = str(uuid4())
        db.add(User(id=consultant_id, username=username,
                    password_hash=get_password_hash(password), role=UserRole.CONSULTANT))
        db.execute(update(Lead).where(Lead.consultant_id.is_(None)).values(consultant_id=consultant_id))
        db.commit()
    print("Consultant created")


if __name__ == "__main__":
    main()
