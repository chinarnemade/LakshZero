"""Stage 9: charts, CSVs and the SQLite session log."""
import sqlite3, json
import numpy as np, pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from . import config as C
from .config import NOSE, LSH, RSH, LEL, REL, LWR, RWR, LHIP, RHIP, LKN, RKN, LANK, RANK, LHEEL, RHEEL

BLUE, ORANGE, GREY = "#2a6fdb", "#e07b39", "#9aa0a6"
plt.rcParams.update({"figure.dpi": 130, "axes.spines.top": False, "axes.spines.right": False, "font.size": 9})


def timeline(path, tg, D, motion, holds, thr, aim, audio=None, title="", resets=()):
    long = tg[-1] - tg[0] > 600
    fig, ax = plt.subplots(4, 1, figsize=(24 if long else 14, 9), sharex=True)
    m = tg / 60
    ax[0].plot(m, D["head_x"], lw=0.5, color=BLUE); ax[0].plot(m, aim[0], color=ORANGE, lw=0.8, ls="--")
    ax[0].set_ylabel("head fwd of feet\n(% body ht)")
    ax[1].plot(m, D["head_y"], lw=0.5, color=BLUE); ax[1].plot(m, aim[1], color=ORANGE, lw=0.8, ls="--")
    ax[1].set_ylabel("head height\n(% body ht)\ndashed = aiming level")
    ax[2].plot(m, D["trunk_lean"], lw=0.5, color=BLUE); ax[2].set_ylabel("trunk lean (°)")
    ax[3].plot(m, motion, lw=0.5, color=GREY); ax[3].axhline(thr, color=ORANGE, lw=0.8, ls="--")
    ax[3].set_ylabel("head motion\n(% body ht)"); ax[3].set_xlabel("minutes")
    ax[3].set_ylim(0, np.nanpercentile(motion, 98) * 1.2)
    for a in ax:
        for s, e in holds:
            a.axvspan(tg[s] / 60, tg[e - 1] / 60, color=BLUE, alpha=0.12, lw=0)
    for r in resets:                                          # stance re-sets: feet moved, compare with care
        for a in ax:
            a.axvline(r["t_s"] / 60, color="#c0392b", lw=1.2, ls="--")
    if audio is not None and len(audio):
        for t in audio["t"]:
            ax[3].axvline(t / 60, color="k", lw=0.4, alpha=0.4)
    ax[0].set_title(f"{title}  —  shaded = detected holds ({len(holds)}), dashed = stillness threshold"
                    + (", red dashed = stance re-set" if len(resets) else "")
                    + (", ticks = audio transients (any lane)" if audio is not None else ""), loc="left")
    fig.tight_layout(); fig.savefig(path); plt.close(fig)


def bzdi_chart(path, df, base_range, title=""):
    fig, ax = plt.subplots(figsize=(12, 4))
    x = df["t_start"] / 60
    ax.plot(x, df["BZDI"], "-o", ms=3, lw=0.8, color=BLUE)
    b = df[df["in_baseline"]]
    ax.plot(b["t_start"] / 60, b["BZDI"], "o", ms=5, color=ORANGE, label=f"baseline holds {base_range[0]}–{base_range[1]}")
    ok = df["BZDI"].notna()
    if ok.sum() >= C.DRIFT_MIN_HOLDS:
        k, c = np.polyfit(x[ok], df["BZDI"][ok], 1)
        ax.plot(x, k * x + c, color=GREY, lw=1, ls="--", label=f"trend {k * 10:+.2f} per 10 min")
    ax.set_xlabel("minutes"); ax.set_ylabel("BZDI"); ax.legend(frameon=False)
    ax.set_title(f"{title} — Body Zero Deviation Index per hold", loc="left")
    fig.tight_layout(); fig.savefig(path); plt.close(fig)


def trends_chart(path, df, title=""):
    feats = [("trunk_lean", "trunk lean (°)"), ("hip_push", "hip push (% BH)"), ("head_x", "head fwd (% BH)"),
             ("dur_s", "hold length (s)"), ("sway_ap", "fwd/back sway (% BH)"), ("sway_v", "vertical sway (% BH)")]
    fig, axs = plt.subplots(2, 3, figsize=(14, 6))
    x = df["t_start"] / 60
    for a, (k, lbl) in zip(axs.flat, feats):
        a.plot(x, df[k], "o", ms=3, color=BLUE)
        if len(df) >= 6 and df[k].notna().sum() >= 6:
            ok = df[k].notna()
            s, c = np.polyfit(x[ok], df[k][ok], 1)
            a.plot(x, s * x + c, "--", color=ORANGE, lw=1)
        a.set_title(lbl, loc="left"); a.set_xlabel("minutes")
    fig.suptitle(f"{title} — posture per hold", x=0.01, ha="left")
    fig.tight_layout(); fig.savefig(path); plt.close(fig)


