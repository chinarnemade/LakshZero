
"""Upload a video and run the analysis pipeline on it.

- PUT  /uploads/{name}             raw video body, streamed to disk
- POST /sessions                   start an analysis -> {"folder": ...}
- GET  /sessions/{folder}/status   processing | done | failed | cancelled
- POST /sessions/{folder}/cancel
"""

import hashlib
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session as DB

from api.auth import get_current_user
from api.sessions import session_for
from core.config import settings
from core.database import get_db
from models.athlete import Athlete
from models.session import Session
from models.user import User
from services.audit import audit


router = APIRouter(tags=["runs"])

SAFE = re.compile(r"[\w .-]{1,60}")
VIDEO_EXT = {".mp4", ".mov", ".m4v"}

KEEP_FREE_BYTES = 2 * 1024**3

JOB: dict = {"proc": None, "folder": None, "cancelled": False}

GENDER = {
    "female": "female",
    "male": "male",
    "other": "other",
    "prefer_not_to_say": "unspecified",
}


def _safe(name: str) -> bool:
    return bool(SAFE.fullmatch(name)) and ".." not in name


def _running() -> bool:
    return JOB["proc"] is not None and JOB["proc"].poll() is None


def _sha256(path: Path) -> str:
    """Calculate a file's SHA-256 hash without loading it all into memory."""
    digest = hashlib.sha256()

    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)

    return digest.hexdigest()


def _pipeline_root() -> Path:
    """Project directory containing the bodyzero Python package and .venv."""
    return Path(settings.PIPELINE_RESULTS_PATH).resolve().parent


def _pipeline_python() -> Path:
    """Use the currently running backend Python environment."""
    import sys
    return Path(sys.executable)


@router.put("/uploads/{name}")
async def upload(
    name: str,
    request: Request,
    current_user: User = Depends(get_current_user),
) -> dict:

    name = Path(name).name

    if not _safe(name) or Path(name).suffix.lower() not in VIDEO_EXT:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Use an .mp4, .mov or .m4v file with a simple name",
        )

    try:
        size = int(request.headers.get("content-length") or 0)
    except ValueError:
        size = 0

    if not size:
        raise HTTPException(
            status.HTTP_411_LENGTH_REQUIRED,
            "Upload size missing",
        )

    videos = Path(settings.PIPELINE_VIDEOS_PATH)
    videos.mkdir(parents=True, exist_ok=True)

    dest = videos / name

    if shutil.disk_usage(videos).free - size < KEEP_FREE_BYTES:
        raise HTTPException(
            status.HTTP_507_INSUFFICIENT_STORAGE,
            "Not enough free disk space for this video. Delete an analysed video first.",
        )

    tmp = dest.with_suffix(dest.suffix + ".part")

    try:
        with tmp.open("wb") as f:
            async for chunk in request.stream():
                f.write(chunk)

        if tmp.stat().st_size != size:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "Upload incomplete, please try again",
            )

        # If the same filename already exists, compare actual content.
        if dest.exists():
            if dest.stat().st_size == size and _sha256(dest) == _sha256(tmp):
                return {"name": name, "skipped": True}

            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "A different video with this filename already exists. "
                "Rename your new video and upload it again.",
            )

        os.replace(tmp, dest)

    finally:
        if tmp.exists():
            tmp.unlink()

    return {"name": name, "skipped": False}


class RunRequest(BaseModel):
    video: str
    label: str = Field(min_length=1, max_length=60)

    athlete_id: Optional[int] = None

    frame_step: Literal[1, 2] = 1

    start_min: Optional[float] = Field(None, ge=0, le=600)
    baseline: Optional[str] = Field(None, pattern=r"^\d{1,3}-\d{1,3}$")
    min_hold: Optional[float] = Field(None, ge=1, le=10)


