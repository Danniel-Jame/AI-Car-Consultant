import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import update
from sqlalchemy.orm import Session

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

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=UserResponse)
def who_am_i(user: User = Depends(get_current_user)):
    return user

@router.post("/token", response_model=TokenResponse)
def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.active:
        raise HTTPException(status_code=400, detail="Inactive user")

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
    if not password or len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must contain 1 to 72 UTF-8 bytes")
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
    if not password or len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must contain 1 to 72 UTF-8 bytes")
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
    if not password or len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must contain 1 to 72 UTF-8 bytes")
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
