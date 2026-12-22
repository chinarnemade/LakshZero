"""Sessions API router.

Endpoints:
- GET /sessions                 — sessions the current user may see (own sessions; coaches see all)
- GET /sessions/{folder}        — summary + every hold of one session
"""

import csv
import json
import re
from pathlib import Path
import shutil

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DB

from api.auth import get_current_user
from core.config import settings
from core.database import get_db
from models.athlete import Athlete
from models.session import Session
from models.user import User
from services.audit import audit
from schemas.session import SessionListItem, SessionSummary

router = APIRouter(tags=["sessions"])
# summary.json keys the analysis pages need. Never the whole file: it holds the local video path and config.
PHASE3_KEYS = ["cm_per_pct_body_height", "mean_hold_s", "holds_per_min", "baseline_holds", "baseline_values",
               "baseline_values_cm", "baseline_sigma", "drift", "holds_by_10min", "motion"]
FOLDER = re.compile(r"[\w .-]{1,100}")        # same rule the pipeline uses for result folder names


def visible_sessions(user: User, db: DB):
    """Coaches see every session; athletes only sessions of the athlete profile linked to their login."""
    q = db.query(Session).join(Athlete)
    return q if user.role == "coach" else q.filter(Athlete.user_id == user.id)


def session_for(folder: str, user: User, db: DB) -> Session:
    """The session row if this user may see it. Unknown and forbidden both give 404, so names don't leak."""
    if not FOLDER.fullmatch(folder) or ".." in folder:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    row = visible_sessions(user, db).filter(Session.folder == folder).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    return row


def _summary(folder: str) -> dict:
    try:
        return json.loads((Path(settings.PIPELINE_RESULTS_PATH) / folder / "summary.json").read_text())
    except (OSError, json.JSONDecodeError):
        return {}


def _verdict(dvn: float | None) -> str:
    # same rule as the pipeline's plain-language summary: 2+ means drift beyond hold-to-hold noise
    if dvn is None:
        return "too short to judge"
    return "possible drift" if dvn >= 2 else "none beyond noise"


def _item(row: Session, s: dict) -> dict:
    """Map the pipeline's summary.json keys onto the API's names."""
    dvn = (s.get("drift") or {}).get("drift_vs_noise")
    # one hold is its own Body Zero, so its BZDI is 0 by construction (Mrunal's clip): show none rather than "perfect"
    one = (s.get("n_holds") or 0) < 2
    return dict(folder_name=row.folder, athlete_id=row.athlete_id, athlete_name=row.athlete.full_name,
                session_label=s.get("session", row.label), duration_min=s.get("duration_min"),
                n_holds=s.get("n_holds"), bzdi_mean=None if one else s.get("BZDI_mean"), bzdi_max=None if one else s.get("BZDI_max"),
                drift_vs_noise=dvn, drift_verdict=_verdict(dvn), processed=s.get("processed"), status=row.status)


@router.get("", response_model=list[SessionListItem])
def list_sessions(current_user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> list[dict]:
    items = [_item(row, _summary(row.folder)) for row in visible_sessions(current_user, db).all()]
    return sorted(items, key=lambda x: (x["status"] != "done", x["processed"] or ""), reverse=True)


@router.get("/{folder_name}")
def get_session(folder_name: str, current_user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> dict:
    row = session_for(folder_name, current_user, db)
    s = _summary(row.folder)
    if not s:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This session has no results yet")
    audit(db, current_user, "view_session", row.folder)
    summary = SessionSummary(**_item(row, s), pose_tracked_pct=s.get("pose_tracked_pct"),
                             stance_resets=s.get("stance_resets") or [],
                             camera_shift_max_px=s.get("camera_shift_max_px"),
                             summary_text=s.get("summary_text") or [],
                             **{k: s[k] for k in PHASE3_KEYS if s.get(k) is not None})
    holds_file = Path(settings.PIPELINE_RESULTS_PATH) / row.folder / "holds.csv"
    holds = []
    if holds_file.exists():
        with holds_file.open(newline="") as f:
            for r in csv.DictReader(f):
                holds.append({k: _num(v) for k, v in r.items()})
    return {"summary": summary, "holds": holds}


def _num(v: str):
    """CSV text to int/float where it is a number; empty cells become None."""
    if v == "":
        return None
    for cast in (int, float):
        try:
            return cast(v)
        except ValueError:
            pass
    return v

@router.delete("/{folder_name}")
def delete_session(
    folder_name: str,
    current_user: User = Depends(get_current_user),
    db: DB = Depends(get_db),
) -> dict:
    """
    Delete a failed or cancelled session and its analysis results.
    The original uploaded video is deliberately preserved.
    """
    row = session_for(folder_name, current_user, db)

    if row.status not in ("failed", "cancelled"):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Only failed or cancelled sessions can be deleted here.",
        )

    results_dir = Path(settings.PIPELINE_RESULTS_PATH) / row.folder

    audit(db, current_user, "delete_session", row.folder)

    db.delete(row)
    db.commit()

    if results_dir.exists():
        shutil.rmtree(results_dir)

    return {"message": "Session deleted successfully."}