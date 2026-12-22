"""Stages 3-8: clean & normalise, hold detection, per-hold features, baseline, BZDI, fatigue drift."""
import numpy as np, pandas as pd, cv2
from scipy.signal import butter, filtfilt, welch
from . import config as C
from .config import (NOSE, LSH, RSH, LWR, RWR, LHIP, RHIP, LKN, RKN, LANK, RANK, KEEP)


def runs(mask):
    """(start, end) index pairs of each contiguous stretch where mask is True."""
    e = np.flatnonzero(np.diff(np.concatenate([[0], mask.astype(int), [0]])))
    return list(zip(e[::2], e[1::2]))


# ------------------------------------------------------------------ stage 3a: gate, orient, resample
def prepare(cache):
    t, lm = cache["t"], cache["lm"].astype(float)
    xy, vis = lm[:, :, :2].copy(), np.nan_to_num(lm[:, :, 3], nan=0.0)
    gate = np.full(33, C.VIS_MIN); gate[[LKN, RKN, LANK, RANK, 29, 30, 31, 32]] = C.LEG_VIS_MIN
    xy[vis < gate[None, :]] = np.nan
    xy = despike_legs(fix_swaps(xy))
    face = np.nanmedian(xy[:, NOSE, 0] - (xy[:, LSH, 0] + xy[:, RSH, 0]) / 2)
    if face < 0:                                          # mirror so every shooter faces image-right
        xy[:, :, 0] = cache["W"] - xy[:, :, 0]
    vL = np.nanmean(lm[:, [LSH, LHIP, LKN, LANK], 3]); vR = np.nanmean(lm[:, [RSH, RHIP, RKN, RANK], 3])
    near = "L" if vL >= vR else "R"                       # body side closer to the camera
    tg = np.arange(t[0], t[-1], 1 / C.FS)
    return t, xy, vis, tg, ("right" if face > 0 else "left"), near


def fix_swaps(xy):
    """MediaPipe labels each frame on its own, and in a side view it sometimes calls the left foot the right one
    (Sanket full: 10-25 % of one-frame leg jumps over 8 cm were such swaps). Swap a pair back when that makes both
    points continue from their last positions clearly better than keeping the labels."""
    from math import hypot, isnan
    xy = xy.copy()
    for L, R in C.PAIRS:
        a, b = xy[:, L].tolist(), xy[:, R].tolist()      # plain floats: ~10x faster than numpy per element
        pl, pr = a[0], b[0]                              # last valid position of each point
        for k in range(1, len(a)):
            l, r = a[k], b[k]
            if not (isnan(l[0]) or isnan(r[0]) or isnan(pl[0]) or isnan(pr[0])):
                keep = hypot(l[0] - pl[0], l[1] - pl[1]) + hypot(r[0] - pr[0], r[1] - pr[1])
                if hypot(l[0] - pr[0], l[1] - pr[1]) + hypot(r[0] - pl[0], r[1] - pl[1]) < 0.5 * keep:
                    a[k], b[k] = r, l
            if not isnan(a[k][0]): pl = a[k]
            if not isnan(b[k][0]): pr = b[k]
        xy[:, L], xy[:, R] = a, b
    return xy


def despike_legs(xy):
    """Replace one-frame leg glitches with the median of the neighbouring frames (a Hampel filter). Feet are planted
    while shooting, yet raw heels jumped >8 cm in ~2 % of hold frames (white trousers, shoes on a green floor)."""
    xy = xy.copy()
    for j in C.LEGS:
        for c in range(2):
            s = pd.Series(xy[:, j, c])
            med = s.rolling(C.SPIKE_WINDOW, center=True, min_periods=3).median()
            mad = (s - med).abs().rolling(C.SPIKE_WINDOW, center=True, min_periods=3).median()
            bad = ((s - med).abs() > np.maximum(3 * 1.4826 * mad, C.SPIKE_MIN_PX)).to_numpy()
            xy[bad, j, c] = med.to_numpy()[bad]
    return xy


def resample(t, y, tg):
    ok = np.isfinite(y)
    if ok.sum() < 3:
        return np.full_like(tg, np.nan)
    to, yo = t[ok], y[ok]
    out = np.interp(tg, to, yo)
    i = np.clip(np.searchsorted(to, tg), 1, len(to) - 1)
    out[(to[i] - to[i - 1]) > C.MAX_GAP_S] = np.nan
    out[(tg < to[0]) | (tg > to[-1])] = np.nan
    return out


