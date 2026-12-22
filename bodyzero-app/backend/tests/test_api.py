"""Phase 0 checks: the auth flow, token types, OTP limits, onboarding, session access and real summary values."""
from datetime import UTC, datetime, timedelta

from conftest import TMP, write_result
from models.athlete import Athlete
from models.session import Session
from models.user import User


def signup_and_verify(client, email, pw="password123"):
    assert client.post("/auth/signup", json={"email": email, "password": pw}).status_code == 201
    r = client.post("/auth/verify-otp", json={"email": email, "otp": "123456"})
    assert r.status_code == 200, r.text
    return r.json()


def auth(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_signup_verify_login(client):
    assert client.post("/auth/signup", json={"email": "a@x.com", "password": "password123"}).status_code == 201
    assert client.post("/auth/login", json={"email": "a@x.com", "password": "password123"}).status_code == 403  # unverified
    assert client.post("/auth/verify-otp", json={"email": "a@x.com", "otp": "123456"}).status_code == 200
    r = client.post("/auth/login", json={"email": "a@x.com", "password": "password123"})
    assert r.status_code == 200 and r.json()["needs_onboarding"] and r.json()["user"]["role"] == "athlete"
    assert client.post("/auth/login", json={"email": "a@x.com", "password": "wrong-pass"}).status_code == 401


def test_token_types_are_enforced(client):
    t = signup_and_verify(client, "a@x.com")
    assert client.get("/sessions", headers={"Authorization": f"Bearer {t['refresh_token']}"}).status_code == 401
    assert client.post("/auth/refresh", json={"refresh_token": t["access_token"]}).status_code == 401
    assert client.post("/auth/refresh", json={"refresh_token": t["refresh_token"]}).status_code == 200


def test_otp_attempt_limit_and_resend(client, db):
    client.post("/auth/signup", json={"email": "a@x.com", "password": "password123"})
    for _ in range(5):
        assert client.post("/auth/verify-otp", json={"email": "a@x.com", "otp": "000000"}).status_code == 400
    # the right code no longer works after 5 wrong guesses
    assert client.post("/auth/verify-otp", json={"email": "a@x.com", "otp": "123456"}).status_code == 400
    assert client.post("/auth/resend-otp", json={"email": "a@x.com"}).status_code == 429     # cooldown
    u = db.query(User).filter_by(email="a@x.com").one()
    u.otp_sent_at = datetime.now(UTC) - timedelta(minutes=2)
    db.commit()
    assert client.post("/auth/resend-otp", json={"email": "a@x.com"}).status_code == 200
    assert client.post("/auth/verify-otp", json={"email": "a@x.com", "otp": "123456"}).status_code == 200
    assert db.query(User).filter_by(email="a@x.com").one().otp_hash is None                   # never stored in clear


def test_onboarding_reaches_step_3(client):
    h = auth(signup_and_verify(client, "a@x.com"))
    assert client.put("/athletes/me/gear", json={}, headers=h).status_code == 400              # steps in order
    assert client.post("/athletes/me", json={"full_name": "Test Athlete"}, headers=h).json()["onboarding_step"] == 1
    assert client.post("/athletes/me/physical", json={"height_cm": 160}, headers=h).json()["onboarding_step"] == 2
    assert client.put("/athletes/me/gear", json={"gear_colours": None}, headers=h).json()["onboarding_step"] == 3
    r = client.post("/auth/login", json={"email": "a@x.com", "password": "password123"})
    assert r.json()["needs_onboarding"] is False


def test_session_access_and_values(client, db):
    write_result("Sayali_full", "Sayali", 1.4)
    write_result("Sanket_full", "Sanket", 1.2)
    sayali = signup_and_verify(client, "sayali@x.com")
    other = signup_and_verify(client, "other@x.com")
    coach = signup_and_verify(client, "coach@x.com")
    u = {e: db.query(User).filter_by(email=e).one() for e in ["sayali@x.com", "coach@x.com"]}
    a1 = Athlete(full_name="Sayali", user_id=u["sayali@x.com"].id, onboarding_step=3)
    a2 = Athlete(full_name="Sanket", onboarding_step=3)                                         # pilot athlete, no login
    db.add_all([a1, a2]); db.flush()
    db.add_all([Session(athlete_id=a1.id, folder="Sayali_full"), Session(athlete_id=a2.id, folder="Sanket_full")])
    u["coach@x.com"].role = "coach"
    db.commit()

    mine = client.get("/sessions", headers=auth(sayali)).json()
    assert [s["folder_name"] for s in mine] == ["Sayali_full"]
    assert mine[0]["bzdi_mean"] == 1.4 and mine[0]["session_label"] == "full" and mine[0]["drift_verdict"] == "none beyond noise"
    detail = client.get("/sessions/Sayali_full", headers=auth(sayali)).json()
    assert detail["summary"]["summary_text"] == ["line one", "line two"] and len(detail["holds"]) == 2
    assert detail["summary"]["baseline_holds"] == [1, 2] and detail["summary"]["drift"]["BZDI_first_third"] is None
    assert "/private/path.mp4" not in str(detail)                                             # local paths stay private
    assert detail["holds"][0]["knee"] is None and detail["holds"][1]["t_start"] == 40.0

    # another athlete can't see Sayali's session or video; a name with the same first name doesn't help
    assert client.get("/sessions", headers=auth(other)).json() == []
    assert client.get("/sessions/Sayali_full", headers=auth(other)).status_code == 404
    assert client.post("/media/Sayali_full/token", headers=auth(other)).status_code == 404
    for bad in ["%2E%2E", "Sayali_full..", "a%2Fb", "x$y"]:                                   # odd names never reach disk
        assert client.get(f"/sessions/{bad}", headers=auth(sayali)).status_code == 404, bad

    coach_list = client.get("/sessions", headers=auth(coach)).json()
    assert {s["folder_name"] for s in coach_list} == {"Sayali_full", "Sanket_full"}

    # a one-hold session is its own Body Zero: no BZDI rather than a misleading 0.00
    f = TMP / "results" / "Sanket_full" / "summary.json"
    f.write_text(f.read_text().replace('"n_holds": 2', '"n_holds": 1'))
    one = next(s for s in client.get("/sessions", headers=auth(coach)).json() if s["folder_name"] == "Sanket_full")
    assert one["bzdi_mean"] is None and one["bzdi_max"] is None


def test_me_and_profile_validation(client):
    h = auth(signup_and_verify(client, "a@x.com"))
    me = client.get("/auth/me", headers=h).json()
    assert me["user"]["email"] == "a@x.com" and me["needs_onboarding"] and me["onboarding_step"] == 0
    bad = [{"full_name": ""}, {"full_name": "A", "age": 3}, {"full_name": "A", "gender": "x"},
           {"full_name": "A", "phone": "call me"}, {"full_name": "A", "profile_photo_url": "javascript:alert(1)"}]
    for body in bad:
        assert client.post("/athletes/me", json=body, headers=h).status_code == 422, body
    photo = "data:image/jpeg;base64," + "A" * 100
    assert client.post("/athletes/me", json={"full_name": " Riya Shah ", "profile_photo_url": photo},
                       headers=h).json()["full_name"] == "Riya Shah"
    assert client.post("/athletes/me/physical", json={"height_cm": 50}, headers=h).status_code == 422
    assert client.post("/athletes/me/physical", json={"shooting_hand": "both"}, headers=h).status_code == 422
    client.post("/athletes/me/physical", json={"height_cm": 160, "weight_kg": 55, "shooting_hand": "right"}, headers=h)
    assert client.put("/athletes/me/gear", json={"gear_colours": {"collar": "red"}}, headers=h).status_code == 422
    assert client.put("/athletes/me/gear", json={"gear_colours": {"collar": "#6A5ACD"}}, headers=h).status_code == 200
    assert client.get("/auth/me", headers=h).json()["athlete_name"] == "Riya Shah"