def _start(args: list[str], err_path: Path) -> subprocess.Popen:
    """Launch the pipeline in a separate process group."""

    kwargs = {}

    if os.name == "nt":
        # Windows: create a separate process group.
        kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        # Linux/macOS: create a separate session.
        kwargs["start_new_session"] = True

    with err_path.open("w", encoding="utf-8") as err:
        proc = subprocess.Popen(
            args,
            cwd=str(_pipeline_root()),
            stdout=subprocess.DEVNULL,
            stderr=err,
            **kwargs,
        )

    return proc


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
def start_run(
    body: RunRequest,
    current_user: User = Depends(get_current_user),
    db: DB = Depends(get_db),
) -> dict:

    if _running():
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Another analysis is running. Try again when it finishes.",
        )

    if current_user.role == "coach":
        athlete = db.get(Athlete, body.athlete_id) if body.athlete_id else None
    else:
        athlete = current_user.athlete

    if athlete is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Choose an athlete" if current_user.role == "coach"
            else "Finish your profile first",
        )

    video = Path(settings.PIPELINE_VIDEOS_PATH) / Path(body.video).name

    if not _safe(video.name) or not video.is_file():
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Upload the video first",
        )

    label = body.label.strip()

    if not _safe(label):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Session label: letters, numbers, spaces, '-', '_' or '.'",
        )

    shooter = (
        athlete.full_name
        if _safe(athlete.full_name)
        else f"athlete{athlete.id}"
    )

    folder = f"{shooter}_{label}".replace(" ", "_")

    results = Path(settings.PIPELINE_RESULTS_PATH)
    out = results / folder

    if (
        db.query(Session).filter(Session.folder == folder).first()
        or out.exists()
    ):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This athlete already has a session with that label",
        )

    # Verify the pipeline's own Python environment before starting.
    python = _pipeline_python()

    # Run the module directly instead of using the Mac/Linux bodyzero.sh script.
    args = [
        str(python),
        "-m",
        "bodyzero.run",
        str(video.resolve()),
        "--shooter",
        shooter,
        "--session",
        label,
        "--frame-step",
        str(body.frame_step),
    ]

    optional_args = [
        ("--height-cm", athlete.height_cm),
        ("--handedness", athlete.shooting_hand),
        ("--sex", GENDER.get(athlete.gender or "")),
        ("--age", athlete.age),
        ("--start", body.start_min),
        ("--baseline", body.baseline),
        ("--min-hold", body.min_hold),
    ]

    for flag, value in optional_args:
        if value is not None:
            args += [flag, str(value)]

    out.mkdir(parents=True)

    try:
        proc = _start(args, out / "errors.txt")
    except Exception:
        shutil.rmtree(out, ignore_errors=True)
        raise

    JOB.update(
        proc=proc,
        folder=folder,
        cancelled=False,
    )

    db.add(
        Session(
            athlete_id=athlete.id,
            folder=folder,
            label=label,
            status="processing",
        )
    )

    db.commit()

    audit(db, current_user, "start_run", folder)

    return {"folder": folder}


def _refresh(row: Session, db: DB) -> None:
    """Settle a processing session once its run has ended."""

    if row.status != "processing":
        return

    if JOB["folder"] == row.folder and _running():
        return

    ours = JOB["folder"] == row.folder

    if ours and JOB["cancelled"]:
        row.status = "cancelled"

    elif (
        (Path(settings.PIPELINE_RESULTS_PATH) / row.folder / "summary.json").exists()
        and (not ours or JOB["proc"].returncode == 0)
    ):
        row.status = "done"

    else:
        row.status = "failed"

    db.commit()


@router.get("/sessions/{folder}/status")
def run_status(
    folder: str,
    current_user: User = Depends(get_current_user),
    db: DB = Depends(get_db),
) -> dict:

    row = session_for(folder, current_user, db)

    _refresh(row, db)

    directory = Path(settings.PIPELINE_RESULTS_PATH) / row.folder

    def read(path: Path) -> list[str]:
        return (
            path.read_text(errors="replace").splitlines()
            if path.exists()
            else []
        )

    errors = [
        line
        for line in read(directory / "errors.txt")
        if "Error" in line or "error:" in line
    ][-3:]

    return {
        "status": row.status,
        "log": read(directory / "log.txt")[-15:],
        "errors": errors,
    }


@router.post("/sessions/{folder}/cancel")
def cancel(
    folder: str,
    current_user: User = Depends(get_current_user),
    db: DB = Depends(get_db),
) -> dict:

    row = session_for(folder, current_user, db)

    if JOB["folder"] != row.folder or not _running():
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This session is not running",
        )

    proc = JOB["proc"]

    if os.name == "nt":
        # Windows: terminate the process and its child processes.
        result = subprocess.run(
            ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
            capture_output=True,
            text=True,
        )

        if result.returncode != 0 and proc.poll() is None:
            raise HTTPException(
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                "Could not stop the analysis process",
            )

    else:
        # Linux/macOS: terminate the complete process group.
        os.killpg(proc.pid, signal.SIGTERM)

    JOB["cancelled"] = True

    audit(db, current_user, "cancel_run", row.folder)

    return {"status": "cancelling"}
