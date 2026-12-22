"""Write one audit record. Repeated views by the same person within 10 minutes count once, since every
analysis page reloads the session (Progress loads all of them), which would bury the record in duplicates."""

from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from models.audit import AuditEvent
from models.user import User

REPEAT = timedelta(minutes=10)
DEDUPE = {"view_session", "open_media"}


def audit(db: Session, user: User | None, action: str, folder: str | None = None) -> None:
    uid = user.id if user else None
    if action in DEDUPE and db.query(AuditEvent).filter(
            AuditEvent.user_id == uid, AuditEvent.action == action, AuditEvent.folder == folder,
            AuditEvent.at >= datetime.now(UTC) - REPEAT).first():
        return
    db.add(AuditEvent(user_id=uid, email=user.email if user else None, action=action, folder=folder))
    db.commit()
