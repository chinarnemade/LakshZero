"""ORM model for the ``sessions`` table: which analysed results folder belongs to which athlete."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    athlete_id: Mapped[int] = mapped_column(ForeignKey("athletes.id"), index=True, nullable=False)
    folder: Mapped[str] = mapped_column(String, unique=True, nullable=False)   # name inside the pipeline results/
    label: Mapped[str | None] = mapped_column(String, nullable=True)
    status: Mapped[str] = mapped_column(String, default="done", server_default="done", nullable=False)  # processing|done|failed|cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    athlete: Mapped["Athlete"] = relationship("Athlete", back_populates="sessions")  # noqa: F821
