"""Reset and seed the local demo world through the application's own flows.

Roster: 4 showrooms (2 in TP. Hồ Chí Minh, 2 in Hà Nội), 1 admin, 2
consultants per showroom and 48 customers (24 per city). Addresses are public
VinFast showroom locations; people, phones and e-mails are fictional.

History (customer requests 2026-10-14): about 60 days of closed leads so the
dashboards, every consultant's analytics and the vehicle-trend page have
something to show, and **no open work** — every seeded lead ends "Hoàn tất"
or "Không liên hệ được" and every test drive is completed or cancelled — so
the to-do lists are empty for manual testing. Leads follow the consultation
lifecycle (new → claimed → consulted → completed, migration 0019): after the
call the consultant classifies the customer (hot / considering / no_need) and
closes the lead with a yes/no on a test drive. Accounts use @vshowroom.vn.

Nothing below the showroom list is written as hand-made rows. The script
drives the real HTTP API in-process (FastAPI TestClient, same validation,
routing, history and permissions as the web app):

1. Showrooms are reference data with no create endpoint; they are upserted
   like the catalog. The first admin has no API path either (only an admin
   may create an admin), so it is bootstrapped with the production password
   hashing. Everything else goes through the API.
2. The admin signs in on the staff portal, creates every consultant
   (POST /auth/register/consultant) and assigns the showroom.
3. Each customer registers, signs in, confirms needs (PATCH /profile) and,
   per request, compares models (PUT /sessions/{id}) and books a test drive or
   asks for a consultation (no LLM chat: no paid model calls).
4. Routing offers the lead to the showroom team (decision 0002); a team member
   claims it (some leads are assigned by the admin) and works it to the end:
   classify after the call, confirm/complete/cancel the drive, then close.
   Each session also gets a short scripted chat transcript and the models the
   assistant suggested (direct rows, no LLM), so the conversation and
   recommendation metrics are not empty.
5. The API stamps everything "now". The last step moves each lead's
   timestamps (lead, history, drive, notices, session, review) back to the
   day it is meant to have happened, so trends span 60 days.

Passwords: when DEMO_ACCOUNT_PASSWORD is set (.env, at least
STAFF_PASSWORD_MIN_LENGTH characters) every demo account uses it, so a team that
shares one value logs in with the same credentials on every machine. Otherwise
passwords already in .local/demo-accounts.json are kept and new usernames get a
random one. Credentials and a summary are written to .local/demo-accounts.json
and .local/demo-accounts.md (both gitignored).

Usage:
    python -m scripts.create_demo_accounts --reset   # wipe accounts and their data, rebuild
    python -m scripts.create_demo_accounts --ensure  # Docker: seed an empty DB, else only sync logins
"""

import os

# The API's per-IP limits (10 sign-ups an hour, 10 logins a minute) live in
# this process's memory; lift them for this seeding process only.
os.environ["REGISTER_RATE_PER_HOUR"] = "10000"
os.environ["LOGIN_RATE_PER_MINUTE"] = "10000"
os.environ["CHAT_RATE_PER_MINUTE"] = "10000"

import argparse  # noqa: E402
import json  # noqa: E402
import random  # noqa: E402
import secrets  # noqa: E402
import time  # noqa: E402
import unicodedata  # noqa: E402
from collections import Counter  # noqa: E402
from dataclasses import dataclass  # noqa: E402
from datetime import UTC, date, datetime, timedelta  # noqa: E402
from uuid import uuid4  # noqa: E402
from zoneinfo import ZoneInfo  # noqa: E402

from sqlalchemy import func, select, text  # noqa: E402

from src.config import get_settings  # noqa: E402
from src.database import get_session_factory  # noqa: E402
from src.models.showroom import Showroom  # noqa: E402
from src.models.user import User, UserRole  # noqa: E402
from src.services.auth import get_password_hash, verify_password  # noqa: E402

CREDENTIAL_FILE = os.path.join(".local", "demo-accounts.json")
SHARED_PASSWORD_ENV = "DEMO_ACCOUNT_PASSWORD"
SUMMARY_FILE = os.path.join(".local", "demo-accounts.md")
HOTLINE = "1900 23 23 89"
LOCAL_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
HISTORY_DAYS = 60
RANDOM_SEED = 20261014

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
    # The largest VinFast 3S in Vietnam (~8,000 m², opened 2024-08); replaces Long Biên so each
    # city lists its two flagship sites.
    {"id": "sr-hn-phantrongtue", "name": "VinFast Phan Trọng Tuệ", "city": "hn",
     "address": "Km2+500 Phan Trọng Tuệ, Thanh Liệt, Thanh Trì, Hà Nội",
     "opening_hours": "08:00 – 18:00 (Thứ 2 – Chủ nhật)", "latitude": 20.9545, "longitude": 105.8105},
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


