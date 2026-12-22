"""OTP generation and verification. Codes are stored hashed, expire, allow a few attempts and can be resent."""

import hmac
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from core.config import settings
from core.security import generate_otp, hash_otp
from services.email import send_code
from models.user import User


def _aware(dt: datetime | None) -> datetime | None:
    # SQLite (tests) returns naive datetimes; Postgres returns aware ones
    return dt.replace(tzinfo=UTC) if dt is not None and dt.tzinfo is None else dt


def resend_wait_seconds(user: User) -> int:
    """Seconds until another code may be sent (0 = now)."""
    sent = _aware(user.otp_sent_at)
    if sent is None:
        return 0
    return max(0, int(settings.OTP_RESEND_SECONDS - (datetime.now(UTC) - sent).total_seconds()))


def generate_and_save_otp(db: Session, user: User, purpose: str) -> str:
    """Create a new code (replacing any old one) and email it (or print it to the console when no SMTP is set)."""
    otp = generate_otp()
    now = datetime.now(UTC)
    user.otp_hash = hash_otp(otp)
    user.otp_expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)
    user.otp_purpose = purpose
    user.otp_attempts = 0
    user.otp_sent_at = now
    db.add(user)
    db.commit()
    send_code(user.email, otp, purpose)
    return otp


def verify_otp(db: Session, user: User, otp: str, purpose: str) -> bool:
    """Check a code. A wrong guess counts an attempt; after OTP_MAX_ATTEMPTS the code is dead until a resend."""
    if (user.otp_hash is None or user.otp_purpose != purpose or user.otp_attempts >= settings.OTP_MAX_ATTEMPTS
            or _aware(user.otp_expires_at) <= datetime.now(UTC)):
        return False
    if not hmac.compare_digest(user.otp_hash, hash_otp(otp)):
        user.otp_attempts += 1
        db.add(user)
        db.commit()
        return False
    user.otp_hash = user.otp_expires_at = user.otp_purpose = None
    user.otp_attempts = 0
    db.add(user)
    db.commit()
    return True
