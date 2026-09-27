from pydantic import BaseModel, ConfigDict, Field

from src.models.user import UserRole


class RegisterRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    role: UserRole


class UserResponse(BaseModel):
    id: str
    username: str
    role: UserRole

    model_config = ConfigDict(from_attributes=True)


class TokenData(BaseModel):
    username: str
    role: UserRole
