"""Reset and seed the local demo world through the application's own flows.

Roster (customer request 2026-10-13): 4 showrooms (2 in TP. Hồ Chí Minh, 2 in
Hà Nội), 1 admin, 2 consultants per showroom, 10 customers (5 per city).
Addresses are public VinFast showroom locations; people, phones and e-mails
are fictional.

Nothing below the showroom list is written as hand-made rows. The script
drives the real HTTP API in-process (FastAPI TestClient, same validation,
routing, history and permissions as the web app):

1. Showrooms are reference data with no create endpoint; they are upserted
   like the catalog. The first admin has no API path either (only an admin
   may create an admin), so it is bootstrapped with the production password
   hashing. Everything else goes through the API.
2. The admin signs in on the staff portal, creates every consultant
   (POST /auth/register/consultant) and assigns the showroom
   (PATCH /admin/consultants/{id}).
3. Each customer registers (POST /auth/register/customer), signs in on the
   customer portal, confirms needs (PATCH /profile), compares models
   (PUT /sessions/{id}), may chat with the AI (POST /chat, a paid LLM call;
   --no-chat skips it), then books a test drive or asks for a consultation.
4. Lead routing offers the lead to the showroom team (decision 0002: every
   consultant of the pool is notified, the first to claim it owns it). The
   seed lets the pool member with the fewest open leads claim it
   (POST /staff/leads/{id}/claim) and work it: contact, review of the AI
   shortlist, schedule/complete the drive, convert or close. Two leads stay
   open in their pool, and the admin assigns one lead by hand.

Credentials and a summary of what was seeded are written to
.local/demo-accounts.json and .local/demo-accounts.md (both gitignored).
Existing passwords are kept for usernames already in the file.

Usage:
    python -m scripts.create_demo_accounts --reset            # wipe accounts and their data, rebuild
    python -m scripts.create_demo_accounts --reset --no-chat  # same, without LLM chat turns
    python -m scripts.create_demo_accounts                    # top up: create what is missing only
"""

import os

# The API's per-IP limits (10 sign-ups an hour, 10 logins a minute) live in
# this process's memory; lift them for this seeding process only.
os.environ["REGISTER_RATE_PER_HOUR"] = "1000"
os.environ["LOGIN_RATE_PER_MINUTE"] = "1000"
os.environ["CHAT_RATE_PER_MINUTE"] = "1000"

import argparse  # noqa: E402
import json  # noqa: E402
import secrets  # noqa: E402
import time  # noqa: E402
from dataclasses import dataclass  # noqa: E402
from datetime import UTC, date, datetime, timedelta  # noqa: E402
from uuid import uuid4  # noqa: E402

from sqlalchemy import select, text  # noqa: E402

from src.config import get_settings  # noqa: E402
from src.database import get_session_factory  # noqa: E402
from src.models.showroom import Showroom  # noqa: E402
from src.models.user import User, UserRole  # noqa: E402
from src.services.auth import get_password_hash, verify_password  # noqa: E402

CREDENTIAL_FILE = os.path.join(".local", "demo-accounts.json")
SUMMARY_FILE = os.path.join(".local", "demo-accounts.md")
HOTLINE = "1900 23 23 89"

SHOWROOMS = (
    {"id": "sr-hcm-landmark81", "name": "VinFast Landmark 81", "city": "hcm",
     "address": "Tầng B1, Vincom Center Landmark 81, 720A Điện Biên Phủ, Bình Thạnh, TP. Hồ Chí Minh",
     "opening_hours": "09:00 – 22:00 hằng ngày", "latitude": 10.7951, "longitude": 106.7218},
    {"id": "sr-hcm-thuduc", "name": "VFXanh Thủ Đức", "city": "hcm",
     "address": "50 Nguyễn Văn Tăng, Phường Long Bình, TP. Hồ Chí Minh",
     "opening_hours": "08:00 – 18:00 (Thứ 2 – Chủ nhật)", "latitude": 10.8460, "longitude": 106.8180},
    {"id": "sr-hn-phamvandong", "name": "VinFast Phạm Văn Đồng", "city": "hn",
     "address": "166 Phạm Văn Đồng, Bắc Từ Liêm, Hà Nội",
     "opening_hours": "08:00 – 18:00 (Thứ 2 – Chủ nhật)", "latitude": 21.0530, "longitude": 105.7800},
    {"id": "sr-hn-longbien", "name": "VinFast Long Biên", "city": "hn",
     "address": "Vincom Plaza Long Biên, Phố Chu Huy Mân, Long Biên, Hà Nội",
     "opening_hours": "09:00 – 22:00 hằng ngày", "latitude": 21.0505, "longitude": 105.9150},
)
SHOWROOM_BY_ID = {item["id"]: item for item in SHOWROOMS}
CITY_LABELS = {"hcm": "TP. Hồ Chí Minh", "hn": "Hà Nội"}


