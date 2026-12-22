"""Frame-to-frame analysis: how fast each body point moves, frame by frame, against a measured noise floor.

Measured on the pilot data (30 fps phone, MediaPipe through ISSF gear): during holds a single frame's speed is at
the tracking-noise level (about half of hold frames are below what a perfectly still point would show). So:
  - per-frame speeds are reported with their noise floor, never as movement on their own;
  - per-hold and per-second values remove the noise statistically: noise and real motion add as squares,
    so real movement = sqrt(mean(speed^2) - noise^2);
  - big events (recoil, re-grips) stand far above the floor and are reported directly.
"""
import numpy as np, pandas as pd
from . import config as C
from .analysis import kalman_rts

FINAL_S = 1.5            # "final steadiness": the last 1.5 s of a hold, where the shot is released
WINDOW_S = 1.0           # stillest stretch: the calmest 1 s inside the hold
EXIT_S = 1.0             # exit jolt: peak speed in the 1 s after a hold ends (recoil, follow-through, lowering)


def points(near):
    """Near-side points: the far side is mostly estimated, not seen."""
    L = near == "L"
    return {"nose": C.NOSE, "shoulder": C.LSH if L else C.RSH, "hip": C.LHIP if L else C.RHIP}


def speeds(kf, near, BH):
    """Smoothed speed of each point, % body height per second, from the Kalman velocity (uses frames on both sides)."""
    return {n: 100 * np.hypot(kf[(j, "vx")], kf[(j, "vy")]) / BH for n, j in points(near).items()}


def noise_floor(raw, kf, conf, near, BH, in_hold, seed=0):
    """Speed a perfectly still point would show, given this session's tracking noise for that point.
    Noise = scatter of raw MediaPipe around the smoothed track inside holds (slightly overestimated, because it
    also contains real fast movement, so corrected movement errs on the low side). That much white noise is run
    through the same Kalman filter; returns the RMS and 90th-percentile speed of the result, % BH per second."""
    rng, out = np.random.default_rng(seed), {}
    for n, j in points(near).items():
        c = np.full(6000, np.nanmedian(conf[j][in_hold]))
        # the smoother keeps the slow part of the noise, so raw - smoothed under-reads it; calibrate on unit noise
        u = rng.normal(0, 1, 6000); kept = np.std((u - kalman_rts(u, c))[300:])
        sd = np.nanstd(np.concatenate([(raw[(j, a)] - kf[(j, a)])[in_hold] for a in "xy"])) / kept
        v = np.hypot(kalman_rts(rng.normal(0, sd, 6000), c, True)[1], kalman_rts(rng.normal(0, sd, 6000), c, True)[1])[300:]
        v = 100 * v / BH
        out[n] = dict(rms=float(np.sqrt(np.mean(v ** 2))), p90=float(np.percentile(v, 90)), noise_px=float(sd))
    return out


def real_move(v, rms_noise):
    """Movement left after removing tracking noise: sqrt(mean(v^2) - noise^2), floored at 0."""
    v = v[np.isfinite(v)]
    return float(np.sqrt(max(0.0, np.mean(v ** 2) - rms_noise ** 2))) if len(v) else np.nan


def hold_motion(tg, sp, floor, holds):
    """Per hold: real movement of nose / shoulder / hip, the final 1.5 s, the stillest 1 s, and the exit jolt."""
    f, w, e = int(FINAL_S * C.FS), int(WINDOW_S * C.FS), int(EXIT_S * C.FS)
    rows = []
    for a, b in holds:
        r = {}
        for n, v in sp.items():
            r[f"move_{n}"] = real_move(v[a:b], floor[n]["rms"])
            r[f"below_floor_{n}"] = float(np.nanmean(v[a:b] < floor[n]["p90"]))
        v = sp["nose"]
        r["move_final"] = real_move(v[max(a, b - f):b], floor["nose"]["rms"])
        ms = pd.Series(v[a:b] ** 2).rolling(w, min_periods=w).mean().to_numpy()
        if np.isfinite(ms).any():
            k = int(np.nanargmin(ms))
            r["move_stillest"] = float(np.sqrt(max(0.0, ms[k] - floor["nose"]["rms"] ** 2)))
            r["stillest_ends_s_before_end"] = round((b - a - (k + 1)) / C.FS, 2)
        r["exit_jolt"] = float(np.nanmax(v[b:b + e]) / floor["nose"]["p90"]) if b < len(v) else np.nan
        rows.append(r)
    df = pd.DataFrame(rows); df.index = np.arange(1, len(df) + 1)
    df["move_upper"] = df[["move_nose", "move_shoulder", "move_hip"]].mean(axis=1)
    return df


def hold_to_hold(df, sd, feats):
    """Change from the previous hold, in the same baseline-spread units as BZDI (RMS of per-feature steps)."""
    step = df[feats].diff() / sd[feats]
    return np.sqrt((step ** 2).mean(axis=1, skipna=True))


def frames_table(tg, sp, floor, holds):
    hold_no = np.zeros(len(tg), int)
    for i, (a, b) in enumerate(holds, 1):
        hold_no[a:b] = i
    d = {"t": np.round(tg, 3), "hold": hold_no}
    for n, v in sp.items():
        d[f"{n}_speed"] = np.round(v, 3)
        d[f"{n}_above_noise"] = (v > floor[n]["p90"]).astype(int)
    return pd.DataFrame(d)
