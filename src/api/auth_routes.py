import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import false, func, or_, select
from sqlalchemy.orm import Session

from src.config import get_settings
from src.database import get_db
from src.models.user import User, UserRole
from src.models.user_schemas import ProfileUpdate, RegisterRequest, TokenResponse, UserResponse
from src.services.auth import (
    create_access_token,
    get_current_user,
    get_password_hash,
    require_admin,
    require_customer,
    require_staff,
    verify_password,
)
from src.services.rate_limit import clear_staff_failures, record_staff_failure, staff_lock_remaining

router = APIRouter(prefix="/auth", tags=["auth"])
STAFF_ROLES = {UserRole.CONSULTANT, UserRole.ADMIN}

# Each role signs in only through its own portal. Messages never reveal
# whether a password was right for an account of another role.
PORTAL_DENIED = {
    "customer": "Tài khoản nhân viên không đăng nhập tại trang khách hàng. Vui lòng dùng Cổng nhân viên.",
    "staff": "Tài khoản khách hàng không đăng nhập tại Cổng nhân viên.",
    UserRole.CONSULTANT: "Tài khoản này không phải tư vấn viên. Vui lòng chọn đúng vai trò.",
    UserRole.ADMIN: "Tài khoản này không có quyền quản trị viên. Vui lòng chọn đúng vai trò.",
}


def _check_password(password: str, min_length: int) -> None:
    if not password or len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must contain 1 to 72 UTF-8 bytes")
    if len(password) < min_length:
        raise HTTPException(status_code=422, detail=f"Mật khẩu cần ít nhất {min_length} ký tự.")


def _find_login_user(db: Session, identifier: str) -> User | None:
    """Username first; customers may also sign in with their e-mail or phone."""
    user = db.scalar(select(User).where(User.username == identifier))
    if user is not None:
        return user
    lowered = identifier.strip().lower()
    phone = "".join(ch for ch in identifier if ch.isdigit() or ch == "+")
    matches = db.scalars(select(User).where(or_(
        func.lower(User.email) == lowered,
        User.phone == phone if phone else false(),
    )).limit(2)).all()
    return matches[0] if len(matches) == 1 else None


def _ensure_contact_unique(db: Session, payload: RegisterRequest | ProfileUpdate, exclude_id: str | None = None) -> None:
    for field, label in (("email", "Email"), ("phone", "Số điện thoại")):
        value = getattr(payload, field)
        if not value:
            continue
        column = func.lower(User.email) if field == "email" else User.phone
        query = select(User.id).where(column == value)
        if exclude_id:
            query = query.where(User.id != exclude_id)
        if db.scalar(query) is not None:
            raise HTTPException(status_code=400, detail=f"{label} đã được đăng ký cho tài khoản khác.")


@router.get("/me", response_model=UserResponse)
def who_am_i(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserResponse)
def update_my_profile(payload: ProfileUpdate, db: Session = Depends(get_db),
                      user: User = Depends(require_customer)):
    _ensure_contact_unique(db, payload, exclude_id=user.id)
    for field in payload.model_fields_set:
        setattr(user, field, getattr(payload, field))
    db.commit()
    db.refresh(user)
    return user


@router.post("/token", response_model=TokenResponse)
def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
    portal: Annotated[Literal["customer", "staff"] | None, Query()] = None,
    role: Annotated[Literal["consultant", "admin"] | None, Query()] = None,
):
    # Staff accounts see customer contact data: lock them briefly after repeated failures.
    locked_for = staff_lock_remaining(form_data.username)
    if locked_for is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau {int(locked_for // 60) + 1} phút.",
            headers={"Retry-After": str(int(locked_for))},
        )
    user = _find_login_user(db, form_data.username)
    if not user or not verify_password(form_data.password, user.password_hash):
        if user is not None and user.role in STAFF_ROLES:
            record_staff_failure(form_data.username)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.active:
        raise HTTPException(status_code=400, detail="Inactive user")
    if portal == "customer" and user.role != UserRole.CUSTOMER:
        raise HTTPException(status_code=403, detail=PORTAL_DENIED["customer"])
    if portal == "staff" and user.role not in STAFF_ROLES:
        raise HTTPException(status_code=403, detail=PORTAL_DENIED["staff"])
    if role is not None and user.role != role:
        raise HTTPException(status_code=403, detail=PORTAL_DENIED[UserRole(role)])

    clear_staff_failures(form_data.username)
    user.last_login_at = datetime.now(UTC)
    db.commit()
    access_token = create_access_token(data={"sub": user.username, "role": user.role})
    return TokenResponse(
        access_token=access_token,
        user_id=user.id,
        role=user.role
    )


@router.post("/register/customer", response_model=UserResponse)
def register_customer(payload: RegisterRequest, db: Session = Depends(get_db)):
    username, password = payload.username.strip(), payload.password
    if not username:
        raise HTTPException(status_code=422, detail="Username required")
    _check_password(password, get_settings().customer_password_min_length)
    if db.query(User).filter(User.username == username).first():
        raise HTTPException(status_code=400, detail="Username already registered")
    _ensure_contact_unique(db, payload)
    user = User(
        id=str(uuid.uuid4()),
        username=username,
        password_hash=get_password_hash(password),
        role=UserRole.CUSTOMER,
        full_name=payload.full_name,
        phone=payload.phone,
        email=payload.email,
        city=payload.city,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/register/consultant", response_model=UserResponse)
def register_consultant(payload: RegisterRequest, db: Session = Depends(get_db),
                        _actor: User = Depends(require_staff)):
    username, password = payload.username.strip(), payload.password
    if not username:
        raise HTTPException(status_code=422, detail="Username required")
    _check_password(password, get_settings().staff_password_min_length)
    if db.query(User).filter(User.username == username).first():
        raise HTTPException(status_code=400, detail="Username already registered")
    user = User(
        id=str(uuid.uuid4()),
        username=username,
        password_hash=get_password_hash(password),
        role=UserRole.CONSULTANT,
        full_name=payload.full_name,
        phone=payload.phone,
        email=payload.email,
        city=payload.city,
    )
    db.add(user)
    # New consultants start with an empty queue: existing leads keep their
    # routing; unassigned leads are routed by the lead routing service.
    db.commit()
    db.refresh(user)
    return user


@router.post("/register/admin", response_model=UserResponse)
def register_admin(payload: RegisterRequest, db: Session = Depends(get_db),
                   _actor: User = Depends(require_admin)):
    username, password = payload.username.strip(), payload.password
    if not username:
        raise HTTPException(status_code=422, detail="Username required")
    _check_password(password, get_settings().staff_password_min_length)
    if db.query(User).filter(User.username == username).first():
        raise HTTPException(status_code=400, detail="Username already registered")
    user = User(
        id=str(uuid.uuid4()),
        username=username,
        password_hash=get_password_hash(password),
        role=UserRole.ADMIN
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
