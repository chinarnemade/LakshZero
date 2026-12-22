"""Local front end: analyse a video, browse past sessions, hand-label frames for validation.
Start with ./frontend.sh, then open http://127.0.0.1:8765 . Only this computer can reach it."""
import io, json, os, re, signal, sqlite3, subprocess, sys
from pathlib import Path
from flask import Flask, request, jsonify, send_from_directory, send_file, abort
import cv2

ROOT = Path(__file__).resolve().parent
VIDEOS, RESULTS, WEB = ROOT / "videos", ROOT / "results", ROOT / "web"
DB = RESULTS / "bodyzero.sqlite"
SAFE = re.compile(r"[\w .-]{1,60}")                          # same rule run.py applies to folder names
VIDEO_EXT = {".mp4", ".mov", ".m4v"}
ATHLETE_FIELDS = ["height_cm", "sex", "age", "handedness", "experience_years"]
app = Flask(__name__, static_folder=None)
job = {"proc": None, "tag": None}                             # one run at a time: each run already uses most cores
sys.path.insert(0, str(ROOT))
from bodyzero import validate as V, report as R  # noqa: E402


def safe(name):
    if not name or not SAFE.fullmatch(name) or ".." in name:
        abort(400, f"invalid name: {name!r}")
    return name


def result_dir(tag):
    d = RESULTS / safe(tag)
    if not d.is_dir():
        abort(404, "no such session")
    return d


def db():
    RESULTS.mkdir(exist_ok=True)
    con = sqlite3.connect(DB)
    con.execute("CREATE TABLE IF NOT EXISTS athletes (name TEXT PRIMARY KEY, height_cm REAL, sex TEXT, age INT, "
                "handedness TEXT, experience_years REAL)")
    return con


# ------------------------------------------------------------------ pages
@app.get("/")
def index():
    return send_from_directory(WEB, "index.html")


@app.get("/style.css")
def style():
    return send_from_directory(WEB, "style.css")


@app.get("/history")
def history_page():
    return send_from_directory(WEB, "history.html")


@app.get("/label")
def label_page():
    return send_from_directory(WEB, "label.html")


# ------------------------------------------------------------------ analyse
@app.get("/athletes")
def athletes():
    with db() as con:
        rows = con.execute(f"SELECT name, {', '.join(ATHLETE_FIELDS)} FROM athletes ORDER BY name").fetchall()
    return jsonify([dict(zip(["name"] + ATHLETE_FIELDS, r)) for r in rows])


@app.put("/upload/<name>")
def upload(name):
    name = safe(Path(name).name)
    if Path(name).suffix.lower() not in VIDEO_EXT:
        abort(400, "only .mp4, .mov or .m4v")
    if not request.content_length:
        abort(411, "upload size missing")
    VIDEOS.mkdir(exist_ok=True)
    dest = VIDEOS / name
    if dest.exists() and dest.stat().st_size == request.content_length:
        return jsonify(name=name, skipped=True)                # same file already here: no second copy
    tmp = dest.with_suffix(".part")
    with open(tmp, "wb") as f:                                 # stream to disk; a 3 GB video never sits in memory
        while chunk := request.stream.read(8 << 20):
            f.write(chunk)
    if tmp.stat().st_size != request.content_length:
        tmp.unlink(); abort(400, "upload incomplete, try again")
    os.replace(tmp, dest)
    return jsonify(name=name, skipped=False)


@app.post("/run")
def run():
    if job["proc"] and job["proc"].poll() is None:
        abort(409, f"a run is already going ({job['tag']})")
    f = request.get_json()
    video = VIDEOS / safe(f.get("video", ""))
    if not video.exists():
        abort(400, "video not found")
    shooter, session = safe(f.get("shooter", "").strip()), safe(f.get("session", "").strip())
    args = [sys.executable, "-u", "-m", "bodyzero.run", str(video), "--shooter", shooter, "--session", session,
            "--frame-step", str(int(f.get("frame_step", 1)))]
    for key, flag in [("height_cm", "--height-cm"), ("sex", "--sex"), ("age", "--age"), ("handedness", "--handedness"),
                      ("experience_years", "--experience-years"), ("session_type", "--session-type"),
                      ("notes", "--notes"), ("start", "--start"), ("baseline", "--baseline")]:
        if str(f.get(key, "")).strip():
            args += [flag, str(f[key]).strip()]
    with db() as con:                                          # remember the athlete for next time
        vals = [str(f.get(k, "")).strip() or None for k in ATHLETE_FIELDS]
        con.execute(f"INSERT OR REPLACE INTO athletes VALUES (?{',?' * len(ATHLETE_FIELDS)})", [shooter, *vals])
    tag = f"{shooter}_{session}".replace(" ", "_")
    (RESULTS / tag).mkdir(parents=True, exist_ok=True)
    err = open(RESULTS / tag / "errors.txt", "w")              # run.py's own messages go to log.txt
    proc = subprocess.Popen(args, cwd=ROOT, stdout=subprocess.DEVNULL, stderr=err, start_new_session=True)
    job.update(proc=proc, tag=tag)
    return jsonify(tag=tag)