ADMIN = Account("admin", UserRole.ADMIN, "admin.demo@vshowroom.vn", "Quản trị hệ thống", "0900000300")
CONSULTANTS = (
    Account("consultant_lan", UserRole.CONSULTANT, "tvv.lan@vshowroom.vn", "Nguyễn Ngọc Lan", "0900000301",
            showroom_id="sr-hcm-landmark81"),
    Account("consultant_khoa", UserRole.CONSULTANT, "tvv.khoa@vshowroom.vn", "Đỗ Minh Khoa", "0900000305",
            showroom_id="sr-hcm-landmark81"),
    Account("consultant_minh", UserRole.CONSULTANT, "tvv.minh@vshowroom.vn", "Trần Quang Minh", "0900000302",
            showroom_id="sr-hcm-thuduc"),
    Account("consultant_thao", UserRole.CONSULTANT, "tvv.thao@vshowroom.vn", "Phan Thanh Thảo", "0900000306",
            showroom_id="sr-hcm-thuduc"),
    Account("consultant_hoa", UserRole.CONSULTANT, "tvv.hoa@vshowroom.vn", "Lê Thị Hoa", "0900000303",
            showroom_id="sr-hn-phamvandong"),
    Account("consultant_nam", UserRole.CONSULTANT, "tvv.nam@vshowroom.vn", "Vũ Hoàng Nam", "0900000307",
            showroom_id="sr-hn-phamvandong"),
    Account("consultant_tuan", UserRole.CONSULTANT, "tvv.tuan@vshowroom.vn", "Phạm Anh Tuấn", "0900000304",
            showroom_id="sr-hn-phantrongtue"),
    Account("consultant_ngoc", UserRole.CONSULTANT, "tvv.ngoc@vshowroom.vn", "Trịnh Bảo Ngọc", "0900000308",
            showroom_id="sr-hn-phantrongtue"),
)
# How well each consultant reaches and qualifies customers (scales the chances), so the leaderboard differs.
SKILL = {"consultant_lan": 1.35, "consultant_khoa": 0.8, "consultant_minh": 1.1, "consultant_thao": 0.95,
         "consultant_hoa": 1.25, "consultant_nam": 0.85, "consultant_tuan": 1.0, "consultant_ngoc": 1.15}

# Fictional customers: the first ten keep the usernames of earlier demo rounds.
_NAMED = (
    ("customer", "customer.demo@vshowroom.vn", "Võ Thanh Tâm", "hcm"),
    ("customer_huy", "khach.huy@vshowroom.vn", "Đặng Gia Huy", "hcm"),
    ("customer_mai", "khach.mai@vshowroom.vn", "Lý Tuyết Mai", "hcm"),
    ("customer_phong", "khach.phong@vshowroom.vn", "Ngô Thanh Phong", "hcm"),
    ("customer_vy", "khach.vy@vshowroom.vn", "Huỳnh Tường Vy", "hcm"),
    ("customer_trang", "khach.trang@vshowroom.vn", "Bùi Thu Trang", "hn"),
    ("customer_ducanh", "khach.ducanh@vshowroom.vn", "Hoàng Đức Anh", "hn"),
    ("customer_quan", "khach.quan@vshowroom.vn", "Đinh Hồng Quân", "hn"),
    ("customer_ha", "khach.ha@vshowroom.vn", "Nguyễn Thu Hà", "hn"),
    ("customer_son", "khach.son@vshowroom.vn", "Tạ Văn Sơn", "hn"),
)
_MORE = {
    "hcm": ("Trương Minh Nhật", "Lâm Bảo Châu", "Phạm Quốc Bảo", "Nguyễn Hoài An", "Đoàn Thị Kim Ngân",
            "Hồ Văn Tài", "Châu Ngọc Hân", "Vương Đức Thịnh", "Mai Thanh Hương", "Lương Gia Khánh",
            "Tôn Nữ Diễm My", "Kiều Văn Lộc", "Dương Thảo Nguyên", "Quách Minh Trí", "Cao Thị Bích",
            "La Tuấn Kiệt", "Thái Ngọc Ánh", "Âu Hữu Phước", "Từ Mỹ Linh"),
    "hn": ("Đặng Văn Hùng", "Phí Thị Lan Anh", "Nghiêm Xuân Trường", "Khổng Minh Hằng", "Lại Quang Vinh",
           "Hà Thị Thu Thủy", "Chu Văn Dũng", "Ninh Bảo Ngọc", "Đàm Trung Kiên", "Văn Thị Hồng Nhung",
           "Bạch Đức Long", "Giáp Thị Mai", "Kim Văn Thành", "Mạc Thùy Dung", "Lò Văn Quyết",
           "Ứng Thị Hạnh", "Tống Đức Mạnh", "Hứa Minh Châu", "Phùng Thế Anh"),
}


def _slug(name: str) -> str:
    """"Trương Minh Nhật" -> "nhat.tm" (given name, then the initials of the rest)."""
    plain = unicodedata.normalize("NFD", name.replace("Đ", "D").replace("đ", "d"))
    words = "".join(ch for ch in plain if unicodedata.category(ch) != "Mn").lower().split()
    return f"{words[-1]}.{''.join(word[0] for word in words[:-1])}"


