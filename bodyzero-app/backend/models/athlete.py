"""ORM model for the ``athletes`` table."""

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class Athlete(Base):
    """An athlete. Linked to a login when the athlete has an account; pilot athletes added from existing results
    have no login (user_id is empty) until a coach links them."""

    __tablename__ = "athletes"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), unique=True, nullable=True)

    # Step 1 – basic profile
    full_name: Mapped[str] = mapped_column(String, nullable=False)
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    gender: Mapped[str | None] = mapped_column(String, nullable=True)
    profile_photo_url: Mapped[str | None] = mapped_column(String, nullable=True)
    phone: Mapped[str | None] = mapped_column(String, nullable=True)

    # Step 2 – physical details
    height_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    weight_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    shooting_hand: Mapped[str | None] = mapped_column(String, nullable=True)

    # Discipline / gear
    discipline: Mapped[str] = mapped_column(String, default="10m Air Rifle", nullable=False)
    gear_colours: Mapped[str | None] = mapped_column(
        String, nullable=True
    )  # JSON-encoded string

    # Onboarding tracking: 0=not started, 1=profile done, 2=physical done, 3=complete
    onboarding_step: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    user: Mapped["User"] = relationship("User", back_populates="athlete")  # noqa: F821
    sessions: Mapped[list["Session"]] = relationship("Session", back_populates="athlete")  # noqa: F821
