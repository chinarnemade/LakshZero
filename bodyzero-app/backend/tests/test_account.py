"""Phase 5 checks: change password, and delete account removes exactly the athlete's own data."""
import json
import sqlite3

from conftest import TMP, write_result
from test_api import auth
from test_runs import setup


def test_change_password(client, db):
    me, _ = setup(client, db)
    h = auth(me)
    body = {"current_password": "wrong-one", "new_password": "newpassword1"}
    assert client.post("/auth/change-password", json=body, headers=h).status_code == 400
    assert client.post("/auth/change-password", json={**body, "current_password": "password123", "new_password": "short"}, headers=h).status_code == 422
    tok = client.post("/media/Sayali_full/token", headers=h).json()["token"]
    r = client.post("/auth/change-password", json={**body, "current_password": "password123"}, headers=h)
    assert r.status_code == 200
    # every login made before the change ends (access, refresh and media links); this browser gets new tokens
    assert client.get("/auth/me", headers=h).status_code == 401
    assert client.post("/auth/refresh", json={"refresh_token": me["refresh_token"]}).status_code == 401
    assert client.get(f"/media/Sayali_full/file/holds.csv?token={tok}").status_code == 401
    assert client.get("/auth/me", headers=auth(r.json())).status_code == 200
    assert client.post("/auth/refresh", json={"refresh_token": r.json()["refresh_token"]}).status_code == 200
    assert client.post("/auth/login", json={"email": "sayali@x.com", "password": "password123"}).status_code == 401
    assert client.post("/auth/login", json={"email": "sayali@x.com", "password": "newpassword1"}).status_code == 200


def test_delete_account(client, db):
    me, other = setup(client, db)                     # Sayali owns Sayali_full
    write_result("Hasan_full", "Hasan", 0.9)         # someone else's results must survive
    results, videos = TMP / "results", TMP / "videos"
    videos.mkdir(exist_ok=True)
    uploaded, elsewhere = videos / "sayali.mp4", TMP / "own copy.mp4"
    uploaded.write_bytes(b"v"); elsewhere.write_bytes(b"v")
    (results / "Sayali_full" / "source.json").write_text(json.dumps({"video": str(uploaded)}))
    (results / "Hasan_full" / "source.json").write_text(json.dumps({"video": str(elsewhere)}))
    con = sqlite3.connect(results / "bodyzero.sqlite")
    con.execute("CREATE TABLE IF NOT EXISTS sessions (shooter TEXT, session TEXT)")
    con.execute("CREATE TABLE IF NOT EXISTS holds (shooter TEXT, session TEXT)")
    con.execute("DELETE FROM sessions"); con.execute("DELETE FROM holds")
    con.executemany("INSERT INTO sessions VALUES (?,?)", [("Sayali", "full"), ("Hasan", "full")])
    con.executemany("INSERT INTO holds VALUES (?,?)", [("Sayali", "full"), ("Hasan", "full")])
    con.commit(); con.close()

    h = auth(me)
    assert client.post("/auth/delete-account", json={"password": "nope"}, headers=h).status_code == 400
    assert (results / "Sayali_full").exists()
    assert client.post("/auth/delete-account", json={"password": "password123"}, headers=h).status_code == 200

    assert not (results / "Sayali_full").exists() and not uploaded.exists()
    assert (results / "Hasan_full").exists() and elsewhere.exists()
    con = sqlite3.connect(results / "bodyzero.sqlite")
    assert con.execute("SELECT shooter FROM sessions").fetchall() == [("Hasan",)]
    assert con.execute("SELECT shooter FROM holds").fetchall() == [("Hasan",)]
    con.close()
    assert client.get("/auth/me", headers=h).status_code == 401          # the old login no longer works
    assert client.post("/auth/login", json={"email": "sayali@x.com", "password": "password123"}).status_code == 401
    assert client.get("/sessions", headers=auth(other)).json() == []