def plain_summary(s, df, cm):
    """A few sentences a coach can read without the charts."""
    mmss = lambda sec: f"{int(sec // 60)}:{int(sec % 60):02d}"
    n, dur = len(df), s["duration_min"]
    out = [f"{n} aiming holds in {dur:.0f} min (about {n / dur:.1f} per minute), median hold {df['dur_s'].median():.1f} s."]
    if s.get("holds_by_10min"):
        b = s["holds_by_10min"]
        out.append("Holds per 10 min: " + ", ".join(str(x["holds"]) for x in b) + "; median hold length "
                   + " → ".join(f"{x['median_hold_s']:.1f}" for x in b) + " s.")
    a, z = s["baseline_holds"]
    out.append(f"Body Zero = holds {a}–{z} (from {mmss(df.loc[a, 't_start'])}).")
    d = s["drift"]
    if d.get("drift_vs_noise") is None:
        out.append(f"Too short to judge drift (needs at least {C.DRIFT_MIN_MIN:.0f} min and {C.DRIFT_MIN_HOLDS} holds).")
    elif d["drift_vs_noise"] >= 2:
        out.append(f"BZDI {'rises' if d['BZDI_slope_per_10min'] > 0 else 'falls'} by {abs(d['BZDI_slope_per_10min']):.2f} per 10 min, "
                   f"{d['drift_vs_noise']:.1f}× the normal hold-to-hold variation: possible real drift.")
    else:
        out.append(f"No drift beyond normal hold-to-hold variation (drift ÷ noise = {d['drift_vs_noise']:.2f}; 2 or more would suggest real drift).")
    if n >= 9:
        k = n // 3; f, l = df.iloc[:k].median(numeric_only=True), df.iloc[-k:].median(numeric_only=True)
        u = (lambda c: (f[c] * cm, l[c] * cm, "cm")) if cm else (lambda c: (f[c], l[c], "% BH"))
        parts = [f"trunk lean {f['trunk_lean']:.1f}° → {l['trunk_lean']:.1f}°"]
        for c, name in [("hip_push", "hip push"), ("head_x", "head forward"), ("head_y", "head height"), ("sway_ap", "forward/back sway")]:
            x0, x1, unit = u(c); parts.append(f"{name} {x0:.2f} → {x1:.2f} {unit}")
        out.append("First third → last third: " + "; ".join(parts) + ".")
    m = s.get("motion")
    if m:
        u, unit = (cm, "cm/s") if cm else (1, "% BH/s")
        out.append(f"Frame to frame: {m['hold_frames_below_noise_pct']:.0f}% of hold frames move less than tracking noise, so "
                   f"single frames can't show real movement; per-hold values below have the noise removed.")
        out.append(f"Upper-body movement above noise: {m['move_upper_first_third'] * u:.2f} → {m['move_upper_last_third'] * u:.2f} {unit} "
                   f"(first → last third). The final 1.5 s was steadier than the rest of the hold in {m['final_steadier_than_hold_pct']:.0f}% of holds.")
    for r in s.get("stance_resets") or []:
        shift = f"{abs(r['shift_pct_bh']) * cm:.1f} cm" if cm else f"{abs(r['shift_pct_bh']):.1f} % of body height"
        out.append(f"Stance re-set at {mmss(r['t_s'])}: the feet moved about {shift}. Posture before and after is not "
                   f"directly comparable; check the video.")
    if s.get("camera_check_confident_share", 1) < C.CAM_MIN_OK:
        out.append("Camera steadiness could not be verified (ceiling too uniform for the check). Keep the tripod locked.")
    elif s["camera_shift_max_px"] > C.DRIFT_WARN_PX:
        out.append(f"Warning: the camera or background moved up to {s['camera_shift_max_px']:.0f} px; see camera_drift.csv.")
    if s["pose_tracked_pct"] < 95:
        out.append(f"Warning: the shooter was tracked in only {s['pose_tracked_pct']:.0f}% of frames.")
    if s.get("frame_step", 1) > 1:
        out.append("Fast mode: every 2nd frame was tracked.")
    return out