@dataclass(frozen=True)
class Account:
    key: str
    role: UserRole
    username: str
    full_name: str
    phone: str
    city: str | None = None
    showroom_id: str | None = None


ADMIN = Account("admin", UserRole.ADMIN, "admin.demo@p088.local", "Quản trị hệ thống", "0900000300")
CONSULTANTS = (
    Account("consultant_lan", UserRole.CONSULTANT, "tvv.lan@p088.local", "Nguyễn Ngọc Lan", "0900000301",
            showroom_id="sr-hcm-landmark81"),
    Account("consultant_khoa", UserRole.CONSULTANT, "tvv.khoa@p088.local", "Đỗ Minh Khoa", "0900000305",
            showroom_id="sr-hcm-landmark81"),
    Account("consultant_minh", UserRole.CONSULTANT, "tvv.minh@p088.local", "Trần Quang Minh", "0900000302",
            showroom_id="sr-hcm-thuduc"),
    Account("consultant_thao", UserRole.CONSULTANT, "tvv.thao@p088.local", "Phan Thanh Thảo", "0900000306",
            showroom_id="sr-hcm-thuduc"),
    Account("consultant_hoa", UserRole.CONSULTANT, "tvv.hoa@p088.local", "Lê Thị Hoa", "0900000303",
            showroom_id="sr-hn-phamvandong"),
    Account("consultant_nam", UserRole.CONSULTANT, "tvv.nam@p088.local", "Vũ Hoàng Nam", "0900000307",
            showroom_id="sr-hn-phamvandong"),
    Account("consultant_tuan", UserRole.CONSULTANT, "tvv.tuan@p088.local", "Phạm Anh Tuấn", "0900000304",
            showroom_id="sr-hn-longbien"),
    Account("consultant_ngoc", UserRole.CONSULTANT, "tvv.ngoc@p088.local", "Trịnh Bảo Ngọc", "0900000308",
            showroom_id="sr-hn-longbien"),
)
CUSTOMERS = (
    Account("customer", UserRole.CUSTOMER, "customer.demo@p088.local", "Võ Thanh Tâm", "0900000201", "hcm"),
    Account("customer_huy", UserRole.CUSTOMER, "khach.huy@p088.local", "Đặng Gia Huy", "0900000202", "hcm"),
    Account("customer_mai", UserRole.CUSTOMER, "khach.mai@p088.local", "Lý Tuyết Mai", "0900000205", "hcm"),
    Account("customer_phong", UserRole.CUSTOMER, "khach.phong@p088.local", "Ngô Thanh Phong", "0900000206", "hcm"),
    Account("customer_vy", UserRole.CUSTOMER, "khach.vy@p088.local", "Huỳnh Tường Vy", "0900000207", "hcm"),
    Account("customer_trang", UserRole.CUSTOMER, "khach.trang@p088.local", "Bùi Thu Trang", "0900000203", "hn"),
    Account("customer_ducanh", UserRole.CUSTOMER, "khach.ducanh@p088.local", "Hoàng Đức Anh", "0900000204", "hn"),
    Account("customer_quan", UserRole.CUSTOMER, "khach.quan@p088.local", "Đinh Hồng Quân", "0900000208", "hn"),
    Account("customer_ha", UserRole.CUSTOMER, "khach.ha@p088.local", "Nguyễn Thu Hà", "0900000209", "hn"),
    Account("customer_son", UserRole.CUSTOMER, "khach.son@p088.local", "Tạ Văn Sơn", "0900000210", "hn"),
)
ROSTER = (ADMIN, *CONSULTANTS, *CUSTOMERS)


