"""Pydantic v2 schemas for session endpoints (names mapped from the pipeline's summary.json)."""

from typing import Any, Optional

from pydantic import BaseModel


class SessionListItem(BaseModel):
    folder_name: str
    athlete_id: int
    athlete_name: str
    session_label: Optional[str] = None
    duration_min: Optional[float] = None
    n_holds: Optional[int] = None
    bzdi_mean: Optional[float] = None
    bzdi_max: Optional[float] = None
    drift_vs_noise: Optional[float] = None
    drift_verdict: str
    processed: Optional[str] = None
    status: str = "done"                 # processing | done | failed | cancelled


class SessionSummary(SessionListItem):
    pose_tracked_pct: Optional[float] = None
    stance_resets: list[Any] = []
    camera_shift_max_px: Optional[float] = None
    summary_text: list[str] = []
    # Body Zero, drift, rhythm and motion, straight from summary.json (Phase 3 pages)
    cm_per_pct_body_height: Optional[float] = None
    mean_hold_s: Optional[float] = None
    holds_per_min: Optional[float] = None
    baseline_holds: Optional[list[int]] = None
    baseline_values: dict[str, float] = {}
    baseline_values_cm: dict[str, float] = {}
    baseline_sigma: dict[str, float] = {}
    drift: dict[str, Optional[float]] = {}
    holds_by_10min: list[dict[str, Any]] = []
    motion: dict[str, Any] = {}