@app.post("/cancel")
def cancel():
    p = job["proc"]
    if not p or p.poll() is not None:
        abort(409, "nothing is running")
    os.killpg(p.pid, signal.SIGTERM)                           # the pose workers are in the same process group
    with open(RESULTS / job["tag"] / "log.txt", "a") as f:
        f.write("[cancelled] finished minutes stay cached; run again to continue\n")
    return jsonify(cancelled=job["tag"])


@app.get("/status/<tag>")
def status(tag):
    d = RESULTS / safe(tag)
    running = bool(job["proc"]) and job["tag"] == tag and job["proc"].poll() is None
    code = job["proc"].poll() if job["proc"] and job["tag"] == tag else (0 if (d / "summary.json").exists() else None)
    read = lambda p: p.read_text(errors="replace") if p.exists() else ""
    summary = json.loads(read(d / "summary.json")) if (d / "summary.json").exists() and not running else {}
    return jsonify(running=running, returncode=code, log=read(d / "log.txt").splitlines()[-25:],
                   errors=[l for l in read(d / "errors.txt").splitlines() if "Error" in l or "error:" in l][-5:],
                   files=sorted(p.name for p in d.glob("*") if p.suffix in {".png", ".csv", ".json", ".gz"} and p.name != "source.json") if d.exists() else [],
                   summary_text=summary.get("summary_text", []))


@app.get("/results/<tag>/<name>")
def result_file(tag, name):
    return send_from_directory(result_dir(tag), safe(name))


# ------------------------------------------------------------------ history
def sessions():
    if not DB.exists():
        return []
    with db() as con:
        rows = [json.loads(r[0]) for r in con.execute("SELECT summary_json FROM sessions")]
    for s in rows:
        s["tag"] = f"{s['shooter']}_{s['session']}".replace(" ", "_")
    return sorted(rows, key=lambda s: (s["shooter"], s["session"]))


@app.get("/api/sessions")
def api_sessions():
    keep = ["tag", "shooter", "session", "processed", "duration_min", "n_holds", "BZDI_mean", "drift", "pose_tracked_pct",
            "stance_resets", "camera_shift_max_px", "summary_text"]
    return jsonify([{k: s.get(k) for k in keep} for s in sessions()])


@app.get("/api/compare/<shooter>.png")
def api_compare(shooter):
    rows = [s for s in sessions() if s["shooter"] == safe(shooter)]
    if not rows:
        abort(404)
    buf = io.BytesIO(); R.compare_chart(buf, rows, f"{shooter} across sessions")
    buf.seek(0)
    return send_file(buf, mimetype="image/png")


# ------------------------------------------------------------------ hand labelling
def video_of(d):
    src = d / "source.json"
    v = Path(json.loads(src.read_text())["video"]) if src.exists() else None
    if not v or not v.exists():
        abort(404, "the original video for this session is not on this computer")
    return v


@app.get("/api/label/sessions")
def label_sessions():
    out = []
    for d in sorted(RESULTS.glob("*/pose_cache")):
        d = d.parent
        src = d / "source.json"
        if (d / "summary.json").exists() and src.exists() and Path(json.loads(src.read_text())["video"]).exists():
            lf = d / "labels" / "labels.json"
            out.append(dict(tag=d.name, labelled=len(json.loads(lf.read_text())) if lf.exists() else 0, total=V.N_FRAMES))
    return jsonify(out)


@app.get("/api/label/<tag>/frames")
def label_frames(tag):
    d = result_dir(tag)
    meta = V.pick_frames(d)
    lf = d / "labels" / "labels.json"
    return jsonify(dict(meta, points=V.POINTS, labels=json.loads(lf.read_text()) if lf.exists() else {}))


@app.get("/api/label/<tag>/img/<int:i>")
def label_img(tag, i):
    d = result_dir(tag)
    frames = V.pick_frames(d)["frames"]
    if not 0 <= i < len(frames):
        abort(404)
    x0, y0, x1, y1 = frames[i]["crop"]
    ok, jpg = cv2.imencode(".jpg", V.grab(video_of(d), frames[i]["t"])[y0:y1, x0:x1], [cv2.IMWRITE_JPEG_QUALITY, 92])
    return send_file(io.BytesIO(jpg.tobytes()), mimetype="image/jpeg")


@app.post("/api/label/<tag>/<int:i>")
def label_save(tag, i):
    d = result_dir(tag)
    meta = V.pick_frames(d)
    pts = request.get_json().get("points", {})
    for k, p in pts.items():                                   # clicks must land inside the frame
        if k not in V.POINTS or (p is not None and not (0 <= p[0] <= meta["W"] and 0 <= p[1] <= meta["H"])):
            abort(400, f"bad point {k}")
    if not 0 <= i < len(meta["frames"]):
        abort(404)
    return jsonify(labelled=V.save_label(d, i, pts))


@app.get("/api/label/<tag>/score")
def label_score(tag):
    return jsonify(V.score(result_dir(tag)))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8765, threaded=True)
