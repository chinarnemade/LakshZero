
"""BodyZero AI insights API.

Caches Ollama insights and prevents duplicate generation
for the same session within this backend process.
"""

import asyncio
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DB

from api.auth import get_current_user
from api.sessions import _summary, session_for
from core.config import settings
from core.database import get_db
from models.user import User
from services.ai_insights import generate_ai_insights


router = APIRouter(tags=["AI Insights"])

# One lock per session. Requests for different sessions can run independently.
_session_locks: dict[str, asyncio.Lock] = {}

AI_SUMMARY_KEYS = [
    "session",
    "duration_min",
    "n_holds",
    "mean_hold_s",
    "holds_per_min",
    "pose_tracked_pct",
    "BZDI_mean",
    "BZDI_max",
    "baseline_values",
    "baseline_values_cm",
    "drift",
    "holds_by_10min",
    "motion",
    "head_jitter_in_holds_pct_bh",
    "stance_resets",
    "camera_shift_max_px",
    "camera_check_confident_share",
    "summary_text",
]


def _cache_path(folder: str) -> Path:
    return (
        Path(settings.PIPELINE_RESULTS_PATH)
        / folder
        / "ai_insights.json"
    )


def _read_cache(path: Path, payload: dict):
    try:
        cached = json.loads(path.read_text(encoding="utf-8"))

        if (
            cached.get("input") == payload
            and isinstance(cached.get("insights"), dict)
        ):
            return cached["insights"]

    except (OSError, json.JSONDecodeError, AttributeError):
        pass

    return None


def _write_cache(path: Path, payload: dict, insights: dict):
    path.parent.mkdir(parents=True, exist_ok=True)

    temporary_file = path.with_suffix(".tmp")

    temporary_file.write_text(
        json.dumps(
            {
                "input": payload,
                "insights": insights,
            },
            ensure_ascii=False,
            allow_nan=False,
        ),
        encoding="utf-8",
    )

    temporary_file.replace(path)


@router.post("/{folder_name}/insights")
async def get_ai_session_insights(
    folder_name: str,
    current_user: User = Depends(get_current_user),
    db: DB = Depends(get_db),
) -> dict:
    """Return cached insights or generate them once."""

    row = session_for(folder_name, current_user, db)

    if row.status != "done":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "AI insights are available only for completed sessions.",
        )

    summary = _summary(row.folder)

    if not summary:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            "Session analysis results are not available.",
        )

    ai_payload = {
        key: summary[key]
        for key in AI_SUMMARY_KEYS
        if key in summary
    }

    cache_file = _cache_path(row.folder)

    # Reuse an existing result immediately.
    cached = _read_cache(cache_file, ai_payload)

    if cached is not None:
        return {
            "session": row.folder,
            "source": "ollama-cache",
            "insights": cached,
        }

    # Get or create this session's lock.
    lock = _session_locks.setdefault(row.folder, asyncio.Lock())

    async with lock:
        # Another request may have generated the insights while
        # this request was waiting. Check the cache again.
        cached = _read_cache(cache_file, ai_payload)

        if cached is not None:
            return {
                "session": row.folder,
                "source": "ollama-cache",
                "insights": cached,
            }

        try:
            insights = await generate_ai_insights(ai_payload)

        except RuntimeError as exc:
            print(f"BODYZERO AI ERROR: {exc}", flush=True)

            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                str(exc),
            ) from exc

        try:
            _write_cache(cache_file, ai_payload, insights)
        except OSError:
            # Still return the generated insights if disk caching fails.
            pass

        return {
            "session": row.folder,
            "source": "ollama",
            "insights": insights,
        }
