"""Prototype: write a self-contained three.js stick-figure viewer for one analysed session.
Shows the pipeline's cleaned skeleton (left/right swaps fixed, leg glitches removed, Kalman-smoothed; legs smoothed
harder because they are planted) on the even 30 Hz timeline, with a toggle back to raw MediaPipe.
Run:  ../bodyzero/.venv/bin/python make_stickfigure.py Sayali_pilot-3min   ->  Sayali_pilot-3min_stickfigure.html"""
import base64, json, sys, warnings
from pathlib import Path
import numpy as np, pandas as pd
warnings.filterwarnings("ignore", category=RuntimeWarning)

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "bodyzero"))
from bodyzero import validate as V, analysis as A  # noqa: E402

SHOW = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]   # nose, ears, body; no fingers/eyes/mouth

tag = sys.argv[1] if len(sys.argv) > 1 else "Sayali_pilot-3min"
res = ROOT.parent / "bodyzero" / "results" / tag
c = V.load(res)
s = json.loads((res / "summary.json").read_text())
holds = pd.read_csv(res / "holds.csv")
t, xy, vis, tg, facing, near = A.prepare(c)
raw_, bw_, kf = A.clean(t, xy, vis, tg)
W = c["W"]; unmirror = (lambda x: W - x) if facing == "left" else (lambda x: x)

k = np.clip(np.searchsorted(c["t"], tg), 0, len(c["t"]) - 1)        # nearest raw frame for each 30 Hz step
conf = np.nan_to_num(c["lm"][k][:, SHOW, 3])
smooth = np.stack([np.stack([unmirror(kf[(j, "x")]), kf[(j, "y")]], 1) for j in SHOW], 1)   # frames x points x 2
raw = c["lm"][k][:, SHOW, :2]

def pack(p):
    a = np.empty(p.shape[:2] + (3,), np.int16)
    a[:, :, :2] = np.round(np.nan_to_num(p, nan=-1) * 2); a[:, :, 2] = np.round(conf * 100)
    return base64.b64encode(a.tobytes()).decode()

a, b = s["baseline_holds"]
m = np.zeros(len(tg), bool)
for _, h in holds.loc[(holds.hold >= a) & (holds.hold <= b)].iterrows():
    m |= (tg >= h.t_start) & (tg <= h.t_end)
ghost = np.nanmedian(smooth[m], axis=0).round(1).tolist()
ok = np.isfinite(smooth).all(2)
lo, hi = np.nanpercentile(smooth[ok], 1, axis=0), np.nanpercentile(smooth[ok], 99, axis=0)
gap = np.round(np.diff(c["t"], prepend=c["t"][0]) * 1000)[k].astype(int).tolist()   # raw frame spacing (variable fps)
data = dict(tag=tag, show=SHOW, t=np.round(tg, 3).tolist(), smooth=pack(smooth), raw=pack(raw), gap=gap,
            holds=holds[["hold", "t_start", "t_end", "BZDI"]].round(3).to_dict("records"), ghost=ghost,
            box=[float(lo[0] - 120), float(lo[1] - 80), float(hi[0] + 120), float(hi[1] + 80)],
            baseline=[a, b], height_cm=s["athlete"].get("height_cm"), bh_px=s["body_height_px"])
if (res / "frames.csv.gz").exists():                                  # smoothed speeds + noise floor (same 30 Hz grid)
    fr = pd.read_csv(res / "frames.csv.gz")
    data["speed"] = {n: np.round(np.interp(tg, fr["t"], fr[f"{n}_speed"]), 2).tolist() for n in ["nose", "shoulder", "hip"]}
    data["floor"] = {n: round(v["p90"], 3) for n, v in s["motion"]["noise_floor"].items()}
out = ROOT / f"{tag}_stickfigure.html"
out.write_text((ROOT / "stickfigure_template.html").read_text().replace("/*DATA*/null", json.dumps(data)))
print(f"{len(tg)} frames, {out.name} ({out.stat().st_size / 1e6:.1f} MB)")
