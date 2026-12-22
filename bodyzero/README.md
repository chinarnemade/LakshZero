# BodyZero Analytics: pipeline

You give it a side-profile video of one shooter, and it measures how far each aiming hold's posture moves away from that shooter's own baseline over the session. The deviation is reported as BZDI (Body Zero Deviation Index), together with each change in real units.

## 1. One-time setup (Mac)

```bash
brew install ffmpeg          # skip if already installed
cd path/to/bodyzero
./setup.sh                   # makes .venv, installs MediaPipe etc., downloads the pose model (~9 MB)
```

## 2. Easiest: the front end

```bash
cd "/Users/shreyakhanvilkar/Downloads/Major Project/bodyzero"
./frontend.sh
```

Open http://127.0.0.1:8765 in your browser. It has three pages:
- **Analyse.** Drop a video on the page (it is copied into `videos/`; re-uploading the same file is skipped). Pick a saved athlete or enter a new one, then press **Analyse**. Progress shows on the page, and you can cancel a run; finished minutes stay saved. Results appear as a plain-language summary plus the charts.
- **Sessions.** Every analysed session, with its drift verdict and flags (stance re-sets, camera movement). Pick an athlete to compare their Body Zero and BZDI across sessions, or **Open** any session.
- **Label frames.** Hand-label 20 frames per session for validation (see section 3a).

Only this computer can open the page. Stop the server with Ctrl+C in the terminal.

| Field | Used for |
|---|---|
| Name, session label | The results folder name (`results/<name>_<session>/`) |
| Height (cm) | Adds centimetre versions of head position, hip push and sway (columns ending in `_cm`) |
| Sex, age, shooting hand, years shooting, session type, notes | Stored with the results to compare athletes later. They don't change any numbers. |
| Speed | Every frame (default), or every 2nd frame, which is about twice as fast |
| Skip warm-up, Body Zero holds | The same as `--start` and `--baseline` below |

Athletes are remembered after their first run, so next time you only pick the name.

## 3a. Hand-labelling (ground truth for the accuracy claim)

On the **Label frames** page, choose a session. The tool shows 20 frames from it: 14 inside holds, 6 outside, spread over the whole session. For each frame, click five points on the side nearest the camera: nose, shoulder, hip, knee and ankle. Press **Not visible** for any point you can't place within about 2 cm; a wrong click is worse than none. Hover over the frame to magnify it. Keys 1–5 pick a point, V marks it not visible, and Enter saves and moves on.

**Score labelled frames** compares your clicks with each method:
- raw MediaPipe
- Butterworth
- the pipeline's Kalman filter
- for the ankle, the pipeline's fixed-floor foot position

It reports the mean error in pixels and % of body height. Clicks are saved in `results/<session>/labels/labels.json`, and scores in `score.csv`.

**Aim for about 100 labelled frames in total:**
- every shooter
- the long session, which covers late frames when the jacket sits differently

**Better with two people:**
- one labels, one checks
- or both label the same 10 frames, which measures how precise human labels are

Labelling needs the original video on this computer, so it works for sessions whose video hasn't moved.

## 3. Or run one video from the terminal

```bash
./bodyzero.sh "/path/to/Hasan 1hr.mp4" --shooter Hasan --session 2026-11-20
```

Run one video at a time. Each run already uses all but 2 of your CPU cores (6 on this Mac). Measured, pose tracking runs at about 48 frames per second, so:

| Video length | Time |
|---|---|
| 3 min | about 2.5 min |
| 40 min | about 25 min (estimate) |
| 60 min | about 38 min (estimate) |

- **Interrupted runs resume.** Pose results are saved one minute of video at a time in `results/<shooter>_<session>/pose_cache/`. If you run the same command again, it skips the minutes that are already done.
- **One video per session name.** If you point an existing `--shooter`/`--session` name at a different video, the run stops instead of mixing the two. Use a new `--session` name, or delete that results folder.
- **Re-runs are fast.** Once pose extraction has finished, running the command again only redoes the analysis, which takes under a minute (about 20 s for an hour of video). So you can change a setting and re-run as often as you like.
- **Laptop care.** Keep the lid open and the charger connected for 1-hour videos. `--workers 4` is gentler on the Mac but about 20% slower.
- **Self-check.** After changing any code, run `./.venv/bin/python test_pipeline.py`. It should print `all checks passed`.

### Useful options

| Option | Use it when |
|---|---|
| `--baseline 10-14` | You want Body Zero from specific holds. The default is the first 5 holds after minute 3, which skips the warm-up. |
| `--start 5 --end 55` | You only want holds between minute 5 and minute 55. |
| `--aim-y 108` | Holds are detected while the shooter is upright rather than aiming. Read the aiming head height off `timeline.png` (2nd panel). |
| `--min-hold 2` / `--still-thr 0.5` | Too few holds are found. |
| `--fps 60` | The video was recorded at 60 fps. |
| `--audio` | You want shot-like sounds marked on the timeline. These include neighbouring lanes, so use them only as a cross-check. |
| `--frame-step 2` | You want results about twice as fast. It tracks every 2nd frame (15 per second), which is still plenty for sway and breathing (2 Hz and slower). |
| `--height-cm 162` | You want centimetres as well as % of body height. It assumes ankle-to-shoulder is 77.9% of standing height (average body proportions, about ±3%). |
| `--sex`, `--age`, `--handedness`, `--experience-years`, `--session-type`, `--notes` | You want athlete details stored in `summary.json` and the database. They don't change any numbers. |

Every other threshold is in `bodyzero/config.py`, with a comment explaining each one.

An example of the full output, from Sanket's 3-minute pilot clip, is in `example_output/`.

## 4. What to send back