@dataclass(frozen=True)
class Journey:
    """What one customer does on the site, and what staff then do with the lead.

    ``consultant`` lists what the consultant who claims the lead does:
    contact, qualify, review:approve, review:adjust:<variant,...>, schedule,
    complete, convert, lose. Without consultant actions the lead stays open in
    its pool. ``admin`` may contain "assign" (to the least-loaded consultant
    of the lead's pool).
    """

    customer: str
    profile: dict
    request: str  # "test_drive" (/test-drive) or "contact" (/contact)
    vehicle: str = ""  # contact form: vehicle id
    variant: str = ""  # test-drive form: variant id
    showroom: str | None = None
    slot: str | None = None
    in_days: int = 3
    note: str | None = None
    source: str = "contact"  # contact form opened from the chat uses "chat"
    compare: tuple[str, ...] = ()
    chat: tuple[str, ...] = ()
    consultant: tuple[str, ...] = ()
    admin: tuple[str, ...] = ()


ADJUST_NOTE = "Khách muốn phiên bản trang bị cao hơn"
APPROVE_NOTE = "Đề xuất phù hợp ngân sách và nhu cầu của khách"
JOURNEYS = (
    Journey("customer",
            {"budget_max_vnd": 900_000_000, "family_size": 4, "seat_count": 5, "usage": "family",
             "daily_distance_km": 40, "charging_availability": "home", "priorities": ["safety", "comfort"]},
            "test_drive", variant="vf6_plus", showroom="sr-hcm-landmark81", slot="10:00-12:00", in_days=3,
            note="Muốn lái thử cuối tuần, đi cùng gia đình.",
            chat=("Gia đình mình 4 người, ngân sách khoảng 900 triệu, chủ yếu đi trong thành phố.",
                  "Tư vấn xe phù hợp giúp mình"),
            consultant=("contact", "review:approve", "schedule")),
    Journey("customer_huy",
            {"budget_max_vnd": 1_000_000_000, "family_size": 2, "usage": "mixed", "daily_distance_km": 60,
             "charging_availability": "workplace", "priorities": ["range", "technology"]},
            "test_drive", variant="vf7_plus", showroom="sr-hcm-thuduc", slot="15:30-17:30", in_days=2,
            note="Quan tâm chi phí sạc và gói thuê pin.", compare=("vf7_plus", "vf7_eco", "vf6_plus")),
    Journey("customer_mai",
            {"budget_max_vnd": 450_000_000, "family_size": 1, "usage": "city", "daily_distance_km": 20,
             "charging_availability": "home", "priorities": ["budget"]},
            "contact", vehicle="vf3", showroom="sr-hcm-landmark81", slot="evening",
            compare=("vf3_plus", "vf3_eco"), consultant=("contact",)),
    Journey("customer_phong",
            {"budget_max_vnd": 1_600_000_000, "family_size": 5, "seat_count": 5, "usage": "long_distance",
             "daily_distance_km": 80, "charging_availability": "home_and_workplace",
             "priorities": ["range", "comfort", "performance"]},
            "test_drive", variant="vf8_plus", showroom="sr-hcm-thuduc", slot="08:00-10:00", in_days=0,
            note="Đi công tác Đồng Nai – Vũng Tàu hằng tuần.",
            chat=("Mình cần SUV 5 chỗ đi công tác đường dài, ngân sách tầm 1,6 tỷ.", "Tư vấn xe phù hợp"),
            consultant=("contact", "review:adjust:vf8_plus,vf9_eco", "schedule", "complete", "convert")),
    Journey("customer_vy",
            {"budget_max_vnd": 750_000_000, "family_size": 4, "seat_count": 7, "usage": "mixed",
             "daily_distance_km": 150, "charging_availability": "public_only", "priorities": ["budget", "cargo"]},
            "contact", vehicle="limo_green", slot="anytime"),
    Journey("customer_trang",
            {"budget_max_vnd": 350_000_000, "family_size": 1, "usage": "city", "daily_distance_km": 15,
             "charging_availability": "home", "priorities": ["budget"]},
            "test_drive", variant="vf3_plus", showroom="sr-hn-phamvandong", slot="08:00-10:00", in_days=4,
            note="Xe đi làm trong phố, cần chỗ đỗ gọn.", compare=("vf3_plus", "vf2_base"),
            consultant=("contact", "schedule")),
    Journey("customer_ducanh",
            {"budget_max_vnd": 2_200_000_000, "family_size": 6, "seat_count": 7, "usage": "family",
             "daily_distance_km": 50, "charging_availability": "home", "priorities": ["comfort", "safety"]},
            "test_drive", variant="vf9_plus_7", showroom="sr-hn-longbien", slot="13:30-15:30", in_days=0,
            note="Gia đình 6 người, ưu tiên hàng ghế 3.",
            chat=("Nhà mình 6 người, cần xe 7 chỗ rộng rãi, ngân sách khoảng 2,2 tỷ.", "Tư vấn xe phù hợp"),
            consultant=("contact", "review:approve", "schedule", "complete", "convert")),
    Journey("customer_quan",
            {"budget_max_vnd": 600_000_000, "family_size": 3, "usage": "city", "daily_distance_km": 30,
             "charging_availability": "public_only", "priorities": ["budget", "technology"]},
            "contact", vehicle="vf5", showroom="sr-hn-longbien", slot="afternoon",
            consultant=("contact", "lose")),
    Journey("customer_ha",
            {"budget_max_vnd": 800_000_000, "family_size": 5, "seat_count": 7, "usage": "weekend_trip",
             "daily_distance_km": 35, "charging_availability": "home", "priorities": ["cargo", "comfort"]},
            "test_drive", variant="vf_mpv7_base", showroom="sr-hn-phamvandong", slot="18:00-20:00", in_days=5,
            note="Muốn xem khoang hành lý khi gập hàng ghế 3.", compare=("vf_mpv7_base", "limo_green_sl1vv"),
            admin=("assign",)),
    Journey("customer_son",
            {"budget_max_vnd": 900_000_000, "family_size": 2, "usage": "weekend_trip", "daily_distance_km": 45,
             "charging_availability": "home", "priorities": ["performance"]},
            "contact", vehicle="vf_wild", showroom="sr-hn-longbien", slot="morning", source="chat",
            chat=("Mình thích xe gầm cao chạy được đường xấu, VinFast có bán tải điện không?",),
            consultant=("contact", "qualify")),
)


