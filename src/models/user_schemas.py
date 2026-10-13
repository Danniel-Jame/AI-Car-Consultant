import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from src.models.user import UserRole

PHONE_PATTERN = re.compile(r"(0\d{9}|\+84\d{9})")
EMAIL_PATTERN = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
CITY_CODES = {"hcm", "hn"}


def normalize_phone(value: str | None) -> str | None:
    """Vietnamese mobile: 0xxxxxxxxx or +84xxxxxxxxx (spaces, dots, dashes ignored)."""
    if value is None:
        return None
    phone = re.sub(r"[\s.\-]", "", value)
    if not phone:
        return None
    if not PHONE_PATTERN.fullmatch(phone):
        raise ValueError("Số điện thoại di động Việt Nam chưa đúng (VD: 09xxxxxxxx).")
    return phone


def normalize_email(value: str | None) -> str | None:
    if value is None or not value.strip():
        return None
    email = value.strip().lower()
    if len(email) > 160 or not EMAIL_PATTERN.fullmatch(email):
        raise ValueError("Email chưa đúng định dạng.")
    return email


class ContactFields(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    email: str | None = Field(default=None, max_length=160)
    city: str | None = Field(default=None, max_length=20)

    @field_validator("full_name")
    @classmethod
    def _name(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        name = " ".join(value.split())
        if not 2 <= len(name) <= 80 or re.search(r"[<>{}]", name):
            raise ValueError("Họ tên từ 2 đến 80 ký tự.")
        return name

    @field_validator("phone")
    @classmethod
    def _phone(cls, value: str | None) -> str | None:
        return normalize_phone(value)

    @field_validator("email")
    @classmethod
    def _email(cls, value: str | None) -> str | None:
        return normalize_email(value)

    @field_validator("city")
    @classmethod
    def _city(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        if value not in CITY_CODES:
            raise ValueError("Khu vực chưa được hỗ trợ.")
        return value


class RegisterRequest(ContactFields):
    """Customer sign-up. The web form requires every contact field; the API
    validates whatever is supplied so older clients keep working."""

    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1)
    password_confirm: str | None = None

    @model_validator(mode="after")
    def _confirm(self):
        if self.password_confirm is not None and self.password_confirm != self.password:
            raise ValueError("Mật khẩu xác nhận không khớp.")
        return self


class ProfileUpdate(ContactFields):
    """Customer-editable contact data (pre-fills test-drive and consultation forms)."""


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    role: UserRole


class UserResponse(BaseModel):
    id: str
    username: str
    role: UserRole
    full_name: str | None = None
    phone: str | None = None
    email: str | None = None
    city: str | None = None
    showroom_id: str | None = None
    created_at: datetime | None = None
    last_login_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class TokenData(BaseModel):
    username: str
    role: UserRole
