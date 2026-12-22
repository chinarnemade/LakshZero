"""Authentication API router.

Endpoints:
- POST /auth/signup
- POST /auth/verify-otp
- POST /auth/resend-otp
- POST /auth/login
- POST /auth/refresh
- POST /auth/logout
- POST /auth/forgot-password
- POST /auth/reset-password
"""

import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from core.database import get_db
from core.limits import limit
from core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from models.user import User
from schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    RefreshRequest,
    ResendOTPRequest,
    ResetPasswordRequest,
    SignupRequest,
    TokenResponse,
    UserOut,
    VerifyOTPRequest,
)
from services.audit import audit
from services.otp import generate_and_save_otp, resend_wait_seconds, verify_otp

router = APIRouter(tags=["auth"])
_bearer = HTTPBearer()


def claims(user: User) -> dict:
    return {"sub": str(user.id), "ver": user.token_version}


def token_user(payload: dict, db: Session) -> User:
    """The token's user, if the token is still current: a password change bumps token_version and ends older logins."""
    user = db.get(User, int(payload.get("sub") or 0))
    if user is None or payload.get("ver", 0) != user.token_version:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please log in again", headers={"WWW-Authenticate": "Bearer"})
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """Validate the Bearer JWT and return the corresponding User ORM object.

    Raises:
        HTTPException: 401 if the token is missing, invalid, outdated, or the user does not exist.
    """
    return token_user(decode_token(credentials.credentials, "access"), db)


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(body: SignupRequest, db: Session = Depends(get_db)) -> dict:
    """Register a new user and emit a verification OTP to stdout.

    Args:
        body: SignupRequest containing email and password.
        db: Database session.

    Returns:
        A dict with a message key.

    Raises:
        HTTPException: 400 if the email is already registered.
    """
    existing = db.query(User).filter(User.email == body.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        is_verified=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    generate_and_save_otp(db, user, purpose="verify")

    return {"message": "Account created. Check the server console for the verification OTP."}


@router.post("/verify-otp")
def verify_otp_endpoint(body: VerifyOTPRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Verify the OTP and return tokens.

    Args:
        body: VerifyOTPRequest with email, otp, and purpose.
        db: Database session.

    Returns:
        TokenResponse with access_token, refresh_token, and user info.

    Raises:
        HTTPException: 404 if user not found, 400 if OTP is invalid.
    """
    user = db.query(User).filter(User.email == body.email).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if not verify_otp(db, user, body.otp, body.purpose):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired OTP")

    if body.purpose == "verify":
        user.is_verified = True
        db.add(user)
        db.commit()
        db.refresh(user)

    access_token = create_access_token(claims(user))
    refresh_token = create_refresh_token(claims(user))
    needs_onboarding = _needs_onboarding(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserOut.model_validate(user),
        needs_onboarding=needs_onboarding,
    )


def _needs_onboarding(user: User) -> bool:
    """Athletes finish the 3 onboarding steps; coaches have no athlete profile to fill in."""
    return user.role != "coach" and (user.athlete is None or user.athlete.onboarding_step < 3)


@router.post("/resend-otp")
def resend_otp(body: ResendOTPRequest, db: Session = Depends(get_db)) -> dict:
    """Send a fresh code (at most once per OTP_RESEND_SECONDS). Same reply whether or not the email exists."""
    user = db.query(User).filter(User.email == body.email).first()
    if user and (body.purpose == "reset" or not user.is_verified):
        wait = resend_wait_seconds(user)
        if wait:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, f"Wait {wait} s before asking for a new code")
        generate_and_save_otp(db, user, purpose=body.purpose)
    return {"message": "If this email needs a code, a new one has been sent."}


@router.post("/login")
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    """Authenticate with email and password.

    Args:
        body: LoginRequest with email and password.
        db: Database session.

    Returns:
        TokenResponse including whether onboarding is required.

    Raises:
        HTTPException: 401 for invalid credentials, 403 if email is not verified.
    """
    # per account (password guessing) and per address (trying many accounts); generous for real typos
    limit(f"login:{body.email.lower()}", 10, 900)
    limit(f"login-ip:{request.client.host if request.client else ''}", 50, 900)
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email not verified. Please check your console for the OTP.",
        )

    audit(db, user, "login")
    access_token = create_access_token(claims(user))
    refresh_token = create_refresh_token(claims(user))
    needs_onboarding = _needs_onboarding(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserOut.model_validate(user),
        needs_onboarding=needs_onboarding,
    )


@router.post("/refresh")
def refresh_token(body: RefreshRequest, db: Session = Depends(get_db)) -> dict:
    """Issue a new access token using a valid refresh token.

    Args:
        body: RefreshRequest containing the refresh_token.
        db: Database session.

    Returns:
        A dict with a new access_token.

    Raises:
        HTTPException: 401 if the refresh token is invalid or wrong type.
    """
    user = token_user(decode_token(body.refresh_token, "refresh"), db)
    return {"access_token": create_access_token(claims(user))}


@router.get("/me")
def me(current_user: User = Depends(get_current_user)) -> dict:
    """The logged-in account, its athlete name (if any) and whether onboarding is still needed."""
    a = current_user.athlete
    return {"user": UserOut.model_validate(current_user), "needs_onboarding": _needs_onboarding(current_user),
            "onboarding_step": a.onboarding_step if a else 0, "athlete_name": a.full_name if a else None,
            "gear_colours": json.loads(a.gear_colours) if a and a.gear_colours else None}


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user)) -> dict:
    """Log out the current user (client must discard tokens).

    Returns:
        A dict with a message key.
    """
    return {"message": "Logged out successfully"}


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordRequest, db: Session = Depends(get_db)) -> dict:
    """Send a password-reset OTP.

    Always returns success to prevent email enumeration.

    Args:
        body: ForgotPasswordRequest with the email address.
        db: Database session.

    Returns:
        A dict with a message key.
    """
    user = db.query(User).filter(User.email == body.email).first()
    # same cooldown as resend: each new code resets the 5 attempts, so unlimited requests would allow unlimited guesses
    if user and not resend_wait_seconds(user):
        generate_and_save_otp(db, user, purpose="reset")
    return {"message": "If this email is registered, a password-reset OTP has been sent."}


@router.post("/reset-password")
def reset_password(body: ResetPasswordRequest, db: Session = Depends(get_db)) -> dict:
    """Reset the user password using a valid OTP.

    Args:
        body: ResetPasswordRequest with email, otp, and new_password.
        db: Database session.

    Returns:
        A dict with a message key.

    Raises:
        HTTPException: 404 if user not found, 400 if OTP is invalid.
    """
    user = db.query(User).filter(User.email == body.email).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if not verify_otp(db, user, body.otp, purpose="reset"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired OTP")

    user.password_hash = hash_password(body.new_password)
    user.token_version += 1                     # whoever had the old password is logged out everywhere
    db.add(user)
    db.commit()

    return {"message": "Password reset successfully"}
