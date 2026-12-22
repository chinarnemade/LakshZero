"""Self-checks for the logic that would silently corrupt results if it broke. Run: ./.venv/bin/python test_pipeline.py"""
import warnings; warnings.filterwarnings("ignore")
import numpy as np, pandas as pd
from bodyzero import analysis as A, config as C

# runs(): contiguous stretches
assert A.runs(np.array([0, 1, 1, 0, 1], bool)) == [(1, 3), (4, 5)]

# Kalman: follows a slow sway, never invents data across a long gap, keeps short gaps filled
t = np.arange(0, 60, 1 / C.FS); true = 5 * np.sin(2 * np.pi * 0.5 * t)
y = true + np.random.default_rng(0).normal(0, 2, len(t))
y[300:303] = np.nan                     # 0.1 s gap: bridged
y[900:960] = np.nan                     # 2 s gap: stays missing
k = A.kalman_rts(y, np.ones(len(t)))
assert np.isfinite(k[300:303]).all() and np.isnan(k[900:960]).all()
ok = np.isfinite(k) & np.isfinite(y)
assert np.abs(k[ok] - true[ok]).mean() < np.abs(y[ok] - true[ok]).mean() / 2, "smoother should halve the noise"
assert np.corrcoef(k[ok], true[ok])[0, 1] > 0.97, "0.5 Hz sway must survive filtering"

# BZDI: sigma floor stops a tiny change from scoring high; baseline holds score ~0
df = pd.DataFrame({f: np.full(10, 1.0) for f in C.BZDI_FEATURES}, index=np.arange(1, 11))
df["t_start"] = np.arange(10) * 60.0                  # holds at minutes 0..9: Body Zero = holds 4-8 (after minute 3)
df.loc[10, "trunk_lean"] += 0.1        # 0.1 deg: below the 0.5 deg floor
out, mu, sd, _ = A.bzdi(df)
assert _ == (4, 8) and out.loc[4:8, "BZDI"].max() == 0 and out.loc[10, "BZDI"] < 0.2
# a head that sinks onto the stock (Sanket's full session) must now raise BZDI on its own
df.loc[9, "head_y"] -= 3.0             # 3 % BH = 10x the 0.3 floor
assert A.bzdi(df)[0].loc[9, "BZDI"] > 3, "head height drop is part of BZDI"

# drift(): a hold with a missing feature must not crash the end of a 1-hour run
df = pd.concat([out] * 2, ignore_index=True); df.index += 1; df["t_start"] = np.arange(20) * 60.0   # 20 holds, 19 min
df.loc[4, ["trunk_lean", "BZDI"]] = np.nan
assert np.isfinite(A.drift(df)["BZDI_first_third"])
assert A.drift(df.iloc[:7])["drift_vs_noise"] != A.drift(df.iloc[:7])["drift_vs_noise"], "short sessions get no verdict"

# stance re-set: a 2 % BH step in the near ankle is found once, at the right time
tg = np.arange(0, 300, 1 / C.FS); ank = np.where(tg < 150, 500.0, 520.0) + np.random.default_rng(1).normal(0, 1, len(tg))
r = A.stance_resets(tg, {(C.RANK, "x"): ank}, "R", 1000.0)
assert len(r) == 1 and abs(r[0]["t_s"] - 150) < 20 and abs(r[0]["shift_pct_bh"] - 2) < 0.3, r

# frame-to-frame: a still point reads ~0 real movement; a known sway is recovered after removing the noise
from bodyzero import motion as M
rng = np.random.default_rng(2); n = 3000; tt = np.arange(n) / C.FS; BH = 100.0
def track(true_x):
    raw = {}; kf = {}
    for j in M.points("R").values():
        for ax, base in [("x", true_x), ("y", np.zeros(n))]:
            r = base + rng.normal(0, 2, n); raw[(j, ax)] = r
            kf[(j, ax)], kf[(j, "v" + ax)] = A.kalman_rts(r, np.ones(n), True)
    return raw, kf
conf = {j: np.ones(n) for j in M.points("R").values()}; inh = np.ones(n, bool)
raw, kf = track(np.zeros(n))
fl = M.noise_floor(raw, kf, conf, "R", BH, inh)
still = M.real_move(M.speeds(kf, "R", BH)["nose"], fl["nose"]["rms"])
amp, f = 1.0, 1.0                                    # 1 px sway at 1 Hz: true RMS speed = 2*pi*f*amp/sqrt(2) px/s
raw, kf = track(amp * np.sin(2 * np.pi * f * tt))
moving = M.real_move(M.speeds(kf, "R", BH)["nose"], fl["nose"]["rms"])
true = 100 * 2 * np.pi * f * amp / np.sqrt(2) / BH
assert still < 0.35 * true, (still, true)
assert abs(moving - true) < 0.35 * true, (moving, true)

# planted feet: injected left/right swaps and one-frame spikes are removed
xy = np.full((600, 33, 2), np.nan); rng = np.random.default_rng(3)
xy[:, C.LHEEL] = [500, 1700]; xy[:, C.RHEEL] = [540, 1700]
xy[:, [C.LHEEL, C.RHEEL]] += rng.normal(0, 1, (600, 2, 2))
xy[100:102, [C.LHEEL, C.RHEEL]] = xy[100:102, [C.RHEEL, C.LHEEL]]      # 2-frame swap
xy[300, C.RHEEL] += [0, -60]                                            # 1-frame 60 px glitch
fixed = A.despike_legs(A.fix_swaps(xy))
assert np.abs(fixed[:, C.RHEEL, 0] - 540).max() < 6 and np.abs(fixed[:, C.RHEEL, 1] - 1700).max() < 6
assert np.abs(fixed[:, C.LHEEL, 0] - 500).max() < 6

# skeleton file for the app: round-trips positions and features, marks missing values
import json as _json, tempfile as _tf
from pathlib import Path as _P
from bodyzero import run as RUN
_out = _P(_tf.mkdtemp()); _n = 5; _tg = np.arange(_n) / C.FS
_kf = {(j, ax): np.full(_n, 100.0 + j) for j in C.KEEP for ax in "xy"}; _kf[(C.NOSE, "x")][2] = np.nan
_D = {f: np.full(_n, 12.34) for f in RUN.SKELETON_FEATURES}; _D["BH_px"] = 900.0
RUN.write_skeleton(_out, _tg, _kf, _D, 1080, 1920, "right", "R", 1.3)
_meta = _json.loads((_out / "skeleton.json").read_text())
_a = np.frombuffer((_out / "skeleton.bin").read_bytes(), "<i2").reshape(_meta["frames"], -1)
assert _a.shape == (5, 2 * len(C.KEEP) + 4) and _a[0, 0] == 200 and _a[2, 0] == -32768 and _a[0, -1] == 1234
RUN.write_skeleton(_out, _tg, _kf, _D, 1080, 1920, "left", "R", None)          # left-facing: x is un-mirrored
_a = np.frombuffer((_out / "skeleton.bin").read_bytes(), "<i2").reshape(5, -1)
assert _a[0, 0] == (1080 - 100) * 2

print("all checks passed")
