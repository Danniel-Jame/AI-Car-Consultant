from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from src.agents.timing import stage
from src.config import get_settings
from src.database import get_db
from src.models.user import User, UserRole

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/token")
optional_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/token", auto_error=False)


def optional_customer(token: str | None = Depends(optional_oauth2_scheme), db: Session = Depends(get_db)):
    if token is None:
        return None
    user = _get_current_user(token, db)
    if user.role != UserRole.CUSTOMER:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return user

def verify_password(plain_password, hashed_password):
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("ascii"))
    except (ValueError, UnicodeError):
        return False

def get_password_hash(password):
    encoded = password.encode("utf-8")
    if not password or len(encoded) > 72:
        raise ValueError("Password must contain 1 to 72 UTF-8 bytes")
    return bcrypt.hashpw(encoded, bcrypt.gensalt()).decode("ascii")

def create_access_token(data: dict):
    settings = get_settings()
    to_encode = data.copy()
    expire = datetime.now(UTC) + timedelta(minutes=settings.jwt_expire_minutes)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return encoded_jwt

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    with stage("auth"):
        return _get_current_user(token, db)


def _get_current_user(token: str, db: Session):
    settings = get_settings()
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except jwt.PyJWTError:
        raise credentials_exception
    user = db.query(User).filter(User.username == username).first()
    if user is None or not user.active or user.role not in {UserRole.CUSTOMER, UserRole.CONSULTANT, UserRole.ADMIN}:
        raise credentials_exception
    return user

def require_role(allowed_roles: list[UserRole]):
    def role_checker(current_user: User = Depends(get_current_user)):
        if current_user.role not in allowed_roles:
            raise HTTPException(status_code=403, detail="Not enough permissions")
        return current_user
    return role_checker

def require_customer(current_user: User = Depends(require_role([UserRole.CUSTOMER]))):
    return current_user

def require_consultant(current_user: User = Depends(require_role([UserRole.CONSULTANT]))):
    return current_user

def require_admin(current_user: User = Depends(require_role([UserRole.ADMIN]))):
    return current_user

def require_staff(current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.CONSULTANT]))):
    return current_user
