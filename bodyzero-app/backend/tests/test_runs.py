"""Phase 2 checks: signed media links, video seeking, upload, starting/cancelling a run (with a fake pipeline)."""
import json
import subprocess
import time

import api.runs as runs
from conftest import TMP, write_result
from models.athlete import Athlete
from models.session import Session
from models.user import User
from test_api import auth, signup_and_verify


def setup(client, db):
    write_result("Sayali_full", "Sayali", 1.4)
    me = signup_and_verify(client, "sayali@x.com")
    other = signup_and_verify(client, "other@x.com")
    a = Athlete(full_name="Sayali", user_id=db.query(User).filter_by(email="sayali@x.com").one().id,
                onboarding_step=3, height_cm=165, shooting_hand="right")
    db.add(a); db.flush(); db.add(Session(athlete_id=a.id, folder="Sayali_full")); db.commit()
    return me, other


def test_media_links(client, db):
    me, other = setup(client, db)
    video = TMP / "clip.mp4"; video.write_bytes(bytes(range(256)) * 4)
    d = TMP / "results" / "Sayali_full"
    (d / "source.json").write_text(json.dumps({"video": str(video)}))
    (d / "timeline.png").write_bytes(b"png")
    tok = client.post("/media/Sayali_full/token", headers=auth(me)).json()["token"]

    assert client.get(f"/media/Sayali_full/file/timeline.png?token={tok}").content == b"png"
    for name in ["source.json", "log.txt", "summary.json"]:                       # local paths stay private
        assert client.get(f"/media/Sayali_full/file/{name}?token={tok}").status_code == 404, name
    assert client.get(f"/media/Other_full/video?token={tok}").status_code in (401, 404)
    assert client.get("/media/Sayali_full/video?token=" + me["access_token"]).status_code == 401  # login token isn't a link

    r = client.get(f"/media/Sayali_full/video?token={tok}", headers={"Range": "bytes=10-19"})
    assert r.status_code == 206 and r.content == bytes(range(10, 20)) and r.headers["content-range"] == "bytes 10-19/1024"
    assert client.get(f"/media/Sayali_full/video?token={tok}", headers={"Range": "bytes=-4"}).content == bytes(range(252, 256))
    assert client.get(f"/media/Sayali_full/video?token={tok}", headers={"Range": "bytes=2000-"}).status_code == 416


def test_upload_run_cancel(client, db, monkeypatch):
    me, other = setup(client, db)
    h = auth(me)
    assert client.put("/uploads/..%2Fx.mp4", content=b"x", headers=h).status_code in (400, 404)
    assert client.put("/uploads/notes.txt", content=b"x", headers=h).status_code == 400
    assert client.put("/uploads/clip 1.mp4", content=b"video", headers=h).json() == {"name": "clip 1.mp4", "skipped": False}
    assert client.put("/uploads/clip 1.mp4", content=b"video", headers=h).json()["skipped"] is True
    assert (TMP / "videos" / "clip 1.mp4").read_bytes() == b"video"

    seen = {}
    def fake_start(args, err_path):
        seen["args"] = args
        return subprocess.Popen(["sleep", "30"], start_new_session=True)
    monkeypatch.setattr(runs, "_start", fake_start)

    assert client.post("/sessions", json={"video": "nope.mp4", "label": "t1"}, headers=h).status_code == 400
    assert client.post("/sessions", json={"video": "clip 1.mp4", "label": "a/../b"}, headers=h).status_code == 400
    assert client.post("/sessions", json={"video": "clip 1.mp4", "label": "full"}, headers=h).status_code == 409  # exists
    r = client.post("/sessions", json={"video": "clip 1.mp4", "label": "Nov 25", "frame_step": 2}, headers=h)
    assert r.status_code == 201 and r.json() == {"folder": "Sayali_Nov_25"}, r.text
    assert seen["args"][2:] == ["--shooter", "Sayali", "--session", "Nov 25", "--frame-step", "2",
                                "--height-cm", "165.0", "--handedness", "right"]
    assert client.post("/sessions", json={"video": "clip 1.mp4", "label": "x"}, headers=h).status_code == 409  # one at a time

    items = client.get("/sessions", headers=h).json()
    assert items[0]["folder_name"] == "Sayali_Nov_25" and items[0]["status"] == "processing"
    assert client.get("/sessions/Sayali_Nov_25/status", headers=auth(other)).status_code == 404
    assert client.get("/sessions/Sayali_Nov_25/status", headers=h).json()["status"] == "processing"
    assert client.post("/sessions/Sayali_Nov_25/cancel", headers=h).json() == {"status": "cancelling"}
    runs.JOB["proc"].wait(5)
    assert client.get("/sessions/Sayali_Nov_25/status", headers=h).json()["status"] == "cancelled"
    assert client.get("/athletes", headers=h).json() == [{"id": 1, "full_name": "Sayali"}]