# ------------------------------------------------------------------ stage 3b: filters
def butterworth(y, fc=None):
    b, a = butter(4, (fc or C.BUTTER_FC) / (C.FS / 2))
    z = y.copy()
    for s, e in runs(np.isfinite(y)):                     # filtfilt cannot cross gaps: filter each valid run
        if e - s > 3 * max(len(a), len(b)):
            z[s:e] = filtfilt(b, a, y[s:e])
    return z


def kalman_rts(y, conf, with_velocity=False, q=None):
    """Constant-velocity Kalman filter + Rauch-Tung-Striebel smoother, measurement noise scaled by
    1/confidence^2 so low-confidence frames count less; missing frames are predicted, not updated.
    with_velocity: also return the smoothed velocity (units per second), the frame-to-frame change
    estimated from the frames on both sides, which is far less noisy than differencing two positions."""
    n, dt = len(y), 1 / C.FS
    q = q or C.KALMAN_Q
    q11, q12, q22 = q * dt**3 / 3, q * dt**2 / 2, q * dt
    fin = y[np.isfinite(y)]
    if len(fin) == 0:
        return (y.copy(), y.copy()) if with_velocity else y.copy()
    x0, x1 = float(fin[0]), 0.0
    p00, p01, p11 = 100.0, 0.0, 100.0
    XP = np.empty((n, 2)); PP = np.empty((n, 3)); XF = np.empty((n, 2)); PF = np.empty((n, 3))
    for k in range(n):
        # predict
        x0, x1 = x0 + dt * x1, x1
        p00, p01, p11 = p00 + 2 * dt * p01 + dt * dt * p11 + q11, p01 + dt * p11 + q12, p11 + q22
        XP[k] = (x0, x1); PP[k] = (p00, p01, p11)
        yk = y[k]
        if yk == yk and conf[k] > 0:                      # finite measurement
            R = C.KALMAN_R / max(conf[k], 0.05) ** 2
            s = p00 + R; k0, k1 = p00 / s, p01 / s
            inn = yk - x0
            x0, x1 = x0 + k0 * inn, x1 + k1 * inn
            p00, p01, p11 = (1 - k0) * p00, (1 - k0) * p01, p11 - k1 * p01
        XF[k] = (x0, x1); PF[k] = (p00, p01, p11)
    xs = XF.copy()
    for k in range(n - 2, -1, -1):                        # RTS backward pass (2x2 algebra written out)
        f00, f01, f11 = PF[k]; a00, a01, a11 = PP[k + 1]
        # P_f F^T
        m00, m01, m10, m11 = f00 + dt * f01, f01, f01 + dt * f11, f11
        det = a00 * a11 - a01 * a01
        i00, i01, i11 = a11 / det, -a01 / det, a00 / det
        c00, c01 = m00 * i00 + m01 * i01, m00 * i01 + m01 * i11
        c10, c11 = m10 * i00 + m11 * i01, m10 * i01 + m11 * i11
        d0, d1 = xs[k + 1, 0] - XP[k + 1, 0], xs[k + 1, 1] - XP[k + 1, 1]
        xs[k, 0] = XF[k, 0] + c00 * d0 + c01 * d1
        xs[k, 1] = XF[k, 1] + c10 * d0 + c11 * d1
    out, vel = xs[:, 0], xs[:, 1]
    for s, e in runs(~np.isfinite(y)):                    # do not invent data across long gaps
        if (e - s) / C.FS > C.MAX_GAP_S:
            out[s:e] = np.nan; vel[s:e] = np.nan
    return (out, vel) if with_velocity else out


def clean(t, xy, vis, tg):
    """Returns three dicts {(landmark, 'x'|'y'): series}: raw (resampled), Butterworth, Kalman+RTS.
    The Kalman dict also holds each landmark's velocity in px/s under (landmark, 'vx'|'vy')."""
    raw, bw, kf = {}, {}, {}
    for j in KEEP:
        conf = np.interp(tg, t, vis[:, j])
        for c, ax in enumerate("xy"):
            r = resample(t, xy[:, j, c], tg)
            raw[(j, ax)] = r; bw[(j, ax)] = butterworth(r)
            q = C.KALMAN_Q_LEGS if j in C.LEGS else C.KALMAN_Q
            kf[(j, ax)], kf[(j, "v" + ax)] = kalman_rts(r, conf, with_velocity=True, q=q)
    return raw, bw, kf


# ------------------------------------------------------------------ stage 3c: body frame
def _mid(S, a, b, ax):
    return np.nanmean(np.vstack([S[(a, ax)], S[(b, ax)]]), axis=0)