def _customers() -> tuple[Account, ...]:
    people = [Account(key, UserRole.CUSTOMER, username, name, f"09000002{index + 1:02d}", city)
              for index, (key, username, name, city) in enumerate(_NAMED)]
    phone = 211
    for city, names in _MORE.items():
        for name in names:
            slug = _slug(name)
            people.append(Account(f"customer_{slug.replace('.', '_')}", UserRole.CUSTOMER,
                                  f"khach.{slug}@vshowroom.vn", name, f"0900000{phone:03d}", city))
            phone += 1
    return tuple(people)


CUSTOMERS = _customers()
ROSTER = (ADMIN, *CONSULTANTS, *CUSTOMERS)

# Interest per model over the 60 days: (weight 31-60 days ago, weight last 30 days)
# and the variants a test drive can book. Shapes the "Xu hướng dòng xe" page:
# VF 3, VF 6, Limo Green and VF 8 Thế Hệ Mới rise; VF 8 and VF 9 fall.
MODELS = {
    "vf3": ((3, 8), ("vf3_eco", "vf3_plus")),
    "vf5": ((4, 4), ("vf5_plus",)),
    "vf6": ((3, 7), ("vf6_eco", "vf6_plus")),
    "vf7": ((5, 5), ("vf7_eco", "vf7_plus")),
    "vf8": ((7, 3), ("vf8_eco", "vf8_plus")),
    "vf8_all_new": ((0, 4), ("vf8_all_new_base",)),
    "vf9": ((5, 2), ("vf9_eco", "vf9_plus_7")),
    "limo_green": ((2, 5), ("limo_green_sl1vv",)),
    "vf_mpv7": ((3, 3), ("vf_mpv7_base",)),
    "herio_green": ((2, 3), ("herio_green_ga1xv",)),
    "nerio_green": ((2, 1), ("nerio_green_gk1dv",)),
    "minio_green": ((2, 2), ("minio_green_th12v",)),
    "vf2": ((1, 2), ("vf2_base",)),
    "vf_wild": ((1, 2), ("vf_wild_base",)),
    "ecvan": ((1, 1), ("ecvan_base",)),
}
PRICE_BAND = {"vf3": 350e6, "vf2": 250e6, "minio_green": 250e6, "ecvan": 350e6, "vf5": 550e6,
              "herio_green": 500e6, "vf6": 750e6, "limo_green": 750e6, "nerio_green": 700e6,
              "vf_mpv7": 800e6, "vf7": 900e6, "vf_wild": 950e6, "vf8": 1_100e6, "vf8_all_new": 1_000e6,
              "vf9": 1_600e6}
DRIVE_SLOTS = ("08:00-10:00", "10:00-12:00", "13:30-15:30", "15:30-17:30", "18:00-20:00")
CONTACT_SLOTS = ("morning", "afternoon", "evening", "anytime")
DRIVE_NOTES = (None, None, "Muốn lái thử cùng gia đình.", "Quan tâm chi phí sạc và gói thuê pin.",
               "Cần tư vấn trả góp.", "Muốn so sánh với xe xăng đang dùng.")
# What consultants write after the call, by classification.
CONSULT_NOTES = {
    "hot": ("Khách chốt được ngân sách, muốn lái thử trong tuần.", "Đã gửi báo giá, khách hẹn ra showroom.",
            "Khách quan tâm trả góp 70%, đã gửi bảng tính."),
    "considering": ("Khách đang so sánh với xe xăng, hẹn gọi lại tuần sau.", "Cần bàn thêm với gia đình.",
                    "Chờ chương trình ưu đãi tháng tới."),
    "no_need": ("Khách chỉ tham khảo giá.", "Chưa có kế hoạch mua trong năm nay.", "Đã mua xe khác."),
}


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


def _shared_password() -> str | None:
    """One password for every demo account, from the environment (None when unset)."""
    value = os.getenv(SHARED_PASSWORD_ENV, "").strip()
    if not value:
        return None
    minimum = get_settings().staff_password_min_length
    if len(value) < minimum:
        raise SystemExit(f"{SHARED_PASSWORD_ENV} must be at least {minimum} characters (staff password policy).")
    return value


def _load_or_create_credentials() -> dict:
    """Credentials for the whole roster: the shared password, else the file's, else a new random one."""
    data: dict = {}
    if os.path.exists(CREDENTIAL_FILE):
        with open(CREDENTIAL_FILE, encoding="utf-8") as handle:
            data = json.load(handle)
    known = _known_passwords(data)
    shared = _shared_password()
    accounts = {}
    for account in ROSTER:
        showroom = SHOWROOM_BY_ID.get(account.showroom_id or "")
        accounts[account.key] = {
            "username": account.username,
            "email": account.username,
            "phone": account.phone,
            "password": (shared
                         or known.get(account.username)
                         or known.get(account.username.replace("@vshowroom.vn", "@p088.local"))
                         or secrets.token_urlsafe(12)),
            "role": account.role.value.upper(),
            "full_name": account.full_name,
            "city": showroom["city"] if showroom else account.city,
            "showroom_id": account.showroom_id,
            "showroom": showroom["name"] if showroom else None,
        }
    result = {"environment": "development", "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
              "accounts": accounts, "seed": data.get("seed")}
    _write_json(result)
    return result


