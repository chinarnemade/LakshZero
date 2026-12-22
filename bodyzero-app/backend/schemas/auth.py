"""Pydantic v2 schemas for authentication endpoints."""

from typing import Literal

from pydantic import BaseModel, EmailStr, field_validator


class SignupRequest(BaseModel):
    """Request body for POST /auth/signup."""

    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        """Enforce minimum password length of 8 characters."""
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters long")
        return v


class VerifyOTPRequest(BaseModel):
    """Request body for POST /auth/verify-otp."""

    email: EmailStr
    otp: str
    purpose: Literal["verify", "reset"] = "verify"


class ResendOTPRequest(BaseModel):
    """Request body for POST /auth/resend-otp."""

    email: EmailStr
    purpose: Literal["verify", "reset"] = "verify"


class LoginRequest(BaseModel):
    """Request body for POST /auth/login."""

    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    """Request body for POST /auth/refresh."""

    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    """Request body for POST /auth/forgot-password."""

    email: EmailStr


class ResetPasswordRequest(BaseModel):
    """Request body for POST /auth/reset-password."""

    email: EmailStr
    otp: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        """Enforce minimum password length of 8 characters."""
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters long")
        return v


class UserOut(BaseModel):
    """User data returned in token responses."""

    id: int
    email: str
    is_verified: bool
    role: str

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    """Full token response including user info."""

    access_token: str
    refresh_token: str
    user: UserOut
    needs_onboarding: bool = False
