"""BodyZero Analytics — run the whole pipeline on one video.

    python -m bodyzero.run "Hasan session.mp4" --shooter Hasan --session 2026-11-20

Re-running the same command resumes pose extraction and only redoes the (fast) analysis,
so you can change thresholds in config.py or the flags below and re-run in seconds.
"""
import argparse, json, re, subprocess, sys, time, warnings
warnings.filterwarnings("ignore", category=RuntimeWarning)
from pathlib import Path
import numpy as np, pandas as pd
from . import config as C, pose, analysis as A, report as R, motion as M

HERE = Path(__file__).resolve().parent.parent


def audio_transients(video, sr=16000):
    """Optional: shot-like sounds after a 3 kHz high-pass. Includes neighbouring lanes, so it is only
    a cross-check, never used to define holds. ffmpeg filters while streaming; we keep one RMS value
    per 10 ms, so a 1-hour file needs ~1 MB instead of ~1 GB."""
    from scipy.signal import find_peaks
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-ac", "1", "-ar", str(sr),
                          "-af", "highpass=f=3000:poles=2,highpass=f=3000:poles=2", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(pcm, np.float32)
    blk = sr // 100
    env = np.sqrt((x[: len(x) // blk * blk].reshape(-1, blk).astype(np.float64) ** 2).mean(1))
    if not len(env):
        return pd.DataFrame(columns=["t", "level"])
    thr = max(np.median(env) + 12 * np.median(np.abs(env - np.median(env))), 0.25 * np.percentile(env, 99.99))
    pk, pr = find_peaks(env, height=thr, distance=40)     # 40 blocks = 0.4 s
    return pd.DataFrame(dict(t=np.round(pk / 100, 2), level=np.round(pr["peak_heights"], 4)))


SKELETON_FEATURES = ["head_x", "head_y", "trunk_lean", "hip_push"]
CM_FEATURES = [k for k in C.BZDI_FEATURES if k != "trunk_lean"]   # every BZDI distance (trunk lean is an angle)


def write_skeleton(out, tg, kf, D, W, H, facing, near, cm):
    """Frame-by-frame data for the app: cleaned positions of the KEEP points (image pixels) plus the body-frame
    posture values, on the even 30 Hz timeline. int16 (pixels x2, features x100, -32768 = missing): ~3 MB per 20 min."""
    xs = [(W - kf[(j, "x")]) if facing == "left" else kf[(j, "x")] for j in C.KEEP]   # back to the video's own coordinates
    cols = [v * 2 for j, x in zip(C.KEEP, xs) for v in (x, kf[(j, "y")])] + [D[f] * 100 for f in SKELETON_FEATURES]
    a = np.stack(cols, 1)
    a = np.where(np.isfinite(a), np.clip(np.round(a), -32767, 32767), -32768).astype("<i2")
    (out / "skeleton.bin").write_bytes(a.tobytes())
    (out / "skeleton.json").write_text(json.dumps(dict(
        fps=C.FS, t0=round(float(tg[0]), 4), frames=len(tg), point_ids=C.KEEP, xy_scale=2,
        features=SKELETON_FEATURES, feature_scale=100, missing=-32768, width=W, height=H, near_side=near,
        body_height_px=round(D["BH_px"], 1), cm_per_pct_body_height=round(cm, 4) if cm else None)))


def main(argv=None):
    p = argparse.ArgumentParser(description="BodyZero Analytics pipeline")
    p.add_argument("video")
    p.add_argument("--shooter", required=True)
    p.add_argument("--session", default=time.strftime("%Y-%m-%d"), help="label, e.g. the recording date")
    p.add_argument("--out", default=str(HERE / "results"))
    p.add_argument("--model", default=str(HERE / "models" / "pose_landmarker_full.task"))
    p.add_argument("--workers", type=int, default=None, help="parallel pose workers (default: CPU cores minus 2)")
    p.add_argument("--baseline", default=None, help="hold range for Body Zero, e.g. 3-7 (default from config)")
    p.add_argument("--start", type=float, default=None, help="ignore holds before this time (min), e.g. to skip warm-up")
    p.add_argument("--end", type=float, default=None, help="ignore holds after this time (min)")
    p.add_argument("--min-hold", type=float, default=None, help="minimum hold length in s (default 2.5)")
    p.add_argument("--still-thr", type=float, default=None, help="head-stillness threshold in %% body height (default adaptive)")
    p.add_argument("--aim-y", type=float, default=None, help="force aiming head height (%% BH); read it off timeline.png")
    p.add_argument("--aim-x", type=float, default=None, help="force aiming head-forward position (%% BH)")
    p.add_argument("--fps", type=float, default=None, help="analysis grid rate; use 60 for 60 fps videos")
    p.add_argument("--audio", action="store_true", help="also mark audio transients (optional cross-check)")
    p.add_argument("--frame-step", type=int, choices=[1, 2], default=1,
                   help="2 = track every 2nd frame: about twice as fast; everything measured is below 2 Hz")
    g = p.add_argument_group("athlete (stored with the results; only height changes the numbers)")
    g.add_argument("--height-cm", type=float, default=None, help="standing height; adds centimetre columns")
    g.add_argument("--sex", choices=["female", "male", "other", "unspecified"], default="unspecified")
    g.add_argument("--age", type=int, default=None)
    g.add_argument("--handedness", choices=["right", "left"], default=None)
    g.add_argument("--experience-years", type=float, default=None)
    g.add_argument("--session-type", default=None, help="e.g. training, match simulation")
    g.add_argument("--notes", default=None)
    a = p.parse_args(argv)
    for name in (a.shooter, a.session):                      # both become folder names
        if not re.fullmatch(r"[\w .-]{1,60}", name) or ".." in name:
            p.error(f"use letters, digits, spaces, '-', '_' or '.' in --shooter/--session (got {name!r})")
    if a.height_cm is not None and not 100 <= a.height_cm <= 230:
        p.error("--height-cm must be between 100 and 230")
    if a.fps:
        C.FS = a.fps
    if a.aim_y is not None: C.AIM_Y = a.aim_y
    if a.aim_x is not None: C.AIM_X = a.aim_x

    video = Path(a.video).expanduser().resolve()
    tag = f"{a.shooter}_{a.session}".replace(" ", "_")
    out = Path(a.out) / tag; out.mkdir(parents=True, exist_ok=True)
    log_f = open(out / "log.txt", "a")
    def log(msg):
        print(msg, flush=True); log_f.write(msg + "\n"); log_f.flush()
    log(f"=== {tag}  {time.ctime()}  video={video.name}")
    (out / "source.json").write_text(json.dumps({"video": str(video)}))   # the labelling page re-reads frames from it

    # stage 1: timing
    ingest = out / "ingest.json"                              # kept so re-runs work after the video is deleted
    if video.exists():
        info, timing = pose.video_info(video), pose.frame_timing(video)
        ingest.write_text(json.dumps(dict(info=info, timing=timing)))
    elif ingest.exists():
        info, timing = json.loads(ingest.read_text()).values()
    elif (out / "summary.json").exists():                     # sessions analysed before ingest.json existed
        old = json.loads((out / "summary.json").read_text())
        timing = old["frame_timing"]
        info = dict(width=0, height=0, duration=old["duration_min"] * 60, avg_fps=1000 / timing["median_gap_ms"])
        ingest.write_text(json.dumps(dict(info=info, timing=timing)))
    else:
        p.error(f"video not found: {video}")
    log(f"[ingest] {info['width']}x{info['height']}, {info['duration'] / 60:.1f} min, avg {info['avg_fps']:.2f} fps, "
        f"variable frame rate: {timing['variable_frame_rate']} (gap sd {timing['sd_gap_ms']} ms)")

    # stage 2: pose (cached, resumable)
    cache = pose.extract(video, out / "pose_cache", a.model, a.workers, log, a.frame_step, info)
    tracked = float(np.isfinite(cache["lm"][:, C.NOSE, 0]).mean())
    log(f"[pose] {len(cache['t'])} frames, person found in {100 * tracked:.1f}%")

    # stage 3: clean + normalise
    t, xy, vis, tg, facing, near = A.prepare(cache)
    raw, bw, kf = A.clean(t, xy, vis, tg)
    D = A.body_frame(kf, near); Draw = A.body_frame(raw, near); Dbw = A.body_frame(bw, near)
    log(f"[clean] facing {facing}, near side {near}, body height {D['BH_px']:.0f} px")

    # stage 4: holds
    holds, motion, thr, aim = A.detect_holds(D, a.still_thr, a.min_hold)
    if a.start is not None: holds = [h for h in holds if tg[h[0]] >= a.start * 60]
    if a.end is not None: holds = [h for h in holds if tg[h[0]] <= a.end * 60]
    log(f"[holds] {len(holds)} holds (stillness thr {thr:.3f} % BH, min {a.min_hold or C.MIN_HOLD_S}s)")
    if not holds:
        log("No holds found. Try --still-thr 0.6 or --min-hold 2, and check timeline.png"); return 1

    # stage 5-8
    df = A.hold_features(tg, D, holds)
    base = tuple(map(int, a.baseline.split("-"))) if a.baseline else None
    df, mu, sd, base_used = A.bzdi(df, base)
    cm = None
    if a.height_cm:
        # shortcut: ankle-to-shoulder = 0.779 x stature (Winter's average body proportions, about +-3 %),
        # upgrade: measure each shooter's ankle-to-shoulder height directly
        cm = 0.779 * a.height_cm / 100                       # centimetres per 1 % of body height
        for k in ["head_x", "head_y", "shoulder_y", "hip_push", "sway_ap", "sway_v", "path_speed"]:
            df[f"{k}_cm"] = df[k] * cm
        for k in CM_FEATURES:
            df[f"dev_{k}_cm"] = df[f"dev_{k}"] * cm
    # frame-to-frame layer: speeds from the Kalman velocity, judged against this session's measured noise floor
    in_hold = np.zeros(len(tg), bool)
    for h0, h1 in holds:
        in_hold[h0:h1] = True
    conf = {j: np.interp(tg, t, vis[:, j]) for j in M.points(near).values()}
    sp = M.speeds(kf, near, D["BH_px"])
    floor = M.noise_floor(raw, kf, conf, near, D["BH_px"], in_hold)
    df = df.join(M.hold_motion(tg, sp, floor, holds))
    df["change_from_prev_hold"] = M.hold_to_hold(df, sd, C.BZDI_FEATURES)
    if cm:
        for k in ["move_nose", "move_shoulder", "move_hip", "move_upper", "move_final", "move_stillest"]:
            df[f"{k}_cm_s"] = df[k] * cm
    k3 = max(1, len(df) // 3)
    x10 = df["t_start"].to_numpy() / 600
    okm = df["move_upper"].notna().to_numpy()
    motion_sum = dict(noise_floor=floor,
                  hold_frames_below_noise_pct=round(100 * float(np.nanmean(sp["nose"][in_hold] < floor["nose"]["p90"])), 1),
                  move_upper_first_third=round(float(df["move_upper"].iloc[:k3].median()), 3),
                  move_upper_last_third=round(float(df["move_upper"].iloc[-k3:].median()), 3),
                  move_upper_slope_per_10min=round(float(np.polyfit(x10[okm], df["move_upper"][okm], 1)[0]), 4) if okm.sum() >= C.DRIFT_MIN_HOLDS else None,
                  final_steadier_than_hold_pct=round(100 * float((df["move_final"] < df["move_nose"]).mean()), 1),
                  units="% body height per second" + (f" (x {cm:.3f} = cm/s)" if cm else ""))
    dr = A.drift(df)
    # re-sets before Body Zero are the shooter getting into position (Sanket's setup at 4:06), not drift
    resets = [r for r in A.stance_resets(tg, kf, near, D["BH_px"]) if r["t_s"] > df.loc[base_used[0], "t_start"]]
    for r in resets:
        log(f"[note] stance re-set at {r['t_s'] / 60:.1f} min (feet moved {r['shift_pct_bh']:+.1f} % BH) - check the video")
    blocks = None
    if info["duration"] >= 20 * 60:                          # rhythm per 10 minutes: hold count and length
        b = (df["t_start"] // 600).astype(int)
        blocks = [dict(start_min=int(k * 10), holds=int(len(g)), median_hold_s=round(float(g["dur_s"].median()), 1),
                       median_BZDI=round(float(g["BZDI"].median()), 2)) for k, g in df.groupby(b)]
    jit = A.filter_jitter(holds, {"raw": Draw, "butterworth": Dbw, "kalman_rts": D})
    cam = A.camera_drift(cache)
    cam_ok = float((cam["response"] >= C.CAM_RESP_MIN).mean()) if len(cam) else 0.0
    # an unverifiable check reports no shift: a few low-confidence samples once read as 328 px (Sayali)
    cam_max = float(np.nan_to_num(np.nanmax(np.hypot(cam["dx_px_persistent"], cam["dy_px_persistent"])))) if cam_ok >= C.CAM_MIN_OK else 0.0
    if cam_ok < C.CAM_MIN_OK:
        log("[note] camera steadiness could not be verified (background too uniform for the check)")
    elif cam_max > C.DRIFT_WARN_PX:
        log(f"[WARNING] camera/background moved up to {cam_max:.1f} px — see camera_drift.csv")

    # stage 9: outputs
    audio = audio_transients(video) if a.audio else None
    if audio is not None: audio.to_csv(out / "audio_transients.csv", index=False)
    else: (out / "audio_transients.csv").unlink(missing_ok=True)   # never show an old run's audio as this run's
    df.round(4).to_csv(out / "holds.csv")
    M.frames_table(tg, sp, floor, holds).to_csv(out / "frames.csv.gz", index=False)
    write_skeleton(out, tg, kf, D, cache["W"], cache["H"], facing, near, cm)
    cam.to_csv(out / "camera_drift.csv", index=False)
    athlete = dict(height_cm=a.height_cm, sex=a.sex, age=a.age, handedness=a.handedness,
                   experience_years=a.experience_years, session_type=a.session_type, notes=a.notes)
    summary = dict(shooter=a.shooter, session=a.session, athlete=athlete, frame_step=a.frame_step,
                   cm_per_pct_body_height=round(cm, 4) if cm else None, video=video.name, processed=time.strftime("%Y-%m-%d %H:%M"),
                   duration_min=round(info["duration"] / 60, 2), frame_timing=timing,
                   pose_tracked_pct=round(100 * tracked, 2), facing=facing, near_side=near,
                   body_height_px=round(D["BH_px"], 1), stillness_thr_pct_bh=round(thr, 3),
                   aiming_spot_by_window=aim[2],
                   n_holds=len(df), mean_hold_s=round(float(df["dur_s"].mean()), 2),
                   holds_per_min=round(len(df) / (info["duration"] / 60), 2),
                   baseline_holds=list(base_used),
                   baseline_values={k: round(float(v), 3) for k, v in mu.items()},
                   baseline_values_cm={k: round(float(mu[k]) * cm, 2) for k in CM_FEATURES} if cm else None,
                   baseline_sigma={k: round(float(v), 3) for k, v in sd.items()},
                   BZDI_mean=round(float(df["BZDI"].mean()), 3), BZDI_max=round(float(df["BZDI"].max()), 3),
                   drift={k: (round(v, 4) if np.isfinite(v) else None) for k, v in dr.items()},
                   head_jitter_in_holds_pct_bh={k: round(v, 4) for k, v in jit.items()},
                   camera_shift_max_px=round(cam_max, 2), camera_check_confident_share=round(cam_ok, 2),
                   stance_resets=resets, holds_by_10min=blocks, motion=motion_sum,
                   config=dict(FS=C.FS, VIS_MIN=C.VIS_MIN, MIN_HOLD_S=a.min_hold or C.MIN_HOLD_S,
                               AIM_RADIUS=C.AIM_RADIUS, FEATURE_TAIL_S=C.FEATURE_TAIL_S,
                               SIGMA_FLOOR=C.SIGMA_FLOOR, BZDI_FEATURES=C.BZDI_FEATURES))
    summary["summary_text"] = R.plain_summary(summary, df, cm)
    (out / "summary.json").write_text(json.dumps(summary, indent=2))
    title = f"{a.shooter} · {a.session}"
    R.timeline(out / "timeline.png", tg, D, motion, holds, thr, aim, audio, title, resets)
    R.bzdi_chart(out / "bzdi.png", df, base_used, title)
    R.trends_chart(out / "posture_trends.png", df, title)
    R.motion_chart(out / "stillness.png", df, cm, title)
    b0 = holds[base_used[0] - 1:base_used[1]]
    P0 = R.skeleton_pose(kf, D["BH_px"], near, b0[len(b0) // 2][0], b0[len(b0) // 2][1])
    P1 = R.skeleton_pose(kf, D["BH_px"], near, *holds[-1])
    R.skeleton_overlay(out / "skeleton_overlay.png", P0, P1, f"baseline (hold {base_used[0] + len(b0) // 2})",
                       f"last hold ({len(holds)})", near, title)
    R.minute_overlays(out / "minutes", out / "minutes_sheet.png", tg, kf, D["BH_px"], near, holds, cm, title)
    R.save_sqlite(Path(a.out) / "bodyzero.sqlite", summary, df)

    log(f"[done] {len(df)} holds, BZDI mean {summary['BZDI_mean']}, "
        f"slope {summary['drift']['BZDI_slope_per_10min']} per 10 min -> {out}")
    return 0



if __name__ == "__main__":
    sys.exit(main())
