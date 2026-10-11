import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import update
from sqlalchemy.orm import Session

from src.config import get_settings
from src.database import get_db
from src.models.lead import Lead
from src.models.user import User, UserRole
from src.models.user_schemas import RegisterRequest, TokenResponse, UserResponse
from src.services.auth import (
    create_access_token,
    get_current_user,
    get_password_hash,
    require_admin,
    require_consultant,
    require_staff,
    verify_password,
)
from src.services.rate_limit import clear_staff_failures, record_staff_failure, staff_lock_remaining

router = APIRouter(prefix="/auth", tags=["auth"])
STAFF_ROLES = {UserRole.CONSULTANT, UserRole.ADMIN}


def _check_password(password: str, min_length: int) -> None:
    if not password or len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must contain 1 to 72 UTF-8 bytes")
    if len(password) < min_length:
        raise HTTPException(status_code=422, detail=f"Mật khẩu cần ít nhất {min_length} ký tự.")


@router.get("/me", response_model=UserResponse)
def who_am_i(user: User = Depends(get_current_user)):
    return user

@router.post("/token", response_model=TokenResponse)
def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    # Staff accounts see customer contact data: lock them briefly after repeated failures.
    locked_for = staff_lock_remaining(form_data.username)
    if locked_for is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau {int(locked_for // 60) + 1} phút.",
            headers={"Retry-After": str(int(locked_for))},
        )
    user = db.query(User).filter(User.username == form_data.username).first()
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

    clear_staff_failures(form_data.username)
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
    user = User(
        id=str(uuid.uuid4()),
        username=username,
        password_hash=get_password_hash(password),
        role=UserRole.CUSTOMER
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
        role=UserRole.CONSULTANT
    )
    db.add(user)
    db.execute(update(Lead).where(Lead.consultant_id.is_(None)).values(consultant_id=user.id))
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
