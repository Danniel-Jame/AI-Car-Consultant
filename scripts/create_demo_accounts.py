"""Create idempotent local demo accounts for customer + consultant.

Reads credentials from .local/demo-accounts.json, generating the file
with strong random passwords on first run. Reuses the production
password-hashing code path; refuses to run in production.

Usage:
    python -m scripts.create_demo_accounts
"""

import json
import os
import secrets
from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import select

from src.config import get_settings
from src.database import get_session_factory
from src.models.user import User, UserRole
from src.services.auth import get_password_hash, verify_password

CREDENTIAL_FILE = os.path.join(".local", "demo-accounts.json")

ROLES = (
    ("customer", UserRole.CUSTOMER),
    ("consultant", UserRole.CONSULTANT),
    ("admin", UserRole.ADMIN),
)


def _fresh_credentials() -> dict:
    generated_at = datetime.now(UTC).isoformat()
    data: dict = {"environment": "development", "generated_at": generated_at}
    for key, role in ROLES:
        data[key] = {
            "email": f"{key}.demo@p088.local",
            "password": secrets.token_urlsafe(24),
            "role": role.value.upper(),
        }
    return data


def _load_or_create_credentials() -> dict:
    if os.path.exists(CREDENTIAL_FILE):
        with open(CREDENTIAL_FILE, encoding="utf-8") as handle:
            data = json.load(handle)
        modified = False
        for key, role in ROLES:
            entry = data.get(key)
            if not entry or not entry.get("email") or not entry.get("password"):
                data[key] = {
                    "email": f"{key}.demo@p088.local",
                    "password": secrets.token_urlsafe(24),
                    "role": role.value.upper(),
                }
                modified = True
        if modified:
            with open(CREDENTIAL_FILE, "w", encoding="utf-8") as handle:
                json.dump(data, handle, indent=2)
                handle.write("\n")
        return data
    data = _fresh_credentials()
    os.makedirs(os.path.dirname(CREDENTIAL_FILE), exist_ok=True)
    with open(CREDENTIAL_FILE, "w", encoding="utf-8") as handle:
        json.dump(data, handle, indent=2)
        handle.write("\n")
    try:
        os.chmod(CREDENTIAL_FILE, 0o600)
    except OSError:
        pass
    return data


def ensure_accounts(data: dict) -> None:
    with get_session_factory()() as db:
        for key, role in ROLES:
            username = data[key]["email"]
            password = data[key]["password"]
            user = db.scalar(select(User).where(User.username == username))
            if user is None:
                db.add(User(id=str(uuid4()), username=username,
                            password_hash=get_password_hash(password),
                            role=role, active=True))
            else:
                user.role = role
                user.active = True
                if not verify_password(password, user.password_hash):
                    user.password_hash = get_password_hash(password)
        db.commit()


def main() -> None:
    if get_settings().app_env == "production":
        raise RuntimeError("Demo account seeding is disabled in production")
    data = _load_or_create_credentials()
    ensure_accounts(data)
    print("Demo accounts ready:")
    print(CREDENTIAL_FILE)


if __name__ == "__main__":
    main()