class SeedError(RuntimeError):
    pass


# ---------------------------------------------------------------- credentials

def _known_passwords(data: dict) -> dict[str, str]:
    """Username -> password from the current file or the earlier flat layout."""
    entries = data.get("accounts") if isinstance(data.get("accounts"), dict) else data
    known = {}
    for entry in entries.values():
        if isinstance(entry, dict) and entry.get("password"):
            known[entry.get("username") or entry.get("email")] = entry["password"]
    return known


def _load_or_create_credentials() -> dict:
    """Credentials for the whole roster; keeps passwords of usernames already in the file."""
    data: dict = {}
    if os.path.exists(CREDENTIAL_FILE):
        with open(CREDENTIAL_FILE, encoding="utf-8") as handle:
            data = json.load(handle)
    known = _known_passwords(data)
    accounts = {}
    for account in ROSTER:
        showroom = SHOWROOM_BY_ID.get(account.showroom_id or "")
        accounts[account.key] = {
            "username": account.username,
            "email": account.username,
            "phone": account.phone,
            "password": known.get(account.username) or secrets.token_urlsafe(18),
            "role": account.role.value.upper(),
            "full_name": account.full_name,
            "city": showroom["city"] if showroom else account.city,
            "showroom_id": account.showroom_id,
            "showroom": showroom["name"] if showroom else None,
        }
    result = {
        "environment": "development",
        "generated_at": data.get("generated_at") or datetime.now(UTC).isoformat(),
        "accounts": accounts,
        "seed": data.get("seed"),
    }
    _write_json(result)
    return result


