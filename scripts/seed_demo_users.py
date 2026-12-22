"""Idempotent local demo users from explicit environment credentials."""

import os
from uuid import uuid4

from sqlalchemy import select

from src.config import get_settings
from src.database import get_session_factory
from src.models.user import User, UserRole
from src.services.auth import get_password_hash, verify_password


def seed_demo_users() -> int:
    if get_settings().app_env == "production":
        raise RuntimeError("Demo users are disabled in production")
    pairs = [
        (UserRole.CUSTOMER, "DEMO_CUSTOMER_USERNAME", "DEMO_CUSTOMER_PASSWORD"),
        (UserRole.CONSULTANT, "DEMO_CONSULTANT_USERNAME", "DEMO_CONSULTANT_PASSWORD"),
    ]
    values = [(role, os.getenv(user_key, "").strip(), os.getenv(password_key, ""))
              for role, user_key, password_key in pairs]
    if not any(username or password for _, username, password in values):
        return 0
    if any(not username or not password for _, username, password in values):
        raise ValueError("Both demo usernames and passwords must be supplied")
    if values[0][1] == values[1][1]:
        raise ValueError("Demo usernames must be distinct")
    with get_session_factory()() as db:
        for role, username, password in values:
            user = db.scalar(select(User).where(User.username == username))
            if user is None:
                db.add(User(id=str(uuid4()), username=username,
                            password_hash=get_password_hash(password), role=role, active=True))
            elif user.role != role:
                raise ValueError(f"Demo username {username!r} already has a different role")
            elif not verify_password(password, user.password_hash):
                user.password_hash = get_password_hash(password)
        db.commit()
    return len(values)


if __name__ == "__main__":
    print(f"Demo accounts ready: {seed_demo_users()}")