def _write_json(data: dict) -> None:
    # A bind-mounted .local owned by another user must not stop the seed: the database is the record.
    try:
        os.makedirs(os.path.dirname(CREDENTIAL_FILE), exist_ok=True)
        with open(CREDENTIAL_FILE, "w", encoding="utf-8") as handle:
            json.dump(data, handle, indent=2, ensure_ascii=False)
            handle.write("\n")
    except OSError as exc:
        print(f"Warning: could not write {CREDENTIAL_FILE}: {exc}")
        return
    try:
        os.chmod(CREDENTIAL_FILE, 0o600)
    except OSError:
        pass


def _write_summary(data: dict) -> None:
    accounts = data["accounts"]
    seed = data.get("seed") or {}
    per_customer = seed.get("per_customer", {})
    outcome = seed.get("outcomes", {})
    lines = [
        "# Tài khoản demo V-Showroom (local, không commit)",
        "",
        f"Seed lúc {seed.get('seeded_at', '?')} bằng `python -m scripts.create_demo_accounts --reset`"
        f" vào `{seed.get('database', '?')}`.",
        "",
        "- Khách hàng đăng nhập ở `/login` bằng email hoặc số điện thoại.",
        "- Nhân viên đăng nhập ở `/staff/login`.",
        f"- Lịch sử {HISTORY_DAYS} ngày: {seed.get('leads', 0)} lead, {seed.get('test_drives', 0)} lịch lái thử"
        f" ({outcome.get('completed', 0)} lead hoàn tất tư vấn, {outcome.get('lost', 0)} lead không liên hệ được).",
        "- Không có lead hay lịch lái thử nào đang chờ xử lý: tự gửi yêu cầu mới để thử luồng nhận lead.",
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
              "| Họ tên | Đăng nhập | SĐT | Mật khẩu | Khu vực | Lead đã seed |",
              "|---|---|---|---|---|---|"]
    for account in CUSTOMERS:
        entry = accounts[account.key]
        lines.append(f"| {entry['full_name']} | `{entry['username']}` | {entry['phone']} | `{entry['password']}` |"
                     f" {CITY_LABELS.get(entry['city'], '')} | {per_customer.get(account.key, 0)} |")
    lines.append("")
    try:
        with open(SUMMARY_FILE, "w", encoding="utf-8") as handle:
            handle.write("\n".join(lines))
    except OSError as exc:
        print(f"Warning: could not write {SUMMARY_FILE}: {exc}")


# ------------------------------------------------------------------- database

# Everything that belongs to accounts, children first. The catalog and the
# showroom list are kept. Leads cascade to history, reviews, vehicles, drives, notices.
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

    def login(self, username: str, password: str, portal: str) -> str:
        return self.call("POST", "/auth/token", params={"portal": portal},
                         data={"username": username, "password": password})["access_token"]


def ensure_consultants(api: Api, admin_token: str, accounts: dict) -> dict[str, str]:
    """Admin creates each consultant and assigns the showroom; returns account key -> user id."""
    existing = {item["username"]: item for item in api.call("GET", "/admin/consultants", token=admin_token)}
    ids = {}
    for account in CONSULTANTS:
        entry = accounts[account.key]
        item = existing.get(account.username)
        if item is None:
            item = api.call("POST", "/auth/register/consultant", token=admin_token, json={
                "username": account.username, "password": entry["password"], "password_confirm": entry["password"],
                "full_name": account.full_name, "phone": account.phone, "email": account.username})
        api.call("PATCH", f"/admin/consultants/{item['id']}", token=admin_token,
                 json={"showroom_id": account.showroom_id, "active": True})
        ids[account.key] = item["id"]
    return ids


def _session_id() -> str:
    # Same shape the web app uses for a session started outside the chat.
    time.sleep(0.002)
    return f"session-{time.time_ns() // 1_000_000}"


# -------------------------------------------------------------------- history

@dataclass
class Plan:
    """One customer request and how it ends."""

    customer: Account
    at: datetime  # when the customer sent it (UTC)
    vehicle: str
    request: str  # "test_drive" | "contact"
    showroom: str | None
    source: str
    outcome: str  # "completed" | "lost"
    path: tuple[str, ...]  # consultant actions, in order
    by_admin: bool
    owner: str  # consultant account key
    classification: str | None = None  # hot | considering | no_need (completed leads)
    test_drive: bool | None = None  # closing answer: was a test drive arranged
    lead_id: str = ""
    drive_id: str | None = None
    session_id: str = ""


def _pick_day(rng: random.Random) -> int:
    """Days ago, 1..60, recent days a little busier."""
    while True:
        day = rng.randint(1, HISTORY_DAYS)
        if rng.random() < 1.0 - 0.45 * (day / HISTORY_DAYS):
            return day


def _pick_vehicle(rng: random.Random, days_ago: int) -> str:
    recent = days_ago <= HISTORY_DAYS // 2
    weights = [MODELS[key][0][1 if recent else 0] for key in MODELS]
    return rng.choices(list(MODELS), weights=weights)[0]


