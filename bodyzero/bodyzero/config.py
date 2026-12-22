"""All tunable numbers in one place. Every threshold here is a starting value to be calibrated on real data."""

# ---- timing
FS = 30.0                 # uniform resampling grid (Hz). Set 60 for 60 fps recordings.
CHUNK_S = 60.0            # pose cache chunk length (s of video). A crash loses at most one chunk.
DETECT_SCALE = 0.5        # frames are downscaled by this before MediaPipe (model input is 256 px anyway)

# ---- pose
VIS_MIN = 0.5             # landmarks below this visibility are treated as missing
LEG_VIS_MIN = 0.3         # knees/ankles/heels: MediaPipe under-reports visibility through shooting trousers
FOOT_WINDOW_S = 30.0      # feet stay planted: forward origin = rolling median of near-side ankle x over this window
FOOT_Y_PCTL = 90          # floor level = this percentile of near-ankle y over the whole session. MediaPipe's leg length
                          # wanders through trousers (Sayali 40 min: ankles drifted ~90 px up while the shoes never moved),
                          # and the error is always upward, so a high percentile finds the true floor.
MAX_GAP_S = 0.3           # gaps longer than this stay missing after resampling (not interpolated)

# ---- filters
BUTTER_FC = 4.0           # Butterworth low-pass cut-off (Hz), comparison baseline
KALMAN_Q = 20000.0       # process noise (px^2/s^3). Tuned so the 0.5-2 Hz sway band is kept (~95%) while >4 Hz jitter is removed, like the 4 Hz Butterworth
KALMAN_Q_LEGS = 20.0      # legs are planted while shooting: much heavier smoothing (only slow changes such as a
                          # stance re-set survive). With the body's setting, Sanket's heel still wobbled ~2 cm per frame.
KALMAN_R = 4.0            # measurement noise (px^2) at confidence 1.0; scaled by 1/conf^2

# ---- hold detection (units: % of body height)
STILL_WINDOW_S = 1.0      # rolling window for head motion
HOLD_LP_HZ = 1.0          # hold detection looks at head movement below this frequency (gross movement, not sway)
STILL_THR = None          # None = adaptive (STILL_PCTL percentile of head motion, clipped to STILL_CLIP)
STILL_PCTL = 50
STILL_CLIP = (0.15, 0.8)
STILL_EXIT = 1.6          # hysteresis: a hold ends only when motion exceeds STILL_EXIT x threshold
AIM_RADIUS = 2.0          # head must be within this distance of its usual aiming spot (% BH)
AIM_WINDOW_MIN = 10.0     # sessions >= 2 windows long get a separate aiming spot per window
AIM_Y_PCTL = 20           # aiming head height = this percentile of calm head heights (head drops onto the stock)
AIM_X = None              # force the aiming head-forward position (% BH) if auto-detection picks the wrong spot
AIM_Y = None              # force the aiming head height (% BH); read it off timeline.png
MIN_HOLD_S = 2.5          # shortest stretch that counts as a hold
MERGE_GAP_S = 0.5         # holds separated by less than this are merged
FEATURE_TAIL_S = 3.0      # posture features = median over the last N seconds of each hold

# ---- baseline / BZDI
BASELINE_AFTER_MIN = 3.0  # Body Zero = the first BASELINE_N holds after this minute. Sayali's holds 3-7 fell in her first
BASELINE_N = 5            # 90 s of warm-up and made the whole session look 'off'. Override with --baseline 10-14.
RESET_WINDOW_S = 60.0     # stance re-set = the near ankle's median position over 60 s after a moment differs from the
RESET_PCT = 1.4           # 60 s before by more than this % of body height. Tested on all pilot videos: Sayali's real
                          # re-set at 20 min = 1.76 %; the largest false peak (tracking noise, video-checked) = 1.08 %.
                          # A 30 s window let noise reach 1.44 % and flagged a re-set at 7:50 that the video disproves.
DRIFT_MIN_MIN = 10.0      # no drift verdict for sessions shorter than this, or with fewer holds: on the 3-min pilot
DRIFT_MIN_HOLDS = 12      # clips, 7 holds gave "drift 9x noise", which is meaningless
# head_y and shoulder_y joined on 2026-11-25: Sanket's head sank ~3 % BH (about 4.5 cm) below Body Zero over his
# full session while BZDI, built only from forward/back measures, stayed flat.
BZDI_FEATURES = ["head_x", "head_y", "shoulder_y", "trunk_lean", "hip_push", "sway_ap", "sway_v"]
# sigma floor per feature: a deviation smaller than tracking noise must not score high.
# Heights use the head_x floor: vertical landmark noise is about the same, and on the pilot sessions the Body Zero
# spread of head height was 0.25-0.76 % BH, so 0.3 only lifts the stillest session (Vaishnavi, 0.25).
# Replace with measured hold-jitter once the validation step is done.
SIGMA_FLOOR = {"head_x": 0.3, "head_y": 0.3, "shoulder_y": 0.3, "trunk_lean": 0.5, "hip_push": 0.3,
               "sway_ap": 0.05, "sway_v": 0.05}

# ---- camera drift check
DRIFT_EVERY_S = 10.0      # store a background thumbnail this often
DRIFT_WARN_PX = 8.0       # warn if the background moved more than this (full-res px)
CAM_RESP_MIN = 0.3        # ignore background matches below this confidence (see analysis.camera_drift)
CAM_MIN_OK = 0.3          # if fewer samples than this share are confident, say the camera could not be verified

# ---- MediaPipe landmark indices kept for analysis
NOSE, LEAR, REAR = 0, 7, 8
LSH, RSH, LEL, REL, LWR, RWR = 11, 12, 13, 14, 15, 16
LHIP, RHIP, LKN, RKN, LANK, RANK, LHEEL, RHEEL = 23, 24, 25, 26, 27, 28, 29, 30
LFOOT, RFOOT = 31, 32
KEEP = [NOSE, LEAR, REAR, LSH, RSH, LEL, REL, LWR, RWR, LHIP, RHIP, LKN, RKN, LANK, RANK, LHEEL, RHEEL, LFOOT, RFOOT]
# left/right pairs MediaPipe can mix up in a side view (the legs overlap): fixed by continuity in analysis.fix_swaps
PAIRS = [(LEAR, REAR), (LSH, RSH), (LEL, REL), (LWR, RWR), (LHIP, RHIP), (LKN, RKN), (LANK, RANK), (LHEEL, RHEEL), (LFOOT, RFOOT)]
LEGS = [LKN, RKN, LANK, RANK, LHEEL, RHEEL, LFOOT, RFOOT]   # planted during shooting: one-frame spikes are removed
SPIKE_WINDOW = 7          # frames (~0.23 s): a leg point far from the median of its 7-frame neighbourhood is a glitch...
SPIKE_MIN_PX = 6.0        # ...if it is also more than this far off. Real leg movement lasts longer than 3 frames.
