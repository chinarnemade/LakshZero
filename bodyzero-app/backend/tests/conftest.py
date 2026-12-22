"""Test setup: a throwaway SQLite database and a fake pipeline results folder. Never touches real data."""
import json, os, sys, tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp())
os.environ.update(SECRET_KEY="t" * 48, DATABASE_URL=f"sqlite:///{TMP / 'test.db'}",
                  PIPELINE_RESULTS_PATH=str(TMP / "results"), PIPELINE_VIDEOS_PATH=str(TMP / "videos"))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from core.database import Base, get_db  # noqa: E402
from main import app  # noqa: E402

engine = create_engine(os.environ["DATABASE_URL"], connect_args={"check_same_thread": False})
TestingSession = sessionmaker(bind=engine, autoflush=False)


def _db():
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = _db


def write_result(folder: str, shooter: str, bzdi: float):
    d = TMP / "results" / folder
    d.mkdir(parents=True, exist_ok=True)
    (d / "summary.json").write_text(json.dumps({
        "shooter": shooter, "session": "full", "duration_min": 40.0, "n_holds": 2, "BZDI_mean": bzdi,
        "BZDI_max": bzdi + 1, "processed": "2026-11-20 10:00",
        "summary_text": ["line one", "line two"], "stance_resets": [], "camera_shift_max_px": 2.0,
        "pose_tracked_pct": 99.9, "video": "/private/path.mp4", "baseline_holds": [1, 2],
        "baseline_sigma": {"head_x": 0.3}, "drift": {"drift_vs_noise": 0.5, "BZDI_first_third": None}, "athlete": {"height_cm": 165, "handedness": "right"}}))
    (d / "holds.csv").write_text("hold,t_start,BZDI,knee\n1,10.5,0.8,\n2,40.0,1.2,180\n")


@pytest.fixture()
def client(monkeypatch):
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    monkeypatch.setattr("services.otp.generate_otp", lambda: "123456")
    import core.limits; core.limits._hits.clear()      # login limits are per process; each test starts fresh
    return TestClient(app)


@pytest.fixture()
def db():
    s = TestingSession()
    yield s
    s.close()