def build_plans(rng: random.Random) -> list[Plan]:
    teams = {sr["id"]: [c.key for c in CONSULTANTS if c.showroom_id == sr["id"]] for sr in SHOWROOMS}
    city_showrooms = {city: [sr["id"] for sr in SHOWROOMS if sr["city"] == city] for city in CITY_LABELS}
    plans: list[Plan] = []
    # The last four customers only browse; everyone else sends 2-7 requests.
    for customer in CUSTOMERS[:-4]:
        for _ in range(rng.choices((2, 3, 4, 5, 6, 7), weights=(2, 4, 5, 4, 2, 1))[0]):
            days_ago = _pick_day(rng)
            local = datetime.combine(date.today() - timedelta(days=days_ago), datetime.min.time(), LOCAL_TZ)
            at = (local + timedelta(minutes=rng.randint(8 * 60, 21 * 60))).astimezone(UTC)
            vehicle = _pick_vehicle(rng, days_ago)
            request = "test_drive" if rng.random() < 0.55 else "contact"
            showroom = rng.choice(city_showrooms[customer.city])
            # Requests by form (contact), by form opened from the chat (chat_form), or made by the assistant (chat).
            source = "test_drive" if request == "test_drive" else rng.choices(
                ("contact", "chat_form", "chat"), weights=(3, 1, 1))[0]
            if request == "contact" and rng.random() < 0.25:
                showroom = None  # "no preference": routed to the city's consultants
            pool = teams[showroom] if showroom else [k for sr in city_showrooms[customer.city] for k in teams[sr]]
            owner = rng.choice(pool)
            # A lead is a consultation call: most are reached and classified; some never answer.
            reached = rng.random() < min(0.95, 0.82 * SKILL[owner])
            outcome = "completed" if reached else "lost"
            classification = None
            test_drive = None
            if reached:
                hot = (0.5 if request == "test_drive" else 0.28) * SKILL[owner]
                classification = rng.choices(("hot", "considering", "no_need"),
                                             weights=(hot, 0.4, max(0.08, 0.6 - hot)))[0]
            if request == "test_drive":
                if not reached:
                    path = ("cancel", "lose")
                elif classification == "no_need" or rng.random() < 0.15:
                    path = ("consult", "schedule", "cancel", "close") if rng.random() < 0.5 else ("consult", "cancel", "close")
                    test_drive = False
                else:
                    path = ("consult", "schedule", "complete", "close")
                    test_drive = True
            elif not reached:
                path = ("lose",)
            else:
                test_drive = classification == "hot" and rng.random() < 0.55
                path = ("consult", "close")
            plans.append(Plan(customer, at, vehicle, request, showroom, source, outcome, path,
                              by_admin=rng.random() < 0.1, owner=owner, classification=classification,
                              test_drive=test_drive))
    plans.sort(key=lambda plan: plan.at)
    return plans