def motion_chart(path, df, cm, title=""):
    """Frame-to-frame layer, summarised per hold: real movement (noise removed), the final 1.5 s, hold-to-hold change."""
    u, unit = (cm, "cm/s") if cm else (1, "% BH/s")
    x = df["t_start"] / 60
    fig, axs = plt.subplots(1, 3, figsize=(16, 3.8))
    for a, k, lbl in [(axs[0], "move_upper", f"upper-body movement above noise ({unit})"),
                      (axs[1], "move_final", f"nose movement, final {1.5:g} s of hold ({unit})")]:
        y = df[k] * u; a.plot(x, y, "o", ms=3, color=BLUE)
        ok = y.notna()
        if ok.sum() >= C.DRIFT_MIN_HOLDS:
            s_, c_ = np.polyfit(x[ok], y[ok], 1); a.plot(x, s_ * x + c_, "--", color=ORANGE, lw=1, label=f"trend {s_ * 10:+.2f} per 10 min"); a.legend(frameon=False)
        a.set_title(lbl, loc="left"); a.set_xlabel("minutes")
    axs[2].plot(x, df["change_from_prev_hold"], "o", ms=3, color=GREY)
    axs[2].set_title("change from previous hold (BZDI units)", loc="left"); axs[2].set_xlabel("minutes")
    fig.suptitle(f"{title} — frame-to-frame and hold-to-hold", x=0.01, ha="left")
    fig.tight_layout(); fig.savefig(path); plt.close(fig)


def bones(near):
    """Near-side limbs only (the far leg is poorly tracked through trousers) plus the torso."""
    if near == "L":
        return [(LANK, LKN), (LKN, LHIP), (LHIP, LSH), (LSH, LEL), (LEL, LWR), (LANK, LHEEL), (LHIP, RHIP), (LSH, RSH)]
    return [(RANK, RKN), (RKN, RHIP), (RHIP, RSH), (RSH, REL), (REL, RWR), (RANK, RHEEL), (LHIP, RHIP), (LSH, RSH)]


def skeleton_pose(S, BH, near, a, b):
    """Median landmark positions over the tail of a hold, in body frame (% BH, origin near-side ankle)."""
    tail = slice(max(a, b - int(C.FEATURE_TAIL_S * C.FS)), b)
    ank = LANK if near == "L" else RANK
    ax_ = np.nanmedian(S[(ank, "x")][tail]); ay_ = np.nanpercentile(S[(ank, "y")], C.FOOT_Y_PCTL)   # same floor as analysis
    return {j: (100 * (np.nanmedian(S[(j, "x")][tail]) - ax_) / BH, 100 * (ay_ - np.nanmedian(S[(j, "y")][tail])) / BH)
            for j in C.KEEP}


def _draw_pair(ax, P0, P1, lbl0, lbl1, near, legend=True):
    for P, col, lbl in [(P0, BLUE, lbl0), (P1, ORANGE, lbl1)]:
        for i, (a, b) in enumerate(bones(near)):
            ax.plot([P[a][0], P[b][0]], [P[a][1], P[b][1]], color=col, lw=2, label=lbl if i == 0 else None)
        ax.plot(*P[NOSE], "o", color=col)
    ax.set_aspect("equal")
    if legend:
        ax.legend(frameon=False, loc="lower right", fontsize=8)


def skeleton_overlay(path, P0, P1, lbl0, lbl1, near, title=""):
    fig, ax = plt.subplots(figsize=(4.5, 7))
    _draw_pair(ax, P0, P1, lbl0, lbl1, near)
    ax.set_xlabel("forward (% body height)"); ax.set_ylabel("up (% body height)")
    ax.set_title(f"{title}\nbaseline vs last hold", loc="left")
    fig.tight_layout(); fig.savefig(path); plt.close(fig)