def body_frame(S, near):
    """Origin = feet (near-side ankle forward position, session floor level), x = forward (image right),
    y = up, distances in % of body height (floor-ankle to shoulder height, median over the session)."""
    pick = lambda l, r, ax: S[(l, ax)] if near == "L" else S[(r, ax)]
    # stable foot origin from the near-side ankle (better seen): feet stay planted, so leg-tracking jitter
    # and drift must not leak into every "relative to feet" feature.
    w = int(C.FOOT_WINDOW_S * C.FS)
    roll = lambda v: pd.Series(v).rolling(w, center=True, min_periods=int(C.FS)).median().ffill().bfill().to_numpy()
    ax_ = roll(pick(LANK, RANK, "x"))
    # shortcut: one floor level per session, assumes the camera stays put (camera_drift() warns if not)
    ay_ = np.full(len(ax_), np.nanpercentile(pick(LANK, RANK, "y"), C.FOOT_Y_PCTL))
    shx, shy = _mid(S, LSH, RSH, "x"), _mid(S, LSH, RSH, "y")
    hx, hy = _mid(S, LHIP, RHIP, "x"), _mid(S, LHIP, RHIP, "y")
    BH = float(np.nanmedian(ay_ - shy))
    f = lambda v: 100 * v / BH
    nx, ny = S[(NOSE, "x")], S[(NOSE, "y")]
    khx, khy = pick(LHIP, RHIP, "x"), pick(LHIP, RHIP, "y")
    kx, ky = pick(LKN, RKN, "x"), pick(LKN, RKN, "y")
    akx, aky = pick(LANK, RANK, "x"), pick(LANK, RANK, "y")
    v1x, v1y, v2x, v2y = khx - kx, khy - ky, akx - kx, aky - ky
    ang = np.degrees(np.arctan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y))
    knee = np.where(ang < 0, 360 + ang, ang)              # signed: 180 = straight, either side of 180 = bend/hyperext.
    wx, wy = pick(LWR, RWR, "x"), pick(LWR, RWR, "y")
    return dict(
        head_x=f(nx - ax_),                               # head forward of feet
        head_y=f(ay_ - ny),                               # head height
        trunk_lean=np.degrees(np.arctan2(shx - hx, hy - shy)),   # shoulder-hip line vs vertical, + = shoulders forward
        hip_push=f(hx - ax_),                             # hips forward of feet
        hip_y=f(ay_ - hy),
        shoulder_y=f(ay_ - shy),                          # shoulder height (mid-shoulder); its session median is 100 by definition
        knee=knee,
        rifle_proxy=f(shy - wy),                          # LOW TRUST: wrist height relative to shoulder
        BH_px=BH,
    )


