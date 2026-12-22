
"""Stages 1-2: ingest + pose extraction with a resumable, chunked cache.

Cross-platform multiprocessing:
- Uses the spawn start method on Windows, Linux and macOS.
- Each worker initializes its own MediaPipe PoseLandmarker.
- Worker count can be configured using BODYZERO_WORKERS.
- Existing chunk cache and analysis behaviour are preserved.
"""

import os
import time
import subprocess
import json
import atexit
from pathlib import Path
import multiprocessing as mp

import numpy as np
import cv2

from . import config as C


_landmarker = None


def video_info(path):
    out = subprocess.run(
        [
            "ffprobe", "-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=width,height,avg_frame_rate,duration",
            "-of", "json", str(path)
        ],
        capture_output=True,
        text=True,
        check=True
    ).stdout

    s = json.loads(out)["streams"][0]
    num, den = map(float, s["avg_frame_rate"].split("/"))

    return dict(
        width=int(s["width"]),
        height=int(s["height"]),
        duration=float(s["duration"]),
        avg_fps=num / den if den else None
    )


def frame_timing(path):
    """Frame-gap statistics from container timestamps."""
    out = subprocess.run(
        [
            "ffprobe", "-v", "error", "-select_streams", "v:0",
            "-show_entries", "packet=pts_time",
            "-of", "csv=p=0", str(path)
        ],
        capture_output=True,
        text=True,
        check=True
    ).stdout

    t = np.sort(
        np.array([float(x) for x in out.split() if x and x != "N/A"])
    )

    d = np.diff(t) * 1000
    nominal = np.median(d)

    return dict(
        frames=int(len(t)),
        median_gap_ms=round(float(nominal), 3),
        sd_gap_ms=round(float(d.std()), 3),
        min_gap_ms=round(float(d.min()), 2),
        max_gap_ms=round(float(d.max()), 2),
        pct_gaps_off_by_20pct=round(
            100 * float((np.abs(d - nominal) > 0.2 * nominal).mean()), 1
        ),
        variable_frame_rate=bool(d.std() > 0.05 * nominal)
    )


def _close_landmarker():
    """Safely close the MediaPipe model inside a worker."""
    global _landmarker

    if _landmarker is not None:
        try:
            _landmarker.close()
        except Exception:
            pass
        finally:
            _landmarker = None


def _init(model_path, silence=True):
    """Initialize one MediaPipe model per worker process."""
    global _landmarker

    # Prevent each worker from creating its own OpenCV thread pool.
    cv2.setNumThreads(1)

    os.environ["GLOG_minloglevel"] = "2"
    os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"

    if silence:
        devnull = os.open(os.devnull, os.O_WRONLY)
        os.dup2(devnull, 2)
        os.close(devnull)

    from mediapipe.tasks import python as mpt
    from mediapipe.tasks.python import vision

    opts = vision.PoseLandmarkerOptions(
        base_options=mpt.BaseOptions(
            model_asset_path=str(model_path)
        ),
        running_mode=vision.RunningMode.IMAGE,
        num_poses=1,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5
    )

    _landmarker = vision.PoseLandmarker.create_from_options(opts)

    # Close the model when this worker exits.
    atexit.register(_close_landmarker)