def _profile_for(rng: random.Random, vehicle: str) -> dict:
    budget = int(PRICE_BAND[vehicle] * rng.uniform(0.95, 1.2) // 10_000_000 * 10_000_000)
    seven = vehicle in ("vf9", "limo_green", "vf_mpv7")
    return {
        "budget_max_vnd": budget,
        "family_size": rng.choice((5, 6, 7)) if seven else rng.choice((1, 2, 3, 4, 4, 5)),
        **({"seat_count": 7} if seven else {}),
        "usage": rng.choice(("city", "mixed", "family", "long_distance", "weekend_trip")),
        "daily_distance_km": rng.choice((15, 20, 30, 40, 60, 80)),
        "charging_availability": rng.choice(("home", "home", "workplace", "public_only", "home_and_workplace")),
        "priorities": rng.sample(["budget", "range", "comfort", "safety", "technology", "cargo", "performance"], 2),
    }


def run_plan(api: Api, plan: Plan, token: str, staff: dict, admin_token: str, rng: random.Random) -> None:
    """Send the request as the customer, then let staff take it to the end."""
    customer = plan.customer
    session_id = _session_id()
    plan.session_id = session_id
    variants = MODELS[plan.vehicle][1]
    others = [MODELS[key][1][0] for key in rng.sample(list(MODELS), 2)]
    api.call("PUT", f"/sessions/{session_id}", token=token,
             json={"compare_variant_ids": list(dict.fromkeys([variants[0], *others]))[:3]})
    key = f"seed-{uuid4().hex[:12]}"
    if plan.request == "test_drive":
        showroom = SHOWROOM_BY_ID[plan.showroom]
        drive = api.call("POST", "/test-drive-requests", token=token, json={
            "name": customer.full_name, "phone": customer.phone, "email": customer.username,
            "session_id": session_id, "variant_id": rng.choice(variants),
            "requested_date": (date.today() + timedelta(days=1)).isoformat(),
            "preferred_location": f"{showroom['name']} — {showroom['address']}",
            "showroom_id": plan.showroom, "preferred_time": rng.choice(DRIVE_SLOTS),
            "note": rng.choice(DRIVE_NOTES), "idempotency_key": key})
        plan.lead_id, plan.drive_id = drive["lead_id"], drive["id"]
    else:
        lead = api.call("POST", "/leads", token=token, json={
            "name": customer.full_name, "phone": customer.phone, "email": customer.username,
            "session_id": session_id, "interested_vehicle_ids": [plan.vehicle],
            "preferred_contact_time": rng.choice(CONTACT_SLOTS), "showroom_id": plan.showroom,
            "city": customer.city, "source": plan.source, "idempotency_key": key})
        plan.lead_id = lead["lead_id"]

    owner = staff[plan.owner]
    if plan.by_admin:
        api.call("PATCH", f"/admin/leads/{plan.lead_id}/assign", token=admin_token, json={"consultant_id": owner["id"]})
    else:
        api.call("POST", f"/staff/leads/{plan.lead_id}/claim", token=owner["token"])
    for action in plan.path:
        if action == "consult":
            api.call("PATCH", f"/consultant/leads/{plan.lead_id}", token=owner["token"], json={
                "status": "consulted", "classification": plan.classification,
                "consultation_note": rng.choice(CONSULT_NOTES[plan.classification])})
        elif action == "close":
            api.call("PATCH", f"/consultant/leads/{plan.lead_id}", token=owner["token"],
                     json={"status": "completed", "test_drive_confirmed": bool(plan.test_drive)})
        elif action == "lose":
            api.call("PATCH", f"/consultant/leads/{plan.lead_id}", token=owner["token"], json={"status": "lost"})
        elif action == "schedule":
            api.call("POST", f"/consultant/leads/test-drives/{plan.drive_id}/schedule", token=owner["token"])
        elif action in ("complete", "cancel"):
            api.call("PATCH", f"/consultant/leads/test-drives/{plan.drive_id}", token=owner["token"],
                     json={"status": "completed" if action == "complete" else "cancelled"})


CHAT_OPENERS = ("Mình đang tìm xe điện tầm {budget} triệu, đi trong phố là chính.",
                "Gia đình {seats} người, cần xe đi làm và cuối tuần về quê.",
                "Cho mình hỏi {model} chạy được bao xa một lần sạc?",
                "So sánh giúp mình {model} với một mẫu cùng tầm giá.")
CHAT_FOLLOWUPS = ("Chi phí sạc mỗi tháng khoảng bao nhiêu?", "Có gói thuê pin không?",
                  "Mình muốn đặt lịch lái thử cuối tuần.", "Trả góp thì trả trước bao nhiêu?")


def add_chat(db, plan: Plan, rng: random.Random) -> None:
    """A short customer ↔ assistant transcript and the suggested models for the lead's session."""
    name = plan.vehicle.replace("_", " ").upper().replace("VF ", "VF ")
    opener = rng.choice(CHAT_OPENERS).format(budget=int(PRICE_BAND[plan.vehicle] // 1e6), seats=rng.choice((4, 5, 7)),
                                             model=name)
    turns = [("user", opener),
             ("assistant", f"Dạ, với nhu cầu này anh/chị có thể cân nhắc {name}. Em gửi thông tin chi tiết bên dưới ạ."),
             ("user", rng.choice(CHAT_FOLLOWUPS)),
             ("assistant", "Dạ, em đã ghi nhận. Tư vấn viên showroom sẽ liên hệ để hỗ trợ anh/chị chi tiết hơn ạ.")]
    start = plan.at - timedelta(minutes=18)
    for index, (role, content) in enumerate(turns):
        db.execute(text("INSERT INTO conversation_messages (id, session_id, role, content, created_at) "
                        "VALUES (:id, :sid, :role, :content, :at)"),
                   {"id": f"msg-{uuid4()}", "sid": plan.session_id, "role": role, "content": content,
                    "at": start + timedelta(minutes=2 * index)})
    suggested = list(dict.fromkeys([MODELS[plan.vehicle][1][0], *(MODELS[key][1][0] for key in rng.sample(list(MODELS), 2))]))
    for variant_id in suggested[:3]:
        db.execute(text("INSERT INTO session_variants (session_id, variant_id, role) "
                        "VALUES (:sid, :vid, 'recommended') ON CONFLICT DO NOTHING"),
                   {"sid": plan.session_id, "vid": variant_id})
    # The lead's AI review shows the same suggestion to the consultant.
    ids = json.dumps(suggested[:3])
    db.execute(text("UPDATE sessions SET recommended_variant_ids = CAST(:ids AS json) WHERE session_id = :sid"),
               {"ids": ids, "sid": plan.session_id})
    # The lead is closed, so its AI suggestion was reviewed during the call.
    reviewed = plan.outcome == "completed"
    db.execute(text("UPDATE lead_recommendation_reviews SET ai_variant_ids = CAST(:ids AS json), "
                    "approved_variant_ids = CAST(:approved AS json), status = :status, consultant_note = :note, "
                    "reviewed_at = :at WHERE lead_id = :lead"),
               {"ids": ids, "approved": ids if reviewed else "[]", "status": "approved" if reviewed else "rejected",
                "note": None if reviewed else "Không liên hệ được khách", "at": plan.at + timedelta(hours=6),
                "lead": plan.lead_id})


def backdate(db, plan: Plan, rng: random.Random, now: datetime) -> datetime:
    """Move one lead's trail from "now" to ``plan.at``; returns when it was closed."""
    hours = rng.uniform(24, 24 * 9) if plan.outcome == "completed" else rng.uniform(6, 24 * 4)
    end = min(plan.at + timedelta(hours=hours), now - timedelta(hours=2))
    claimed = plan.at + timedelta(minutes=rng.randint(4, 90))
    rows = db.execute(text("SELECT id FROM lead_history WHERE lead_id = :lead ORDER BY created_at, id"),
                      {"lead": plan.lead_id}).scalars().all()
    for index, history_id in enumerate(rows):
        if index == 0:
            stamp = plan.at
        elif index == 1:
            stamp = claimed
        else:
            stamp = claimed + (end - claimed) * ((index - 1) / max(1, len(rows) - 2))
        db.execute(text("UPDATE lead_history SET created_at = :at WHERE id = :id"), {"at": stamp, "id": history_id})
    params = {"lead": plan.lead_id, "at": plan.at, "end": end, "claimed": claimed,
              "opened": plan.at - timedelta(minutes=20)}
    if plan.source == "chat":
        # The assistant creates these inside the conversation; the customer API cannot mark a lead as AI-made.
        db.execute(text("UPDATE leads SET source = 'chat' WHERE lead_id = :lead"), {"lead": plan.lead_id})
    db.execute(text("UPDATE leads SET created_at = :at, updated_at = :end, assigned_at = :claimed, "
                    "consulted_at = CASE WHEN consulted_at IS NULL THEN NULL "
                    "ELSE :claimed + (:end - :claimed) * 0.5 END, "
                    "closed_at = CASE WHEN closed_at IS NULL THEN NULL ELSE :end END "
                    "WHERE lead_id = :lead"), params)
    db.execute(text("UPDATE lead_recommendation_reviews SET created_at = :at WHERE lead_id = :lead"), params)
    db.execute(text("UPDATE staff_notifications SET created_at = :at, read_at = :claimed WHERE lead_id = :lead"), params)
    db.execute(text("UPDATE sessions SET created_at = :opened, updated_at = :at "
                    "WHERE session_id = (SELECT session_id FROM leads WHERE lead_id = :lead)"), params)
    if plan.drive_id:
        drive_day = (plan.at + (end - plan.at) * 0.45).astimezone(LOCAL_TZ).date()
        db.execute(text("UPDATE test_drive_requests SET created_at = :at, requested_date = :day WHERE id = :id"),
                   {"at": plan.at, "day": drive_day, "id": plan.drive_id})
    return end


def _api() -> Api:
    from fastapi.testclient import TestClient

    from src.main import app

    # No context manager: the catalog warm-up in the app lifespan is not needed here.
    return Api(TestClient(app))


def sync_logins(db, accounts: dict) -> int:
    """Roster accounts already in the database get the current password back; staff are re-activated."""
    by_username = {entry["username"]: entry for entry in accounts.values()}
    changed = 0
    for user in db.scalars(select(User).where(User.username.in_(list(by_username)))):
        entry = by_username[user.username]
        if user.role != entry["role"].lower():
            print(f"Warning: {user.username} has role {user.role}, expected {entry['role'].lower()}; left as is.")
            continue
        if not verify_password(entry["password"], user.password_hash):
            user.password_hash = get_password_hash(entry["password"])
            changed += 1
        if user.role != UserRole.CUSTOMER:
            user.active = True
    db.commit()
    return changed


def ensure_world() -> None:
    """Docker start-up: seed an empty database once; afterwards never wipe, only make the demo logins work."""
    if get_settings().app_env == "production":
        print("Demo seeding is disabled in production; skipped.")
        return
    with get_session_factory()() as db:
        users = db.scalar(select(func.count()).select_from(User))
    if not users:
        print("Empty database: seeding the demo world (takes a minute or two)...")
        seed_world(_load_or_create_credentials())
        return

    data = _load_or_create_credentials()
    accounts = data["accounts"]
    with get_session_factory()() as db:
        ensure_showrooms(db)
        bootstrap_admin(db, accounts["admin"]["password"])
        changed = sync_logins(db, accounts)
    api = _api()
    admin_token = api.login(ADMIN.username, accounts["admin"]["password"], "staff")
    ensure_consultants(api, admin_token, accounts)
    _write_summary(data)
    print(f"Demo logins ready ({changed} password(s) re-synced): {SUMMARY_FILE}. Existing data was kept;"
          " customers and history are only rebuilt by `python -m scripts.create_demo_accounts --reset`.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--reset", action="store_true", help="delete every account and its data, then rebuild")
    mode.add_argument("--ensure", action="store_true",
                      help="seed an empty database; otherwise keep the data and only sync the demo logins")
    args = parser.parse_args()
    if args.ensure:
        ensure_world()
        return
    if get_settings().app_env == "production":
        raise RuntimeError("Demo seeding is disabled in production")
    seed_world(_load_or_create_credentials())


def seed_world(data: dict) -> None:
    """Wipe every account and its data, then replay the 60-day history through the API."""
    settings = get_settings()
    rng = random.Random(RANDOM_SEED)
    accounts = data["accounts"]
    with get_session_factory()() as db:
        removed = reset_accounts(db)
        ensure_showrooms(db)
        bootstrap_admin(db, accounts["admin"]["password"])

    api = _api()
    admin_token = api.login(ADMIN.username, accounts["admin"]["password"], "staff")
    consultant_ids = ensure_consultants(api, admin_token, accounts)
    staff = {key: {"id": consultant_ids[key],
                   "token": api.login(accounts[key]["username"], accounts[key]["password"], "staff")}
             for key in consultant_ids}

    plans = build_plans(rng)
    tokens: dict[str, str] = {}
    print(f"Registering {len(CUSTOMERS)} customers and replaying {len(plans)} requests...")
    for customer in CUSTOMERS:
        entry = accounts[customer.key]
        api.call("POST", "/auth/register/customer", json={
            "username": customer.username, "password": entry["password"], "password_confirm": entry["password"],
            "full_name": customer.full_name, "phone": customer.phone, "email": customer.username,
            "city": customer.city})
        tokens[customer.key] = api.login(customer.username, entry["password"], "customer")
        own = [p for p in plans if p.customer.key == customer.key]
        api.call("PATCH", "/profile", token=tokens[customer.key],
                 json=_profile_for(rng, own[0].vehicle if own else rng.choice(list(MODELS))))
    for index, plan in enumerate(plans, 1):
        run_plan(api, plan, tokens[plan.customer.key], staff, admin_token, rng)
        if index % 25 == 0:
            print(f"  {index}/{len(plans)}")

    now = datetime.now(UTC)
    first_at: dict[str, datetime] = {}
    last_at: dict[str, datetime] = {}
    with get_session_factory()() as db:
        for plan in plans:
            end = backdate(db, plan, rng, now)
            if rng.random() < 0.8:
                add_chat(db, plan, rng)
            first_at.setdefault(plan.customer.key, plan.at)
            last_at[plan.customer.key] = max(last_at.get(plan.customer.key, end), end)
        # Accounts existed before their first request; staff long before that.
        for customer in CUSTOMERS:
            joined = first_at.get(customer.key, now - timedelta(days=rng.randint(2, HISTORY_DAYS)))
            joined -= timedelta(hours=rng.randint(1, 72))
            seen = min(last_at.get(customer.key, joined + timedelta(hours=1)), now)
            db.execute(text("UPDATE users SET created_at = :joined, last_login_at = :seen WHERE username = :u"),
                       {"joined": joined, "seen": seen, "u": customer.username})
        db.execute(text("UPDATE users SET created_at = :at WHERE username = ANY(:names)"),
                   {"at": now - timedelta(days=HISTORY_DAYS + 30), "names": [a.username for a in (ADMIN, *CONSULTANTS)]})
        # History is history: nothing waits in anyone's bell.
        db.execute(text("UPDATE staff_notifications SET read_at = COALESCE(read_at, created_at)"))
        db.commit()
        open_leads = db.execute(text("SELECT count(*) FROM leads WHERE status NOT IN ('completed', 'lost')")).scalar()
        open_drives = db.execute(text("SELECT count(*) FROM test_drive_requests "
                                      "WHERE status NOT IN ('completed', 'cancelled')")).scalar()
    if open_leads or open_drives:
        raise SeedError(f"seed left open work: {open_leads} leads, {open_drives} test drives")

    outcomes = Counter(plan.outcome for plan in plans)
    url = settings.database_url
    data["seed"] = {
        "seeded_at": now.isoformat(timespec="seconds"),
        "database": url.split("@")[-1] if "@" in url else url,
        "method": "in-process HTTP API (register, log in, profile, compare, book/request; claim or admin "
                  "assignment; the consultant works each lead to the end), then timestamps moved back over "
                  f"{HISTORY_DAYS} days",
        "leads": len(plans),
        "test_drives": sum(1 for plan in plans if plan.drive_id),
        "outcomes": dict(outcomes),
        "classifications": dict(Counter(plan.classification for plan in plans if plan.classification)),
        "per_consultant": dict(Counter(plan.owner for plan in plans)),
        "by_vehicle": dict(Counter(plan.vehicle for plan in plans).most_common()),
        "per_customer": dict(Counter(plan.customer.key for plan in plans)),
    }
    _write_json(data)
    _write_summary(data)
    print("Demo world ready:", CREDENTIAL_FILE, "and", SUMMARY_FILE)
    print(json.dumps({"removed": removed, "showrooms": len(SHOWROOMS), "consultants": len(staff),
                      "customers": len(CUSTOMERS), "leads": len(plans), "outcomes": dict(outcomes),
                      "test_drives": data["seed"]["test_drives"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