def stance_resets(tg, S, near, BH):
    """Moments the shooter re-set their feet: the near ankle's median position over the RESET_WINDOW_S after
    a moment differs from the one before by more than RESET_PCT % of body height. Horizontal only, because the
    vertical ankle estimate drifts. A re-set changes every "relative to the feet" number, so it is flagged
    instead of being read as posture drift."""
    x = pd.Series(S[(LANK, "x")] if near == "L" else S[(RANK, "x")])
    w = int(C.RESET_WINDOW_S * C.FS)
    before = x.rolling(w, min_periods=w // 2).median()
    jump = (100 * (before.shift(-w) - before) / BH).to_numpy()
    out = []
    for a, b in runs(np.abs(np.nan_to_num(jump)) > C.RESET_PCT):
        i = a + int(np.argmax(np.abs(jump[a:b])))
        if out and tg[i] - out[-1]["t_s"] < 2 * C.RESET_WINDOW_S:      # same event seen twice: keep the larger
            if abs(jump[i]) <= abs(out[-1]["shift_pct_bh"]):
                continue
            out.pop()
        out.append(dict(t_s=round(float(tg[i]), 1), shift_pct_bh=round(float(jump[i]), 2)))
    return out


# ------------------------------------------------------------------ stage 4: holds
def _roll_std(x, w):
    return pd.Series(x).rolling(w, center=True, min_periods=max(2, w // 2)).std().to_numpy()


def detect_holds(D, still_thr=None, min_hold=None):
    min_hold = min_hold or C.MIN_HOLD_S
    w = int(C.STILL_WINDOW_S * C.FS)
    # gross head movement only: low-pass at HOLD_LP_HZ so normal postural sway does not break a hold
    hx, hy = butterworth(D["head_x"], C.HOLD_LP_HZ), butterworth(D["head_y"], C.HOLD_LP_HZ)
    motion = np.hypot(_roll_std(hx, w), _roll_std(hy, w))      # head motion, % body height
    if still_thr is None:
        still_thr = C.STILL_THR
    if still_thr is None:
        still_thr = float(np.clip(np.nanpercentile(motion, C.STILL_PCTL), *C.STILL_CLIP))
    calm = motion < still_thr
    # Aiming spot. Shooters are also still while settling with the head UPRIGHT; when aiming the head is
    # turned and lowered onto the cheek-piece. Verified on Sanket's clip: aiming head height ~108 % BH vs
    # ~112 % upright. So aim = the LOW calm cluster: head height at the AIM_Y_PCTL percentile of calm
    # frames, and head-forward = median of calm frames near that height.
    ok = calm & np.isfinite(hx) & np.isfinite(hy)
    n = len(hx); win = int(C.AIM_WINDOW_MIN * 60 * C.FS)
    # Long sessions: recompute the aiming spot per window, so a fatigue-related shift of the aiming
    # head position does not make late holds disappear (which would hide the very drift we measure).
    bounds = [(0, n)] if n < 2 * win else [(i, min(i + win, n)) for i in range(0, n, win)]
    if len(bounds) > 1 and bounds[-1][1] - bounds[-1][0] < win // 2:      # fold a short tail into the last window
        bounds[-2] = (bounds[-2][0], n); bounds.pop()
    aim_x, aim_y, windows = np.full(n, np.nan), np.full(n, np.nan), []
    for s0, s1 in bounds:
        okw = ok.copy(); okw[:s0] = False; okw[s1:] = False
        if okw.sum() < 3 * C.FS:
            continue
        ay = float(np.percentile(hy[okw], C.AIM_Y_PCTL))
        ax_ = float(np.median(hx[okw & (np.abs(hy - ay) < C.AIM_RADIUS / 2)]))
        if C.AIM_X is not None: ax_ = C.AIM_X
        if C.AIM_Y is not None: ay = C.AIM_Y
        aim_x[s0:s1], aim_y[s0:s1] = ax_, ay
        windows.append(dict(start_min=round(s0 / C.FS / 60, 1), end_min=round(s1 / C.FS / 60, 1),
                            aim_head_x=round(ax_, 2), aim_head_y=round(ay, 2)))
    aim = (aim_x, aim_y, windows)
    at_aim = np.hypot(hx - aim_x, hy - aim_y) < C.AIM_RADIUS
    # hysteresis: start when motion < thr, continue while motion < STILL_EXIT * thr
    enter = calm & at_aim
    stay = (motion < C.STILL_EXIT * still_thr) & at_aim
    m = np.zeros(len(motion), bool); inside = False
    for i in range(len(motion)):
        inside = (stay[i] if inside else enter[i]) and np.isfinite(motion[i])
        m[i] = inside
    merged = []
    for a, b in runs(m):
        if merged and a - merged[-1][1] < C.MERGE_GAP_S * C.FS:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))
    holds = [(a, b) for a, b in merged if (b - a) / C.FS >= min_hold]
    return holds, motion, still_thr, aim


# ------------------------------------------------------------------ stage 5: per-hold features
def _band(x, lo, hi):
    x = x[np.isfinite(x)]
    if len(x) < 2 * C.FS:
        return np.nan
    f, p = welch(x - x.mean(), fs=C.FS, nperseg=min(len(x), int(4 * C.FS)))
    s = (f >= lo) & (f <= hi)
    return float(np.trapezoid(p[s], f[s])) if s.sum() > 1 else np.nan


def hold_features(tg, D, holds):
    rows = []
    for a, b in holds:
        tail = slice(max(a, b - int(C.FEATURE_TAIL_S * C.FS)), b); full = slice(a, b)
        dur = (b - a) / C.FS
        r = dict(t_start=round(tg[a], 2), t_end=round(tg[b - 1], 2), dur_s=round(dur, 2))
        for k in ["head_x", "head_y", "shoulder_y", "trunk_lean", "hip_push", "hip_y", "knee", "rifle_proxy"]:
            r[k] = float(np.nanmedian(D[k][tail]))
        hx, hy = D["head_x"][full], D["head_y"][full]
        r["sway_ap"] = float(np.nanstd(hx))                      # forward/back sway, % BH
        r["sway_v"] = float(np.nanstd(hy))                       # vertical sway, % BH
        r["path_speed"] = float(np.nansum(np.hypot(np.diff(hx), np.diff(hy))) / dur)   # % BH per s
        r["breath_band"] = _band(D["hip_y"][full], 0.1, 0.5)
        r["sway_band"] = _band(hx, 0.5, 2.0)
        rows.append(r)
    df = pd.DataFrame(rows)
    df.index = np.arange(1, len(df) + 1); df.index.name = "hold"
    return df


# ------------------------------------------------------------------ stages 6-8: baseline, BZDI, drift
def bzdi(df, baseline=None):
    if baseline:
        a, b = baseline
    else:                                                 # first BASELINE_N holds once the warm-up is over
        late = df.index[df["t_start"] >= C.BASELINE_AFTER_MIN * 60]
        a = int(late[0]) if len(late) >= C.BASELINE_N else 1
        b = a + C.BASELINE_N - 1
    if len(df) < b:                                       # too few holds: fall back to the first five
        a, b = 1, min(C.BASELINE_N, len(df))
    base = df.loc[a:b]
    feats = C.BZDI_FEATURES
    mu = base[feats].median()
    sd = base[feats].std().fillna(0)
    sd = np.maximum(sd, pd.Series(C.SIGMA_FLOOR)[feats])
    Z = (df[feats] - mu) / sd
    out = df.copy()
    for k in feats:
        out[f"dev_{k}"] = df[k] - mu[k]
        out[f"z_{k}"] = Z[k]
    out["BZDI"] = np.sqrt((Z ** 2).mean(axis=1))
    out["in_baseline"] = out.index.isin(base.index)
    return out, mu, sd, (a, b)


def drift(df):
    res = dict(BZDI_slope_per_10min=np.nan, BZDI_first_third=np.nan, BZDI_last_third=np.nan,
               drift_vs_noise=np.nan)
    if len(df) < C.DRIFT_MIN_HOLDS or df["t_start"].iloc[-1] - df["t_start"].iloc[0] < C.DRIFT_MIN_MIN * 60:
        return res                                        # a 3-min clip "drifted" 9x on 7 holds: too short to judge
    x = df["t_start"].to_numpy() / 600.0; y = df["BZDI"].to_numpy()
    def fit(v):                                           # a hold with a missing feature must not crash the run
        ok = np.isfinite(v)
        return np.polyfit(x[ok], v[ok], 1) if ok.sum() >= 3 else (np.nan, np.nan)
    slope, icpt = fit(y)
    resid = y - (slope * x + icpt)
    k = len(df) // 3
    res.update(BZDI_slope_per_10min=float(slope), BZDI_first_third=float(np.nanmean(y[:k])),
               BZDI_last_third=float(np.nanmean(y[-k:])),
               # change across the session relative to hold-to-hold scatter (>~2 suggests real drift)
               drift_vs_noise=float(abs(slope * (x[-1] - x[0])) / (np.nanstd(resid) + 1e-9)))
    for f in ["trunk_lean", "hip_push", "head_x", "sway_ap", "sway_v"]:
        res[f"{f}_slope_per_10min"] = float(fit(df[f].to_numpy())[0])
    return res


def filter_jitter(holds, variants):
    """Frame-to-frame jitter of head_x inside holds, per filter variant (lower = steadier).
    This is the hold-jitter check from the validation plan; it is NOT accuracy (needs hand labels)."""
    out = {}
    for name, D in variants.items():
        js = [np.nanstd(np.diff(D["head_x"][a:b])) for a, b in holds]
        out[name] = float(np.nanmean(js)) if js else np.nan
    return out


def camera_drift(cache):
    """Shift of the static background (top of frame, shooter blacked out) versus the first frame."""
    th = cache.get("thumbs")
    if th is None or len(th) < 2:
        return pd.DataFrame(columns=["t", "dx_px", "dy_px"])
    ref = th[0].astype(np.float32)
    win = cv2.createHanningWindow(ref.shape[::-1], cv2.CV_32F)
    rows = []
    for t, im in zip(cache["thumb_t"], th):
        m = (th[0] > 0) & (im > 0)                            # compare only background visible in both
        (dx, dy), resp = cv2.phaseCorrelate(ref * m, im.astype(np.float32) * m, win)
        rows.append(dict(t=round(float(t), 1), dx_px=4 * dx, dy_px=4 * dy, response=round(resp, 3)))   # thumbs are 1/4 res
    df = pd.DataFrame(rows)
    # unreliable match: repeating ceiling tiles fooled the matcher at confidence <= 0.21 (Mrunal 168 px, Hasan 165 px,
    # both disproved by the stored strips), while Vaishnavi's real tripod settling matched at 0.42-0.56
    df.loc[df["response"] < C.CAM_RESP_MIN, ["dx_px", "dy_px"]] = np.nan
    # a real camera bump persists; single-sample jumps are matching noise (the ceiling tiles repeat)
    for c in ["dx_px", "dy_px"]:
        df[c + "_persistent"] = df[c].rolling(5, center=True, min_periods=3).median()
    return df.round(2)
