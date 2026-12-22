"""Phase 7 privacy: delete a session's raw video, the 30-day video list and the audit log.

- DELETE /sessions/{folder}/video      the owner or a coach; results stay (re-runs use the pose cache)
- GET    /retention                    coach: uploaded videos older than 30 days
- DELETE /retention/{name}             coach: delete one uploaded video
- GET    /audit                        coach: who viewed, downloaded, ran or deleted what
"""
import json
import time
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DB

import api.runs as runs
from api.auth import get_current_user
from api.media import uploaded_video
from api.sessions import session_for
from core.config import settings
from core.database import get_db
from models.audit import AuditEvent
from models.session import Session
from models.user import User
from services.audit import audit

router = APIRouter(tags=["privacy"])
KEEP_DAYS = 30            # agreed retention: flagged for the coach to delete by hand, never deleted automatically


def _coach(user: User) -> None:
    if user.role != "coach":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Coaches only")


def _busy(folders: set[str]) -> None:
    if runs._running() and runs.JOB["folder"] in folders:
        raise HTTPException(status.HTTP_409_CONFLICT, "This video is being analysed. Cancel the run first.")


def _users_of(db: DB) -> dict[Path, list[Session]]:
    """Uploaded video path -> the sessions analysed from it (one upload can be run more than once)."""
    out: dict[Path, list[Session]] = {}
    for row in db.query(Session).all():
        v = uploaded_video(row.folder)
        if v:
            out.setdefault(v, []).append(row)
    return out


@router.delete("/sessions/{folder}/video")
def delete_session_video(folder: str, user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> dict:
    row = session_for(folder, user, db)
    video = uploaded_video(row.folder)
    if video is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No video uploaded through the app is stored for this session")
    _busy({r.folder for r in _users_of(db).get(video, [])})
    video.unlink()
    audit(db, user, "delete_video", row.folder)
    return {"message": "Video deleted. The analysis results are kept."}


@router.get("/retention")
def retention(user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> list[dict]:
    _coach(user)
    folder = Path(settings.PIPELINE_VIDEOS_PATH)
    used = _users_of(db)
    rows = []
    for v in sorted(folder.glob("*")) if folder.is_dir() else []:
        if not v.is_file() or v.suffix.lower() not in runs.VIDEO_EXT:
            continue
        st = v.stat()
        age = (time.time() - st.st_mtime) / 86400          # mtime = when the upload finished
        if age >= KEEP_DAYS:
            sessions = used.get(v.resolve(), [])
            rows.append({"name": v.name, "age_days": int(age), "size_mb": round(st.st_size / 1e6),
                         "sessions": [{"folder": s.folder, "athlete": s.athlete.full_name, "label": s.label} for s in sessions]})
    return rows


@router.delete("/retention/{name}")
def delete_old_video(name: str, user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> dict:
    _coach(user)
    folder = Path(settings.PIPELINE_VIDEOS_PATH).resolve()
    v = (folder / name).resolve()
    if v.parent != folder or not v.is_file() or v.suffix.lower() not in runs.VIDEO_EXT:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Video not found")
    sessions = _users_of(db).get(v, [])
    _busy({s.folder for s in sessions})
    v.unlink()
    audit(db, user, "delete_video", ", ".join(s.folder for s in sessions) or name)
    return {"message": "Video deleted"}


@router.get("/audit")
def audit_log(user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> list[dict]:
    _coach(user)
    rows = db.query(AuditEvent).order_by(AuditEvent.id.desc()).limit(500).all()   # shortcut: latest 500 only, add paging if needed
    return [{"at": r.at.isoformat(), "email": r.email, "action": r.action, "folder": r.folder} for r in rows]
