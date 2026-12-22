#!/bin/bash
# One-time setup: Python 3.11 virtual environment + MediaPipe pose model. Needs ffmpeg (brew install ffmpeg).
set -e
cd "$(dirname "$0")"
PY=$(command -v python3.11 || command -v python3.12 || command -v python3)
echo "Using $PY"
"$PY" -m venv .venv
./.venv/bin/pip install -q --upgrade pip
./.venv/bin/pip install -q -r requirements.txt
mkdir -p models
[ -f models/pose_landmarker_full.task ] || curl -sSfL -o models/pose_landmarker_full.task \
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task
command -v ffprobe >/dev/null || echo "WARNING: ffmpeg/ffprobe not found. Install with: brew install ffmpeg"
echo "Setup done."
