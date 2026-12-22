"""Video and result files for the browser.

<video> and <img> tags can't send a login header, so the page first asks for a short-lived signed link:
- POST /media/{folder}/token            (logged in)  -> {"token": ..., "expires_in": 600}
- GET  /media/{folder}/video?token=...  video, with Range support so the player can seek
- GET  /media/{folder}/file/{name}?token=...  whitelisted result files (charts, skeleton, holds)
"""
import json
import re
from datetime import timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session as DB

from api.auth import claims, get_current_user, token_user
from api.sessions import session_for
from core.config import settings
from core.database import get_db
from core.security import _token, decode_token
from models.user import User
from services.audit import audit

router = APIRouter(tags=["media"])
MEDIA_MINUTES = 10
# charts, per-minute overlays, the frame-by-frame skeleton, hold table. Never source.json/ingest.json/logs (local paths)
FILE_OK = re.compile(
    r"(minutes/minute_\d{2}\.png"
    r"|bzdi\.png"
    r"|posture_trends\.png"
    r"|stillness\.png"
    r"|timeline\.png"
    r"|skeleton_overlay\.png"
    r"|minutes_sheet\.png"
    r"|skeleton\.bin"
    r"|skeleton\.json"
    r"|holds\.csv"
    r"|camera_drift\.csv"
    r"|frames\.csv\.gz"
    r"|summary\.json"
    r"|ai_insights\.json)"
)
VIDEO_TYPES = {".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime"}
CHUNK = 1024 * 1024


def _media_user(folder: str, token: str, db: DB) -> None:
    """The token must be a media token for this folder, from a user who may (still) see the session."""
    payload = decode_token(token, "media")
    if payload.get("folder") != folder:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Link is for another session")
    session_for(folder, token_user(payload, db), db)


@router.post("/{folder}/token")
def media_token(folder: str, current_user: User = Depends(get_current_user), db: DB = Depends(get_db)) -> dict:
    session_for(folder, current_user, db)
    audit(db, current_user, "open_media", folder)   # video, charts, skeleton and holds.csv all need this link
    token = _token({**claims(current_user), "folder": folder}, "media", timedelta(minutes=MEDIA_MINUTES))
    return {"token": token, "expires_in": MEDIA_MINUTES * 60}


@router.get("/{folder}/file/{name:path}")
def media_file(folder: str, name: str, token: str = Query(...), db: DB = Depends(get_db)) -> FileResponse:
    _media_user(folder, token, db)
    path = Path(settings.PIPELINE_RESULTS_PATH) / folder / name
    if not FILE_OK.fullmatch(name) or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=600"})


def uploaded_video(folder: str) -> Path | None:
    """The session's video if it is still here and was uploaded through the app (inside PIPELINE_VIDEOS_PATH).
    Footage kept elsewhere on this Mac is the user's own copy: the app never deletes it."""
    try:
        p = Path(json.loads((Path(settings.PIPELINE_RESULTS_PATH) / folder / "source.json").read_text())["video"]).resolve()
    except (OSError, KeyError, ValueError):
        return None
    return p if p.parent == Path(settings.PIPELINE_VIDEOS_PATH).resolve() and p.is_file() else None


def _video_path(folder: str) -> Path:
    """The session's original video: the path the pipeline recorded in source.json."""
    try:
        p = Path(json.loads((Path(settings.PIPELINE_RESULTS_PATH) / folder / "source.json").read_text())["video"])
    except (OSError, ValueError, KeyError):
        p = None
    if p is None or not p.is_file() or p.suffix.lower() not in VIDEO_TYPES:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The original video for this session is not on this computer")
    return p


@router.get("/{folder}/video")
def media_video(folder: str, request: Request, token: str = Query(...), db: DB = Depends(get_db)) -> StreamingResponse:
    _media_user(folder, token, db)
    path = _video_path(folder)
    size = path.stat().st_size
    start, end = 0, size - 1
    rng = request.headers.get("range")
    if rng:
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip())
        if not m or (m[1] == "" and m[2] == ""):
            raise HTTPException(status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE, headers={"Content-Range": f"bytes */{size}"})
        if m[1] == "":                                     # "bytes=-500": the last 500 bytes
            start = max(0, size - int(m[2]))
        else:
            start, end = int(m[1]), min(int(m[2]) if m[2] else size - 1, size - 1)
        if start > end or start >= size:
            raise HTTPException(status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE, headers={"Content-Range": f"bytes */{size}"})

    def body():
        with path.open("rb") as f:
            f.seek(start)
            left = end - start + 1
            while left > 0:
                chunk = f.read(min(CHUNK, left))
                if not chunk:
                    break
                left -= len(chunk)
                yield chunk

    headers = {"Accept-Ranges": "bytes", "Content-Length": str(end - start + 1)}
    if rng:
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    return StreamingResponse(body(), status_code=206 if rng else 200, headers=headers,
                             media_type=VIDEO_TYPES[path.suffix.lower()])