def _do_chunk(args):
    """Process one video chunk. Runs inside a worker process."""
    import mediapipe as mp

    video, k, cache_dir, step = args

    if _landmarker is None:
        raise RuntimeError(
            "MediaPipe landmarker was not initialized in this worker."
        )

    t0s = k * C.CHUNK_S
    t1s = (k + 1) * C.CHUNK_S

    out = Path(cache_dir) / f"chunk_{k:04d}.npz"

    cap = cv2.VideoCapture(str(video))

    if not cap.isOpened():
        raise RuntimeError(f"Could not open video: {video}")

    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    if t0s > 0:
        cap.set(
            cv2.CAP_PROP_POS_MSEC,
            max(0.0, t0s - 2.0) * 1000
        )

    ts, P, thumbs = [], [], []
    next_thumb = t0s

    w2 = int(W * C.DETECT_SCALE)
    h2 = int(H * C.DETECT_SCALE)

    n = 0

    try:
        while True:
            ok, fr = cap.read()

            if not ok:
                break

            t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0

            if t < t0s:
                continue

            if t >= t1s:
                break

            n += 1

            if (n - 1) % step:
                continue

            small = cv2.resize(
                fr,
                (w2, h2),
                interpolation=cv2.INTER_AREA
            )

            r = _landmarker.detect(
                mp.Image(
                    image_format=mp.ImageFormat.SRGB,
                    data=cv2.cvtColor(
                        small,
                        cv2.COLOR_BGR2RGB
                    )
                )
            )

            a = np.full((33, 5), np.nan, np.float32)

            if r.pose_landmarks:
                for j, p in enumerate(r.pose_landmarks[0]):
                    a[j] = (
                        p.x * W,
                        p.y * H,
                        p.z * W,
                        p.visibility,
                        p.presence
                    )

            ts.append(t)
            P.append(a)

            if t >= next_thumb and r.pose_landmarks:
                g = cv2.resize(
                    cv2.cvtColor(fr, cv2.COLOR_BGR2GRAY),
                    (W // 4, H // 4)
                )[: H // 16]

                xs = a[:, 0][np.isfinite(a[:, 0])]

                if len(xs):
                    g[
                        :,
                        max(0, int(xs.min()) - 40):
                        int(xs.max()) + 40
                    ] = 0

                thumbs.append((t, g))
                next_thumb += C.DRIFT_EVERY_S

    finally:
        cap.release()

    tmp = out.with_suffix(".tmp.npz")

    np.savez_compressed(
        tmp,
        t=np.array(ts),
        lm=np.stack(P) if P else np.zeros(
            (0, 33, 5), np.float32
        ),
        thumb_t=np.array([x[0] for x in thumbs]),
        thumbs=np.stack([x[1] for x in thumbs])
        if thumbs else np.zeros(
            (0, H // 16, W // 4), np.uint8
        ),
        W=W,
        H=H
    )

    os.replace(tmp, out)

    return k, len(ts)


def _worker_count(requested, pending):
    """Choose a safe worker count consistently across operating systems."""

    if not pending:
        return 0

    cpu_count = os.cpu_count() or 4

    if requested is not None:
        count = int(requested)
    else:
        env_value = os.environ.get("BODYZERO_WORKERS")

        if env_value:
            count = int(env_value)
        else:
            # Conservative default. Increase after benchmarking.
            count = min(6, max(1, cpu_count - 2))

    if count < 1:
        raise ValueError("Worker count must be at least 1.")

    return min(count, len(pending), cpu_count)


def extract(
    video,
    cache_dir,
    model_path,
    workers=None,
    log=print,
    step=1,
    info=None
):
    cache_dir = Path(cache_dir)
    cache_dir.mkdir(parents=True, exist_ok=True)

    video = Path(video)
    model_path = Path(model_path)

    if not video.exists():
        n = len(list(cache_dir.glob("chunk_*.npz")))

        if not n or n < int(np.ceil(info["duration"] / C.CHUNK_S)):
            raise SystemExit(
                f"Video not found and its pose data is incomplete: {video}"
            )

        log(
            f"[pose] video not on this computer; "
            f"using the {n} saved minutes of pose data"
        )

        return load_cache(cache_dir, n)

    if not model_path.exists():
        raise FileNotFoundError(
            f"MediaPipe model not found: {model_path}"
        )

    info = info or video_info(video)

    # Prevent accidental reuse of a cache belonging to another video.
    stamp = cache_dir / "video.json"

    me = dict(
        name=video.name,
        bytes=video.stat().st_size,
        chunk_s=C.CHUNK_S,
        scale=C.DETECT_SCALE
    )

    if step != 1:
        me["frame_step"] = step

    if stamp.exists() and json.loads(stamp.read_text()) != me:
        raise SystemExit(
            f"{cache_dir} holds pose data from a different video or settings "
            f"({json.loads(stamp.read_text())['name']}). "
            "Use another --session name, or delete that folder."
        )

    stamp.write_text(json.dumps(me))

    n_chunks = int(np.ceil(info["duration"] / C.CHUNK_S))

    todo = [
        k for k in range(n_chunks)
        if not (cache_dir / f"chunk_{k:04d}.npz").exists()
    ]

    worker_count = _worker_count(workers, todo)

    log(
        f"[pose] {n_chunks} chunks of {C.CHUNK_S:.0f}s, "
        f"{n_chunks - len(todo)} cached, "
        f"{len(todo)} to do, "
        f"{worker_count} workers"
    )

    t0 = time.time()

    if todo:
        # Explicit spawn context on EVERY operating system.
        # This avoids relying on different OS multiprocessing defaults.
        ctx = mp.get_context("spawn")

        tasks = [
            (str(video), k, str(cache_dir), step)
            for k in todo
        ]

        with ctx.Pool(
            processes=worker_count,
            initializer=_init,
            initargs=(str(model_path),),
            maxtasksperchild=None
        ) as pool:

            for i, (k, nf) in enumerate(
                pool.imap_unordered(_do_chunk, tasks),
                1
            ):
                elapsed = time.time() - t0
                remaining = (
                    elapsed / i * (len(todo) - i) / 60
                    if i else 0
                )

                log(
                    f"[pose] chunk {k + 1}/{n_chunks} done "
                    f"({nf} frames) | "
                    f"{i}/{len(todo)} | "
                    f"elapsed {elapsed / 60:.1f} min, "
                    f"~{remaining:.1f} min left"
                )

    return load_cache(cache_dir, n_chunks)


def load_cache(cache_dir, n_chunks):
    parts = [
        np.load(Path(cache_dir) / f"chunk_{k:04d}.npz")
        for k in range(n_chunks)
    ]

    t = np.concatenate([p["t"] for p in parts])
    lm = np.concatenate([p["lm"] for p in parts])

    o = np.argsort(t, kind="stable")
    t, lm = t[o], lm[o]

    keep = np.concatenate([
        [True],
        np.diff(t) > 1e-6
    ])

    tt = np.concatenate([p["thumb_t"] for p in parts])

    th = (
        np.concatenate([
            p["thumbs"] for p in parts if len(p["thumbs"])
        ])
        if len(tt) else None
    )

    return dict(
        t=t[keep],
        lm=lm[keep],
        W=int(parts[0]["W"]),
        H=int(parts[0]["H"]),
        thumb_t=tt,
        thumbs=th
    )
