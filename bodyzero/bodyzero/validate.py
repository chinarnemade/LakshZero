"""Ground truth for the research claim: choose frames to hand-label, cut them out of the video, and score how far
each pose variant lands from the human clicks. Without this, "our filtering is better" only means "steadier"."""
import json, os
from pathlib import Path
import numpy as np, pandas as pd, cv2
from . import config as C, pose, analysis as A

POINTS = ["nose", "shoulder", "hip", "knee", "ankle"]        # the landmarks the posture features are built from
N_FRAMES, IN_HOLD_SHARE = 20, 0.7                            # per session; most inside holds, where accuracy matters


def landmark_ids(near):
    L = near == "L"
    return dict(nose=C.NOSE, shoulder=C.LSH if L else C.RSH, hip=C.LHIP if L else C.RHIP,
                knee=C.LKN if L else C.RKN, ankle=C.LANK if L else C.RANK)


def load(d):
    d = Path(d)
    return pose.load_cache(d / "pose_cache", len(list((d / "pose_cache").glob("chunk_*.npz"))))


def pick_frames(d, seed=0):
    """Spread over the whole session (late frames matter: the jacket sits differently), mostly inside holds."""
    d = Path(d); f = d / "labels" / "frames.json"
    if f.exists():
        return json.loads(f.read_text())
    cache, s = load(d), json.loads((d / "summary.json").read_text())
    holds = pd.read_csv(d / "holds.csv")
    t, lm, W, H = cache["t"], cache["lm"], cache["W"], cache["H"]
    seen = np.isfinite(lm[:, C.NOSE, 0])
    in_hold = np.zeros(len(t), bool)
    for a, b in zip(holds["t_start"], holds["t_end"]):
        in_hold |= (t >= a) & (t <= b)
    rng, chosen = np.random.default_rng(seed), []
    n_in = round(N_FRAMES * IN_HOLD_SHARE)
    for pool, k in [(np.flatnonzero(seen & in_hold), n_in), (np.flatnonzero(seen & ~in_hold), N_FRAMES - n_in)]:
        for seg in np.array_split(pool, min(k, len(pool))) if len(pool) else []:
            chosen.append(int(rng.choice(seg)))
    frames = []
    for i in sorted(chosen):
        p = lm[i, C.KEEP, :2]; p = p[np.isfinite(p).all(1)]
        x0, y0 = p.min(0) - 120; x1, y1 = p.max(0) + [120, 180]          # extra room below the feet
        crop = [int(max(0, x0)), int(max(0, y0)), int(min(W, x1)), int(min(H, y1))]
        frames.append(dict(t=float(t[i]), crop=crop, in_hold=bool(in_hold[i])))
    out = dict(near=s["near_side"], W=W, H=H, frames=frames)
    f.parent.mkdir(exist_ok=True); f.write_text(json.dumps(out, indent=1))
    return out


def grab(video, t):
    """The exact frame the pose cache saw at time t: same seek-then-read method as pose extraction."""
    cap = cv2.VideoCapture(str(video))
    cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, t - 2.0) * 1000)
    while True:
        ok, fr = cap.read()
        if not ok:
            raise ValueError(f"frame at {t:.3f} s not found")
        if cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0 >= t - 5e-4:
            return fr


def save_label(d, i, points):
    f = Path(d) / "labels" / "labels.json"
    labels = json.loads(f.read_text()) if f.exists() else {}
    labels[str(i)] = {k: (None if points.get(k) is None else [float(points[k][0]), float(points[k][1])]) for k in POINTS}
    tmp = f.with_suffix(".tmp"); tmp.write_text(json.dumps(labels, indent=1)); os.replace(tmp, f)
    return len(labels)


def score(d):
    """Mean distance (px and % body height) between each variant and the clicks, per landmark."""
    d = Path(d); lf = d / "labels" / "labels.json"
    if not lf.exists():
        return []
    labels, meta, cache = json.loads(lf.read_text()), pick_frames(d), load(d)
    t, xy, vis, tg, facing, near = A.prepare(cache)
    raw, bw, kf = A.clean(t, xy, vis, tg)
    D = A.body_frame(kf, near)
    ids, W = landmark_ids(near), cache["W"]
    unmirror = (lambda x: W - x) if facing == "left" else (lambda x: x)
    # the pipeline's foot origin: rolling-median ankle x, one floor level per session (see analysis.body_frame)
    ank = ids["ankle"]
    foot_x = pd.Series(kf[(ank, "x")]).rolling(int(C.FOOT_WINDOW_S * C.FS), center=True, min_periods=int(C.FS)).median().to_numpy()
    floor_y = np.nanpercentile(kf[(ank, "y")], C.FOOT_Y_PCTL)
    rows = []
    for i, pts in labels.items():
        tt = meta["frames"][int(i)]["t"]
        k = int(np.argmin(np.abs(cache["t"] - tt))); g = int(np.argmin(np.abs(tg - tt)))
        for name, truth in pts.items():
            if truth is None:
                continue
            j = ids[name]
            cand = {"MediaPipe raw": cache["lm"][k, j, :2],
                    "Butterworth": (unmirror(bw[(j, "x")][g]), bw[(j, "y")][g]),
                    "Kalman (pipeline)": (unmirror(kf[(j, "x")][g]), kf[(j, "y")][g])}
            if name == "ankle":
                cand["Kalman + fixed floor (pipeline foot)"] = (unmirror(foot_x[g]), floor_y)
            for v, p in cand.items():
                if np.isfinite(p).all():
                    e = float(np.hypot(p[0] - truth[0], p[1] - truth[1]))
                    rows.append(dict(landmark=name, variant=v, err_px=e, err_pct_bh=100 * e / D["BH_px"]))
    if not rows:
        return []
    df = pd.DataFrame(rows)
    allp = df[df.variant != "Kalman + fixed floor (pipeline foot)"].assign(landmark="all points")
    out = (pd.concat([df, allp]).groupby(["landmark", "variant"])
           .agg(n=("err_px", "size"), mean_px=("err_px", "mean"), median_px=("err_px", "median"), mean_pct_bh=("err_pct_bh", "mean"))
           .round(2).reset_index())
    out.to_csv(d / "labels" / "score.csv", index=False)
    return out.to_dict("records")
