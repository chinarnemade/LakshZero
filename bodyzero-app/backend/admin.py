"""Admin commands (run from backend/ with .venv active):

    python admin.py import-results           # add every pipeline results folder as a session (safe to re-run)
    python admin.py make-coach EMAIL         # let this account see all athletes
    python admin.py link "ATHLETE NAME" EMAIL  # give a pilot athlete a login (that account then sees their sessions)
"""
import json
import sys
from pathlib import Path

from core.config import settings
from core.database import SessionLocal
import models.session  # noqa: F401  (registers the table)
from models.athlete import Athlete
from models.session import Session
from models.user import User


def import_results(db) -> None:
    """Each results folder -> a session of the athlete named in its summary.json (created if new, no login)."""
    added = 0
    for folder in sorted(Path(settings.PIPELINE_RESULTS_PATH).iterdir()):
        f = folder / "summary.json"
        if not f.is_file() or db.query(Session).filter(Session.folder == folder.name).first():
            continue
        s = json.loads(f.read_text())
        name, info = s["shooter"], s.get("athlete") or {}
        athlete = db.query(Athlete).filter(Athlete.full_name.ilike(name)).first()
        if athlete is None:
            athlete = Athlete(full_name=name, height_cm=info.get("height_cm"), shooting_hand=info.get("handedness"),
                              onboarding_step=3)
            db.add(athlete)
            db.flush()
        db.add(Session(athlete_id=athlete.id, folder=folder.name, label=s.get("session")))
        added += 1
        print(f"  {folder.name} -> {name}")
    db.commit()
    print(f"{added} session(s) added")


def user_by_email(db, email: str) -> User:
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        sys.exit(f"No account with email {email}")
    return user


def main() -> None:
    db = SessionLocal()
    cmd, args = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ("", [])
    if cmd == "import-results" and not args:
        import_results(db)
    elif cmd == "make-coach" and len(args) == 1:
        user_by_email(db, args[0]).role = "coach"
        db.commit()
        print(f"{args[0]} is now a coach")
    elif cmd == "link" and len(args) == 2:
        athlete = db.query(Athlete).filter(Athlete.full_name.ilike(args[0])).first()
        user = user_by_email(db, args[1])
        if athlete is None:
            sys.exit(f"No athlete named {args[0]}")
        if athlete.user_id not in (None, user.id) or user.athlete not in (None, athlete):
            sys.exit("That athlete or account is already linked to someone else")
        athlete.user_id = user.id
        db.commit()
        print(f"{athlete.full_name} linked to {user.email}")
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
