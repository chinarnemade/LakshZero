"""Athletes API router.

Endpoints:
- GET  /athletes/me
- POST /athletes/me
- PUT  /athletes/me
- POST /athletes/me/physical
- PUT  /athletes/me/physical
- PUT  /athletes/me/gear
- GET  /athletes/me/check-onboarding
"""

import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.auth import get_current_user
from core.database import get_db
from models.athlete import Athlete
from models.user import User
from schemas.athlete import AthleteGear, AthleteOut, AthletePhysicalCreate, AthleteProfileCreate

router = APIRouter(tags=["athletes"])


# ---------------------------------------------------------------------------
# Profile endpoints
# ---------------------------------------------------------------------------

@router.get("/me", response_model=AthleteOut)
def get_athlete_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Athlete:
    """Return the athlete profile for the authenticated user.

    Raises:
        HTTPException: 404 if no profile exists yet.
    """
    athlete = db.query(Athlete).filter(Athlete.user_id == current_user.id).first()
    if not athlete:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Athlete profile not found. Please complete onboarding.",
        )
    return athlete


@router.post("/me", response_model=AthleteOut, status_code=status.HTTP_201_CREATED)
def create_athlete_profile(
    body: AthleteProfileCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Athlete:
    """Create the athlete profile (onboarding step 1).

    Args:
        body: Basic profile fields (name, age, gender, phone, photo URL).
        current_user: Authenticated user.
        db: Database session.

    Returns:
        The newly created AthleteOut.

    Raises:
        HTTPException: 400 if a profile already exists.
    """
    existing = db.query(Athlete).filter(Athlete.user_id == current_user.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Athlete profile already exists. Use PUT /athletes/me to update.",
        )

    athlete = Athlete(
        user_id=current_user.id,
        full_name=body.full_name,
        age=body.age,
        gender=body.gender,
        phone=body.phone,
        profile_photo_url=body.profile_photo_url,
        onboarding_step=1,
    )
    db.add(athlete)
    db.commit()
    db.refresh(athlete)
    return athlete


@router.put("/me", response_model=AthleteOut)
def update_athlete_profile(
    body: AthleteProfileCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Athlete:
    """Update the basic athlete profile.

    Args:
        body: Updated profile fields.
        current_user: Authenticated user.
        db: Database session.

    Returns:
        The updated AthleteOut.

    Raises:
        HTTPException: 404 if no profile exists.
    """
    athlete = db.query(Athlete).filter(Athlete.user_id == current_user.id).first()
    if not athlete:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Athlete profile not found.",
        )

    # PUT replaces the whole profile, so clearing the phone or removing the photo in Settings sticks
    athlete.full_name, athlete.age, athlete.gender = body.full_name, body.age, body.gender
    athlete.phone, athlete.profile_photo_url = body.phone, body.profile_photo_url

    # Mark profile step complete if not already past it
    if athlete.onboarding_step < 1:
        athlete.onboarding_step = 1

    db.add(athlete)
    db.commit()
    db.refresh(athlete)
    return athlete


# ---------------------------------------------------------------------------
# Physical details endpoints
# ---------------------------------------------------------------------------

@router.post("/me/physical", response_model=AthleteOut)
def create_physical_details(
    body: AthletePhysicalCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Athlete:
    """Save physical details for the athlete (onboarding step 2).

    Args:
        body: Physical fields (height, weight, shooting hand).
        current_user: Authenticated user.
        db: Database session.

    Returns:
        Updated AthleteOut with onboarding_step set to 2.

    Raises:
        HTTPException: 404 if profile does not exist.
    """
    athlete = db.query(Athlete).filter(Athlete.user_id == current_user.id).first()
    if not athlete:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Athlete profile not found. Create a profile first.",
        )

    if body.height_cm is not None:
        athlete.height_cm = body.height_cm
    if body.weight_kg is not None:
        athlete.weight_kg = body.weight_kg
    if body.shooting_hand is not None:
        athlete.shooting_hand = body.shooting_hand

    if athlete.onboarding_step < 2:
        athlete.onboarding_step = 2

    db.add(athlete)
    db.commit()
    db.refresh(athlete)
    return athlete


@router.put("/me/physical", response_model=AthleteOut)
def update_physical_details(
    body: AthletePhysicalCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Athlete:
    """Same as POST: physical details can be saved again at any time."""
    return create_physical_details(body, current_user, db)


@router.put("/me/gear", response_model=AthleteOut)
def save_gear(
    body: AthleteGear,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Athlete:
    """Onboarding step 3: gear colours for the app theme. Sending no colours means "skip for now"."""
    athlete = db.query(Athlete).filter(Athlete.user_id == current_user.id).first()
    if not athlete or athlete.onboarding_step < 2:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Finish profile and physical details first.")
    if body.gear_colours is not None:
        athlete.gear_colours = json.dumps(body.gear_colours)
    athlete.onboarding_step = 3
    db.add(athlete)
    db.commit()
    db.refresh(athlete)
    return athlete


# ---------------------------------------------------------------------------
# Onboarding check
# ---------------------------------------------------------------------------

@router.get("/me/check-onboarding")
def check_onboarding(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return the current onboarding step for the authenticated user.

    Returns:
        A dict with key ``step`` (int, 0-3).
    """
    athlete = db.query(Athlete).filter(Athlete.user_id == current_user.id).first()
    step = athlete.onboarding_step if athlete else 0
    return {"step": step}


@router.get("")
def list_athletes(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[dict]:
    """Who a new session can be recorded for: every athlete for a coach, yourself for an athlete."""
    rows = db.query(Athlete).order_by(Athlete.full_name).all() if current_user.role == "coach" else \
        [a for a in [current_user.athlete] if a]
    return [{"id": a.id, "full_name": a.full_name} for a in rows]
