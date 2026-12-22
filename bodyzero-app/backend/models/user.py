"""ORM model for the ``users`` table."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class User(Base):
    """An account that can log in: an athlete, or a coach who sees every athlete."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    role: Mapped[str] = mapped_column(String, default="athlete", server_default="athlete", nullable=False)  # athlete | coach
    # in every token; a password change bumps it, so logins made with the old password stop working
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)

    # OTP: stored as a keyed hash, with an attempt counter and resend cooldown
    otp_hash: Mapped[str | None] = mapped_column(String, nullable=True)
    otp_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    otp_purpose: Mapped[str | None] = mapped_column(String, nullable=True)  # "verify" | "reset"
    otp_attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    otp_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    athlete: Mapped["Athlete"] = relationship("Athlete", back_populates="user", uselist=False)  # noqa: F821
