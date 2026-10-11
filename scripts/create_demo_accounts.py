"""Create idempotent local demo accounts: customer, admin and a consultant team.

Reads credentials from .local/demo-accounts.json, generating the file
with strong random passwords on first run (missing entries are added,
existing passwords are kept). Reuses the production password-hashing
code path; refuses to run in production.

Demo leads from data/leads_seed.json that are still unassigned are then
spread round-robin across the consultant team, so every consultant has
a realistic workload. Leads created by real users are never touched.

Usage:
    python -m scripts.create_demo_accounts
"""

import json
import os
import secrets
from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import select, update

from src.config import get_settings
from src.database import get_session_factory
from src.models.lead import Lead
from src.models.user import User, UserRole
from src.services.auth import get_password_hash, verify_password

CREDENTIAL_FILE = os.path.join(".local", "demo-accounts.json")

# (credential key, role, username). "consultant" keeps its historical username.
ROLES = (
    ("customer", UserRole.CUSTOMER, "customer.demo@p088.local"),
    ("consultant", UserRole.CONSULTANT, "consultant.demo@p088.local"),
    ("admin", UserRole.ADMIN, "admin.demo@p088.local"),
    ("consultant_lan", UserRole.CONSULTANT, "tvv.lan@p088.local"),
    ("consultant_minh", UserRole.CONSULTANT, "tvv.minh@p088.local"),
    ("consultant_hoa", UserRole.CONSULTANT, "tvv.hoa@p088.local"),
    ("consultant_tuan", UserRole.CONSULTANT, "tvv.tuan@p088.local"),
    ("consultant_linh", UserRole.CONSULTANT, "tvv.linh@p088.local"),
)
DEMO_LEAD_PREFIX = "lead-demo-"


def _entry(role: UserRole, username: str) -> dict:
    return {"email": username, "password": secrets.token_urlsafe(24), "role": role.value.upper()}


def _fresh_credentials() -> dict:
    generated_at = datetime.now(UTC).isoformat()
    data: dict = {"environment": "development", "generated_at": generated_at}
    for key, role, username in ROLES:
        data[key] = _entry(role, username)
    return data


def _load_or_create_credentials() -> dict:
    if os.path.exists(CREDENTIAL_FILE):
        with open(CREDENTIAL_FILE, encoding="utf-8") as handle:
            data = json.load(handle)
        modified = False
        for key, role, username in ROLES:
            entry = data.get(key)
            if not entry or not entry.get("email") or not entry.get("password"):
                data[key] = _entry(role, username)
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
        for key, role, _ in ROLES:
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


def distribute_demo_leads(data: dict) -> int:
    """Round-robin unassigned seed leads across the demo consultant team."""
    usernames = sorted(data[key]["email"] for key, role, _ in ROLES if role == UserRole.CONSULTANT)
    with get_session_factory()() as db:
        consultant_ids = [db.scalar(select(User.id).where(User.username == name)) for name in usernames]
        lead_ids = db.scalars(
            select(Lead.lead_id)
            .where(Lead.consultant_id.is_(None), Lead.lead_id.startswith(DEMO_LEAD_PREFIX))
            .order_by(Lead.lead_id)
        ).all()
        for index, lead_id in enumerate(lead_ids):
            db.execute(update(Lead).where(Lead.lead_id == lead_id)
                       .values(consultant_id=consultant_ids[index % len(consultant_ids)]))
        db.commit()
    return len(lead_ids)


def main() -> None:
    if get_settings().app_env == "production":
        raise RuntimeError("Demo account seeding is disabled in production")
    data = _load_or_create_credentials()
    ensure_accounts(data)
    assigned = distribute_demo_leads(data)
    print("Demo accounts ready:")
    print(CREDENTIAL_FILE)
    print(f"Demo leads assigned to the consultant team: {assigned}")


if __name__ == "__main__":
    main()