The run writes `results/<shooter>_<session>/`. Send these files:

| File | What it is |
|---|---|
| `summary.json` | Session numbers: frame timing, tracking %, holds (and per 10 min), baseline values, BZDI mean, drift, stance re-sets, filter jitter, camera shift, plus `summary_text` in plain words |
| `holds.csv` | One row per hold: time, duration, posture features, sway, z-scores, BZDI |
| `timeline.png` | Head position, head height, trunk lean and head motion over the whole session, with detected holds shaded. **Check this first**: the shaded holds should sit on the aiming stretches. |
| `bzdi.png` | BZDI per hold, with the baseline holds and a trend line |
| `posture_trends.png` | Trunk lean, hip push, head position, hold length and sway per hold |
| `skeleton_overlay.png` | Baseline posture against the last hold |
| `stillness.png` | Frame-to-frame layer per hold: upper-body movement above tracking noise, the final 1.5 s before the hold ends, and change from the previous hold |
| `frames.csv.gz` | One row per frame (30 per second): smoothed speed of nose, shoulder and hip, and whether each is above the noise floor |
| `camera_drift.csv` | How far the background moved. A shift above 8 px means the phone was knocked, and posture numbers after that point are suspect. |
| `log.txt` | Run log |

Don't send `pose_cache/`, because it is large. Keep it, though, since re-running the analysis depends on it.
`results/bodyzero.sqlite` collects every session you run, so sessions from different days can be compared later.

## 5. What the pipeline does

1. **Ingest.** Reads the real frame timestamps. Phone video has a variable frame rate: on the pilot clips, about a quarter of frame gaps are more than 20% off 33.3 ms. So everything is resampled onto an even 30 Hz grid.
2. **Pose.** Runs MediaPipe Pose Landmarker (full model) on every frame, with no temporal smoothing, and keeps all 33 landmarks with their confidence.
3. **Clean and normalise.**
   - **Confidence gate.** Upper-body landmarks below 0.5 confidence are dropped, and legs below 0.3. MediaPipe under-reports leg confidence through shooting trousers.
   - **Filtering.** Three versions are produced: raw, Butterworth 4 Hz, and a Kalman filter with RTS smoother where each frame is weighted by its confidence. The Kalman version is used for analysis. Its setting keeps about 95% of the 0.5–2 Hz sway band and removes jitter above 4 Hz.
   - **Body frame.** Positions are measured from the feet. The forward position is the near ankle's 30 s rolling median. The floor level is one value per session, because MediaPipe's leg length drifts through trousers. Units are % of body height (ankle to shoulder).
   - **Stance re-sets.** A step of more than 1.4% of body height in the near ankle's 60-second median is flagged on the timeline and in the summary. Numbers before and after a re-set aren't directly comparable.
4. **Hold detection.** A hold needs all three:
   - **Still head.** The head is still, judged on movement below 1 Hz so normal sway does not break a hold. The threshold adapts to each video and uses hysteresis.
   - **Aiming position.** The head is at the aiming position: lowered and turned onto the stock. Shooters are also still with the head upright while settling, so the aiming level is the low cluster of calm head heights.
   - **Length.** The hold lasts at least 2.5 s.
5. **Per-hold features.** Posture is the median over the last 3 s of each hold:
   - **Posture:** head forward of the feet, head height, trunk lean, hip push. Knee angle is kept in the CSV only, because it drifts through trousers.
   - **Sway** over the whole hold: forward/back, vertical, path speed, breathing band (0.1–0.5 Hz) and sway band (0.5–2 Hz).
   - **Rifle proxy (wrist):** recorded but low-trust, and kept out of BZDI.
6. **Baseline.** The median of the first 5 holds after minute 3 (warm-up skipped), or the holds you set with `--baseline`.
7. **BZDI.** The root-mean-square of the z-scores of head forward, trunk lean, hip push, forward/back sway and vertical sway. Sigma has a floor, so changes smaller than tracking noise can't score high.
8. **Drift.** The BZDI slope per 10 min, the first third against the last third, and `drift_vs_noise`, which is the session change divided by hold-to-hold scatter. A value of about 2 or more suggests real drift. No verdict is given for sessions under 10 minutes or with fewer than 12 holds.
9. **Frame to frame.** Each point's speed comes from the Kalman filter's velocity, which uses frames on both sides. A noise floor is measured per session: the speed a perfectly still point would show with that session's tracking noise. In the pilot data, about 60% of hold frames sit below it, so single frames can't show real movement. Per hold, the noise is removed statistically (squared speeds add), giving:
   - real movement of the nose, shoulder and hip
   - movement in the final 1.5 s (when the shot is released)
   - the stillest 1 s and how long before the hold's end it came
   - the exit jolt (peak speed just after the hold, as a multiple of the floor)
   - the change from the previous hold

   None of these enter BZDI.
9. **Outputs.** The files listed above, plus the SQLite log.

## 6. Known limits (pilot version)

- **Not yet tuned on long sessions.** Thresholds were tuned on 3-minute clips. The 1-hour runs are what will calibrate them, so check `timeline.png` on each run.
- **Single camera.** One side camera can't see sway along the line of fire. That needs the rear camera.
- **No tremor.** 30 fps can't measure tremor (8–12 Hz).
- **Smoothing isn't validated against ground truth yet.** "Kalman beats raw" here means only *less jitter*. Proving it is more *accurate* needs the hand-labelled frames.
- **One person per video.** If someone else walks in front of the camera, MediaPipe may track them instead. Those stretches usually fail the hold rules, but check the timeline.
- **Privacy.** Per the pilot protocol, raw videos and `pose_cache/` stay on the password-protected drive. The charts and CSVs contain no images of the athletes.