def _write_json(data: dict) -> None:
    os.makedirs(os.path.dirname(CREDENTIAL_FILE), exist_ok=True)
    with open(CREDENTIAL_FILE, "w", encoding="utf-8") as handle:
        json.dump(data, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    try:
        os.chmod(CREDENTIAL_FILE, 0o600)
    except OSError:
        pass


STATUS_VI = {"new": "Mới", "contacted": "Đã liên hệ", "qualified": "Tiềm năng", "converted": "Đã chuyển đổi",
             "lost": "Đã đóng", "requested": "Chờ xác nhận", "scheduled": "Đã xác nhận",
             "completed": "Đã lái thử", "cancelled": "Đã hủy"}
REASON_VI = {"showroom": "đội showroom khách chọn", "city": "các showroom cùng thành phố",
             "global": "toàn hệ thống", "manual": "admin phân công"}


def _write_summary(data: dict) -> None:
    accounts = data["accounts"]
    seed = data.get("seed") or {}
    lines = [
        "# Tài khoản demo V-Showroom (local, không commit)",
        "",
        f"Seed lúc {seed.get('seeded_at', '?')} bằng `python -m scripts.create_demo_accounts"
        f"{' --reset' if seed.get('reset') else ''}{' --no-chat' if seed.get('chat') == 'skipped' else ''}`.",
        "Khách hàng đăng nhập ở `/login` (tên đăng nhập, email hoặc SĐT). Nhân viên đăng nhập ở `/staff/login`,"
        " chọn đúng vai trò.",
        "",
        "## Nhân viên",
        "",
        "| Vai trò | Họ tên | Đăng nhập | SĐT | Mật khẩu | Showroom |",
        "|---|---|---|---|---|---|",
    ]
    for account in (ADMIN, *CONSULTANTS):
        entry = accounts[account.key]
        role = "Quản trị viên" if account.role == UserRole.ADMIN else "Tư vấn viên"
        lines.append(f"| {role} | {entry['full_name']} | `{entry['username']}` | {entry['phone']} |"
                     f" `{entry['password']}` | {entry['showroom'] or 'Toàn hệ thống'} |")
    lines += ["", "## Khách hàng", "",
              "| Họ tên | Đăng nhập | SĐT | Mật khẩu | Khu vực | Hành trình đã seed |",
              "|---|---|---|---|---|---|"]
    journeys = {item["customer"]: item for item in seed.get("journeys", [])}
    for account in CUSTOMERS:
        entry = accounts[account.key]
        journey = journeys.get(account.key)
        story = "—"
        if journey:
            parts = [journey["request_label"], journey.get("vehicle_name") or "",
                     f"lead {STATUS_VI.get(journey.get('lead_status'), journey.get('lead_status'))}"]
            if journey.get("test_drive_status"):
                parts.append(f"lái thử {STATUS_VI.get(journey['test_drive_status'], journey['test_drive_status'])}")
            if journey.get("consultant"):
                how = "admin giao" if journey.get("assignment_reason") == "manual" else "tự nhận"
                parts.append(f"TVV {journey['consultant']} ({how})")
            else:
                parts.append(f"chờ đội nhận ({REASON_VI.get(journey.get('pool'), '')})")
            if journey.get("chat_turns"):
                parts.append(f"{journey['chat_turns']} lượt chat AI")
            story = ", ".join(p for p in parts if p)
        lines.append(f"| {entry['full_name']} | `{entry['username']}` | {entry['phone']} | `{entry['password']}` |"
                     f" {CITY_LABELS.get(entry['city'], '')} | {story} |")
    lines.append("")
    with open(SUMMARY_FILE, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


# ------------------------------------------------------------------- database

# Everything that belongs to accounts, children first. The catalog and the
# showroom list are kept. Leads cascade to history, reviews, vehicles, drives.
RESET_TABLES = ("message_feedback", "behavior_events", "leads", "guest_chat_quotas",
                "conversation_messages", "session_variants", "sessions", "customer_profiles", "users")


def reset_accounts(db) -> dict[str, int]:
    counts = {}
    for table in RESET_TABLES:
        counts[table] = db.execute(text(f"DELETE FROM {table}")).rowcount  # noqa: S608 - fixed table names
    keep = [item["id"] for item in SHOWROOMS]
    counts["showrooms"] = db.query(Showroom).filter(Showroom.id.not_in(keep)).delete(synchronize_session=False)
    db.commit()
    return counts


def ensure_showrooms(db) -> None:
    for item in SHOWROOMS:
        showroom = db.get(Showroom, item["id"])
        if showroom is None:
            db.add(Showroom(phone=HOTLINE, active=True, **item))
        else:
            for key, value in item.items():
                setattr(showroom, key, value)
            showroom.active = True
    db.commit()


def bootstrap_admin(db, password: str) -> None:
    """The first admin cannot be created through the API (only admins create admins)."""
    user = db.scalar(select(User).where(User.username == ADMIN.username))
    if user is None:
        user = User(id=str(uuid4()), username=ADMIN.username, password_hash=get_password_hash(password),
                    role=UserRole.ADMIN, active=True)
        db.add(user)
    elif not verify_password(password, user.password_hash):
        user.password_hash = get_password_hash(password)
    user.full_name, user.phone, user.email, user.active = ADMIN.full_name, ADMIN.phone, ADMIN.username, True
    db.commit()


# ------------------------------------------------------------------------ API

class Api:
    def __init__(self, client):
        self.client = client

    def call(self, method: str, path: str, *, token: str | None = None, expect=(200, 201), **kwargs):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        response = self.client.request(method, f"/api/v1{path}", headers=headers, **kwargs)
        if response.status_code not in expect:
            raise SeedError(f"{method} {path} -> {response.status_code}: {response.text[:400]}")
        return response.json() if response.content else None

    def login(self, username: str, password: str, portal: str, role: str | None = None) -> str:
        params = {"portal": portal, **({"role": role} if role else {})}
        return self.call("POST", "/auth/token", params=params,
                         data={"username": username, "password": password})["access_token"]


def ensure_consultants(api: Api, admin_token: str, accounts: dict) -> int:
    """Admin creates each missing consultant, then assigns the showroom (Showroom & đội ngũ)."""
    existing = {item["username"]: item for item in api.call("GET", "/admin/consultants", token=admin_token)}
    created = 0
    for account in CONSULTANTS:
        entry = accounts[account.key]
        item = existing.get(account.username)
        if item is None:
            item = api.call("POST", "/auth/register/consultant", token=admin_token, json={
                "username": account.username, "password": entry["password"], "password_confirm": entry["password"],
                "full_name": account.full_name, "phone": account.phone, "email": account.username})
            created += 1
        api.call("PATCH", f"/admin/consultants/{item['id']}", token=admin_token,
                 json={"showroom_id": account.showroom_id, "active": True})
    return created


def _session_id() -> str:
    # Same shape the web app uses for a session started outside the chat.
    time.sleep(0.002)
    return f"session-{time.time_ns() // 1_000_000}"


def _customer_token(api: Api, account: Account, entry: dict) -> tuple[str, bool]:
    """Register like the web form (when new), then sign in on the customer portal."""
    created = False
    try:
        api.call("POST", "/auth/register/customer", json={
            "username": account.username, "password": entry["password"], "password_confirm": entry["password"],
            "full_name": account.full_name, "phone": account.phone, "email": account.username,
            "city": account.city})
        created = True
    except SeedError as exc:
        if "already registered" not in str(exc):
            raise
    return api.login(account.username, entry["password"], "customer"), created


def _chat(api: Api, token: str, messages: tuple[str, ...]) -> tuple[str | None, int]:
    session_id, turns = None, 0
    for message in messages:
        try:
            body = {"message": message, **({"session_id": session_id} if session_id else {})}
            session_id = api.call("POST", "/chat", token=token, json=body)["session_id"]
            turns += 1
        except SeedError as exc:
            print(f"  chat skipped after {turns} turn(s): {str(exc)[:160]}")
            break
    return session_id, turns


def run_journey(api: Api, journey: Journey, accounts: dict, admin_token: str, staff: dict, with_chat: bool) -> dict:
    account = next(a for a in CUSTOMERS if a.key == journey.customer)
    entry = accounts[account.key]
    token, _ = _customer_token(api, account, entry)
    if api.call("GET", "/leads/mine", token=token):
        return {"customer": account.key, "skipped": "already has leads"}

    session_id, turns = (None, 0)
    if with_chat and journey.chat:
        session_id, turns = _chat(api, token, journey.chat)
    if not turns:
        # Needs confirmed on /profile (the chat fills them when it runs).
        api.call("PATCH", "/profile", token=token, json=journey.profile)
    if session_id is None:
        session_id = _session_id()
        # /compare persists the shortlist into the session (ensureSessionExists + saveSession).
        api.call("PUT", f"/sessions/{session_id}", token=token, json={"compare_variant_ids": list(journey.compare)})

    showroom = SHOWROOM_BY_ID.get(journey.showroom or "")
    key = f"seed-{account.key}-1"
    drive_id = None
    if journey.request == "test_drive":
        drive = api.call("POST", "/test-drive-requests", token=token, json={
            "name": account.full_name, "phone": account.phone, "email": account.username,
            "session_id": session_id, "variant_id": journey.variant,
            "requested_date": (date.today() + timedelta(days=journey.in_days)).isoformat(),
            "preferred_location": f"{showroom['name']} — {showroom['address']}" if showroom else None,
            "showroom_id": journey.showroom, "preferred_time": journey.slot, "note": journey.note,
            "idempotency_key": key})
        lead_id, drive_id = drive["lead_id"], drive["id"]
    else:
        lead = api.call("POST", "/leads", token=token, json={
            "name": account.full_name, "phone": account.phone, "email": account.username,
            "session_id": session_id, "interested_vehicle_ids": [journey.vehicle],
            "preferred_contact_time": journey.slot, "showroom_id": journey.showroom,
            "city": account.city, "source": journey.source if turns or journey.source != "chat" else "contact",
            "idempotency_key": key})
        lead_id = lead["lead_id"]

    def admin_lead() -> dict:
        return next(item for item in api.call("GET", "/admin/leads", token=admin_token) if item["lead_id"] == lead_id)

    def pool_members() -> list[dict]:
        """Consultants who got a claimable notice for this lead, least busy first (open, then total leads)."""
        load = {item["id"]: (item["open_lead_count"], item["assigned_lead_count"])
                for item in api.call("GET", "/admin/consultants", token=admin_token)}
        offered = [member for member in staff.values()
                   if any(n["lead_id"] == lead_id and n["can_claim"]
                          for n in api.call("GET", "/staff/notifications", token=member["token"])["items"])]
        return sorted(offered, key=lambda member: (load.get(member["id"], (0, 0)), member["username"]))

    routed = admin_lead()
    review_result = None
    owner = None
    if journey.consultant:
        pool = pool_members()
        if not pool:
            raise SeedError(f"lead {lead_id} was offered to nobody")
        owner = pool[0]
        api.call("POST", f"/staff/leads/{lead_id}/claim", token=owner["token"])
    for action in journey.admin:
        if action == "assign":
            owner = pool_members()[0]
            api.call("PATCH", f"/admin/leads/{lead_id}/assign", token=admin_token, json={"consultant_id": owner["id"]})
    consultant_token = owner["token"] if owner else None
    for action in journey.consultant:
        if action in ("contact", "qualify", "convert", "lose"):
            status = {"contact": "contacted", "qualify": "qualified", "convert": "converted", "lose": "lost"}[action]
            api.call("PATCH", f"/consultant/leads/{lead_id}", token=consultant_token, json={"status": status})
        elif action == "schedule":
            api.call("POST", f"/consultant/leads/test-drives/{drive_id}/schedule", token=consultant_token)
        elif action == "complete":
            api.call("PATCH", f"/consultant/leads/test-drives/{drive_id}", token=consultant_token,
                     json={"status": "completed"})
        elif action.startswith("review:"):
            review = api.call("GET", f"/consultant/leads/{lead_id}/review", token=consultant_token)
            ai = review["ai_variant_ids"]
            if not ai:
                review_result = "no AI shortlist"
                continue
            wanted = action.split(":", 2)[2].split(",") if action.startswith("review:adjust:") else []
            if wanted and wanted != ai:
                payload = {"status": "adjusted", "approved_variant_ids": wanted, "consultant_note": ADJUST_NOTE}
            else:
                payload = {"status": "approved", "approved_variant_ids": ai, "consultant_note": APPROVE_NOTE}
            api.call("PATCH", f"/consultant/leads/{lead_id}/review", token=consultant_token, json=payload)
            review_result = payload["status"]

    final = admin_lead()
    drive_status = None
    if drive_id:
        drives = api.call("GET", "/admin/test-drives", token=admin_token)
        drive_status = next((d["status"] for d in drives if d["id"] == drive_id), None)
        if drive_status is None:  # completed drives leave the actionable queue
            mine = api.call("GET", "/leads/mine", token=token)
            drive_status = next((m["test_drive_status"] for m in mine if m["lead_id"] == lead_id), None)
    mine = next(m for m in api.call("GET", "/leads/mine", token=token) if m["lead_id"] == lead_id)
    return {
        "customer": account.key, "lead_id": lead_id,
        "request": journey.request, "request_label": "Đặt lái thử" if journey.request == "test_drive" else "Yêu cầu tư vấn",
        "vehicle_name": ", ".join(mine.get("vehicle_names") or []),
        "showroom": final["showroom_name"], "consultant": final["consultant_name"],
        "assignment_reason": final["assignment_reason"], "pool": routed["assignment_reason"],
        "claimed": bool(journey.consultant),
        "lead_status": final["status"], "test_drive_status": drive_status,
        "review": review_result, "chat_turns": turns, "source": final["source"],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--reset", action="store_true", help="delete every account and its data first")
    parser.add_argument("--no-chat", action="store_true", help="skip the AI chat turns (no LLM calls)")
    args = parser.parse_args()
    if get_settings().app_env == "production":
        raise RuntimeError("Demo seeding is disabled in production")

    data = _load_or_create_credentials()
    accounts = data["accounts"]
    with get_session_factory()() as db:
        removed = reset_accounts(db) if args.reset else {}
        ensure_showrooms(db)
        bootstrap_admin(db, accounts["admin"]["password"])

    from fastapi.testclient import TestClient

    from src.main import app

    # No context manager: the catalog warm-up in the app lifespan is not needed here.
    api = Api(TestClient(app))
    admin_token = api.login(ADMIN.username, accounts["admin"]["password"], "staff", "admin")
    created_consultants = ensure_consultants(api, admin_token, accounts)
    staff = {}
    for item in api.call("GET", "/admin/consultants", token=admin_token):
        account = next((a for a in CONSULTANTS if a.username == item["username"]), None)
        if account and item["active"]:
            token = api.login(account.username, accounts[account.key]["password"], "staff", "consultant")
            staff[item["id"]] = {**item, "token": token}

    journeys = []
    for journey in JOURNEYS:
        print(f"- {journey.customer}: {journey.request} {journey.variant or journey.vehicle}")
        journeys.append(run_journey(api, journey, accounts, admin_token, staff, with_chat=not args.no_chat))

    data["seed"] = {
        "seeded_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "reset": args.reset,
        "chat": "skipped" if args.no_chat else "llm",
        "method": "in-process HTTP API: admin creates consultants, customers register, log in, confirm needs, "
                  "compare/chat, book or request; routing offers the lead to a showroom team; the least-loaded "
                  "member claims and works it",
        "journeys": journeys,
    }
    _write_json(data)
    _write_summary(data)
    print("Demo world ready:", CREDENTIAL_FILE, "and", SUMMARY_FILE)
    print(json.dumps({"removed": removed, "showrooms": len(SHOWROOMS), "admins": 1,
                      "consultants": len(staff), "consultants_created": created_consultants,
                      "customers": len(CUSTOMERS), "journeys": len([j for j in journeys if "lead_id" in j])},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
