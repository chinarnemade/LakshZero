"""Phase 7 checks: audit log, deleting a session's video, the 30-day video list, emailed codes."""
import json
import os
import time

from conftest import TMP
from models.user import User
from test_api import auth, signup_and_verify
from test_runs import setup


def _coach(client, db):
    c = signup_and_verify(client, "coach@x.com")
    db.query(User).filter_by(email="coach@x.com").one().role = "coach"
    db.commit()
    return c


def test_audit_log(client, db):
    me, other = setup(client, db)
    coach = _coach(client, db)
    for _ in range(3):                                          # repeat views within 10 minutes count once
        client.get("/sessions/Sayali_full", headers=auth(me))
    client.post("/media/Sayali_full/token", headers=auth(me))
    assert client.get("/audit", headers=auth(me)).status_code == 403          # athletes can't read it
    log = client.get("/audit", headers=auth(coach)).json()
    mine = [(e["email"], e["action"], e["folder"]) for e in log if e["email"] == "sayali@x.com"]
    assert mine == [("sayali@x.com", "open_media", "Sayali_full"), ("sayali@x.com", "view_session", "Sayali_full")]
    assert not any(e["action"] == "login" for e in log)                 # signup_and_verify never calls /auth/login
    client.post("/auth/login", json={"email": "sayali@x.com", "password": "password123"})
    assert client.get("/audit", headers=auth(coach)).json()[0]["action"] == "login"


def test_delete_video_and_retention(client, db):
    me, other = setup(client, db)
    coach = _coach(client, db)
    videos = TMP / "videos"; videos.mkdir(exist_ok=True)
    up, mine_elsewhere, stray = videos / "s.mp4", TMP / "own.mp4", videos / "never-run.mp4"
    for v in (up, mine_elsewhere, stray):
        v.write_bytes(b"v")
    old = time.time() - 40 * 86400
    os.utime(stray, (old, old))
    src = TMP / "results" / "Sayali_full" / "source.json"

    src.write_text(json.dumps({"video": str(mine_elsewhere)}))            # footage kept outside the app's folder
    assert client.delete("/sessions/Sayali_full/video", headers=auth(me)).status_code == 404
    assert mine_elsewhere.exists()

    src.write_text(json.dumps({"video": str(up)}))
    assert client.delete("/sessions/Sayali_full/video", headers=auth(other)).status_code == 404   # not their session
    assert client.delete("/sessions/Sayali_full/video", headers=auth(me)).status_code == 200
    assert not up.exists() and (TMP / "results" / "Sayali_full" / "summary.json").exists()

    assert client.get("/retention", headers=auth(me)).status_code == 403
    assert [v["name"] for v in client.get("/retention", headers=auth(coach)).json()] == ["never-run.mp4"]
    assert client.delete("/retention/..%2Fown.mp4", headers=auth(coach)).status_code == 404
    assert client.delete("/retention/never-run.mp4", headers=auth(coach)).status_code == 200 and not stray.exists()
    assert mine_elsewhere.exists()


def test_codes_by_email(client, monkeypatch):
    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout): sent.append((host, port))
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def starttls(self): pass
        def login(self, u, p): sent.append(("login", u))
        def send_message(self, m): sent.append((m["To"], m.get_content()))

    from core.config import settings
    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.test"); monkeypatch.setattr(settings, "SMTP_USER", "app@x.com")
    monkeypatch.setattr("services.email.smtplib.SMTP", FakeSMTP)
    assert client.post("/auth/signup", json={"email": "new@x.com", "password": "Password123!"}).status_code == 201
    assert sent[0] == ("smtp.test", 587) and sent[1] == ("login", "app@x.com")
    assert sent[2][0] == "new@x.com" and "123456" in sent[2][1]


def test_attempt_limits(client):
    signup_and_verify(client, "lim@x.com")
    bad = {"email": "lim@x.com", "password": "wrong-pass"}
    assert [client.post("/auth/login", json=bad).status_code for _ in range(10)] == [401] * 10
    assert client.post("/auth/login", json=bad).status_code == 429
    assert client.post("/auth/login", json={**bad, "password": "password123"}).status_code == 429   # even the right one, for now
    assert client.post("/auth/login", json={"email": "other@x.com", "password": "x"}).status_code == 401

    # a second reset request within the cooldown doesn't issue a fresh code (fresh codes reset the attempt count)
    from models.user import User
    from conftest import TestingSession
    db = TestingSession(); db.query(User).filter_by(email="lim@x.com").one().otp_sent_at = None; db.commit(); db.close()
    client.post("/auth/forgot-password", json={"email": "lim@x.com"})
    db = TestingSession(); first = db.query(User).filter_by(email="lim@x.com").one().otp_sent_at; db.close()
    assert first is not None
    client.post("/auth/forgot-password", json={"email": "lim@x.com"})
    db = TestingSession(); assert db.query(User).filter_by(email="lim@x.com").one().otp_sent_at == first; db.close()
