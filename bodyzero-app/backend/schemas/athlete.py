"""Pydantic v2 schemas for athlete endpoints."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, StringConstraints, field_validator
from typing_extensions import Annotated

PHOTO_MAX_CHARS = 400_000          # the app shrinks photos to ~256 px before upload; this is a safety cap


class AthleteProfileCreate(BaseModel):
    """Request body for creating/updating the basic athlete profile (step 1)."""

    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    age: Optional[int] = Field(None, ge=8, le=90)
    gender: Optional[Literal["female", "male", "other", "prefer_not_to_say"]] = None
    phone: Optional[Annotated[str, StringConstraints(pattern=r"^\+?[0-9 ()-]{7,20}$")]] = None
    profile_photo_url: Optional[str] = None      # a small data:image/... URL, stored in the database

    @field_validator("profile_photo_url")
    @classmethod
    def small_image_only(cls, v):
        if v is not None and (not v.startswith(("data:image/jpeg;base64,", "data:image/png;base64,",
                                                "data:image/webp;base64,")) or len(v) > PHOTO_MAX_CHARS):
            raise ValueError("Photo must be a JPEG, PNG or WebP image under about 300 KB")
        return v


class AthletePhysicalCreate(BaseModel):
    """Request body for saving physical details (step 2)."""

    height_cm: Optional[float] = Field(None, ge=100, le=230)
    weight_kg: Optional[float] = Field(None, ge=25, le=200)
    shooting_hand: Optional[Literal["right", "left"]] = None


class AthleteGear(BaseModel):
    """Request body for the gear step (3). gear_colours: part name -> #RRGGBB colour, or null to skip."""

    gear_colours: Optional[dict[Annotated[str, StringConstraints(max_length=40)],
                                Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]]] = None

    @field_validator("gear_colours")
    @classmethod
    def not_too_many(cls, v):
        if v is not None and len(v) > 20:
            raise ValueError("At most 20 gear parts")
        return v


class AthleteOut(BaseModel):
    """Full athlete profile returned from GET /athletes/me."""

    id: int
    user_id: Optional[int] = None
    full_name: str
    age: Optional[int] = None
    gender: Optional[str] = None
    profile_photo_url: Optional[str] = None
    phone: Optional[str] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    shooting_hand: Optional[str] = None
    discipline: str
    gear_colours: Optional[str] = None
    onboarding_step: int
    created_at: datetime

    model_config = {"from_attributes": True}
