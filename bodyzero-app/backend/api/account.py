"""Account settings: change password, delete the account and everything recorded about its athlete.

- POST   /auth/change-password
- POST   /auth/delete-account      (POST, not DELETE: it carries the password in the body)
"""
import json
import shutil
import sqlite3
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session as DB

import api.runs as runs
from api.auth import claims, get_current_user
from api.media import uploaded_video
from core.config import settings
from core.database import get_db
from core.security import create_access_token, create_refresh_token, hash_password, verify_password
from models.session import Session
from models.user import User
from services.audit import audit

router = APIRouter(tags=["account"])


class ChangePassword(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class DeleteAccount(BaseModel):
    password: str


def _check(user: User, password: str) -> None:
    if not verify_password(password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password is not correct")


@router.post("/change-password")
def change_password(body: ChangePassword, user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> dict:
    _check(user, body.current_password)
    user.password_hash = hash_password(body.new_password)
    user.token_version += 1                     # logs out every other browser; this one gets fresh tokens below
    db.commit()
    audit(db, user, "change_password")
    return {"message": "Password changed", "access_token": create_access_token(claims(user)),
            "refresh_token": create_refresh_token(claims(user))}


def _remove_results(folder: str) -> None:
    """Delete a session's results folder, its rows in the pipeline's log database and an uploaded video."""
    results = Path(settings.PIPELINE_RESULTS_PATH).resolve()
    out = (results / folder).resolve()
    if out.parent != results:                    # never follow a folder name outside results/
        return
    try:
        s = json.loads((out / "summary.json").read_text())
    except (OSError, json.JSONDecodeError):
        s = {}
    video = uploaded_video(folder)
    if video:
        video.unlink(missing_ok=True)
    shutil.rmtree(out, ignore_errors=True)
    log = results / "bodyzero.sqlite"
    if s.get("shooter") and log.exists():
        con = sqlite3.connect(log)
        for table in ("sessions", "holds"):
            con.execute(f"DELETE FROM {table} WHERE shooter=? AND session=?", (s["shooter"], s.get("session")))
        con.commit()
        con.close()


@router.post("/delete-account")
def delete_account(body: DeleteAccount, user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> dict:
    """Delete the login and, for an athlete, their profile, sessions, results and uploaded videos. Cannot be undone."""
    _check(user, body.password)
    athlete = user.athlete
    rows = db.query(Session).filter(Session.athlete_id == athlete.id).all() if athlete else []
    if runs._running() and runs.JOB["folder"] in {r.folder for r in rows}:
        raise HTTPException(status.HTTP_409_CONFLICT, "An analysis of your video is running. Cancel it first.")
    audit(db, user, "delete_account")
    for r in rows:
        _remove_results(r.folder)
        db.delete(r)
    if athlete:
        db.delete(athlete)
    db.delete(user)
    db.commit()
    return {"message": "Account deleted"}