def minute_overlays(folder, sheet_path, tg, kf, BH, near, holds, cm, title=""):
    """One image per minute: the aiming hold nearest minute N against the one nearest minute N-1 (not against the
    start), with how far the nose, shoulder and hip moved. Plus one contact sheet of all minutes."""
    folder.mkdir(exist_ok=True)
    for p in folder.glob("minute_*.png"):
        p.unlink()
    n = int(tg[-1] // 60)
    if n < 1 or not holds:
        return 0
    mids = np.array([(tg[a] + tg[b - 1]) / 2 for a, b in holds])
    pick = [int(np.argmin(np.abs(mids - m * 60))) for m in range(n + 1)]
    pose = [skeleton_pose(kf, BH, near, *holds[i]) for i in pick]
    sh, hp = (LSH, LHIP) if near == "L" else (RSH, RHIP)
    u, unit = (cm, "cm") if cm else (1, "% BH")
    mmss = lambda s_: f"{int(s_ // 60)}:{int(s_ % 60):02d}"
    cols = 6; rows = -(-n // cols)
    sheet, saxs = plt.subplots(rows, cols, figsize=(cols * 2.6, rows * 4.2), squeeze=False)
    for m in range(1, n + 1):
        P0, P1, i0, i1 = pose[m - 1], pose[m], pick[m - 1], pick[m]
        d = lambda j, k: (P1[j][k] - P0[j][k]) * u
        info = (f"nose {d(NOSE, 0):+.1f} fwd, {d(NOSE, 1):+.1f} up ({unit})\nshoulder {d(sh, 1):+.1f} up, hip {d(hp, 0):+.1f} fwd ({unit})"
                + ("  [same hold]" if i0 == i1 else ""))
        l0, l1 = f"min {m - 1}: hold {i0 + 1} at {mmss(mids[i0])}", f"min {m}: hold {i1 + 1} at {mmss(mids[i1])}"
        fig, ax = plt.subplots(figsize=(4.5, 7))
        _draw_pair(ax, P0, P1, l0, l1, near)
        ax.set_xlabel("forward (% body height)"); ax.set_ylabel("up (% body height)")
        ax.set_title(f"{title}\nminute {m} vs minute {m - 1}\n{info}", loc="left", fontsize=8)
        fig.tight_layout(); fig.savefig(folder / f"minute_{m:02d}.png"); plt.close(fig)
        a = saxs.flat[m - 1]; _draw_pair(a, P0, P1, l0, l1, near, legend=False)
        a.set_title(f"{m - 1}→{m} min\nnose {d(NOSE, 0):+.1f}/{d(NOSE, 1):+.1f}, hip {d(hp, 0):+.1f} {unit}", fontsize=7)
        a.set_xticks([]); a.set_yticks([])
    for a in list(saxs.flat)[n:]:
        a.axis("off")
    sheet.suptitle(f"{title} — each minute (orange) vs the minute before (blue); nose fwd/up and hip fwd change",
                   x=0.01, ha="left", fontsize=10)
    sheet.tight_layout(rect=(0, 0, 1, 1 - 0.35 / (rows * 4.2))); sheet.savefig(sheet_path, dpi=110); plt.close(sheet)
    return n


def compare_chart(path, sessions, title=""):
    """One athlete across sessions: Body Zero posture and BZDI, so days can be compared."""
    cm = all(x.get("baseline_values_cm") for x in sessions)
    feats = [("trunk_lean", "Body Zero trunk lean (°)", False), ("hip_push", "Body Zero hip push", True),
             ("head_x", "Body Zero head forward", True), ("sway_ap", "Body Zero fwd/back sway", True)]
    fig, axs = plt.subplots(1, 5, figsize=(17, 3.2))
    x = range(len(sessions)); labels = [s_["session"] for s_ in sessions]
    for a, (k, lbl, dist) in zip(axs, feats):
        y = [s_["baseline_values_cm"][k] if (cm and dist) else s_["baseline_values"][k] for s_ in sessions]
        a.plot(x, y, "-o", color=BLUE); a.set_title(lbl + (" (cm)" if cm and dist else " (% BH)" if dist else ""), loc="left")
    axs[4].plot(x, [s_["BZDI_mean"] for s_ in sessions], "-o", color=ORANGE); axs[4].set_title("mean BZDI", loc="left")
    for a in axs:
        a.set_xticks(list(x)); a.set_xticklabels(labels, rotation=30, ha="right", fontsize=8)
    fig.suptitle(title, x=0.01, ha="left"); fig.tight_layout(); fig.savefig(path); plt.close(fig)


def save_sqlite(db, summary, holds_df):
    """Schema-proof log: fixed key columns + the full record as JSON. Re-running a session replaces it."""
    con = sqlite3.connect(db)
    con.execute("CREATE TABLE IF NOT EXISTS sessions (shooter TEXT, session TEXT, processed TEXT, n_holds INT, "
                "BZDI_mean REAL, summary_json TEXT, PRIMARY KEY (shooter, session))")
    con.execute("CREATE TABLE IF NOT EXISTS holds (shooter TEXT, session TEXT, hold INT, t_start REAL, BZDI REAL, "
                "hold_json TEXT, PRIMARY KEY (shooter, session, hold))")
    key = (summary["shooter"], summary["session"])
    con.execute("DELETE FROM sessions WHERE shooter=? AND session=?", key)
    con.execute("DELETE FROM holds WHERE shooter=? AND session=?", key)
    con.execute("INSERT INTO sessions VALUES (?,?,?,?,?,?)", (*key, summary["processed"], summary["n_holds"],
                summary["BZDI_mean"], json.dumps(summary, default=float)))
    for h, row in holds_df.iterrows():
        con.execute("INSERT INTO holds VALUES (?,?,?,?,?,?)", (*key, int(h), float(row["t_start"]), float(row["BZDI"]),
                    json.dumps({k: (v.item() if hasattr(v, "item") else v) for k, v in row.items()})))
    con.commit(); con.close()
