# BodyZero Analytics: working rules

Use the ponytail "lazy senior dev" style for new code: the simplest thing that works, the standard library first, and no abstractions nobody asked for.

The exception is the pipeline's checks and safeguards in `bodyzero/`. Keep them, and don't "simplify" them away. They include:
- Resampling to a uniform time grid, because phone video has a variable frame rate.
- The confidence gates (legs use a lower gate than the upper body).
- The fixed per-session floor level (MediaPipe's leg length drifts through trousers).
- The sigma floor in BZDI.
- Recomputing the aiming spot per window.
- The camera-shift check.
- The resumable, atomic pose-cache chunks.
- Path and input validation.
- The stance re-set flag and the minimum length for a drift verdict.
- Background-only thumbnails: no stored frame may contain a face (pilot protocol).
- The comments explaining why each threshold is set the way it is.

Each of these guards against a real failure seen on the pilot videos, or one that would hide fatigue drift.

New safeguards follow the same rule as other code: add one only when it prevents a real, observed failure mode, and keep it short.
