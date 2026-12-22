#!/bin/bash
# Usage: ./bodyzero.sh "path/to/video.mp4" --shooter Hasan --session 2026-11-20 [more options]
# The video path can be relative to where you run this from, or a full path.
if [ $# -ge 1 ] && [ "${1#-}" = "$1" ]; then
  if [ -f "$1" ]; then
    V="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
  else   # a deleted video can still be re-analysed from its saved pose data; run.py says if it can't
    echo "Note: video not found at $1 - re-analysing from saved pose data if this session has it."
    echo "      (A path starting with / is from the top of the disk; use videos/NAME.mp4 inside the bodyzero folder.)"
    case "$1" in /*) V="$1" ;; *) V="$PWD/$1" ;; esac
  fi
  shift; set -- "$V" "$@"
fi
cd "$(dirname "$0")"
exec ./.venv/bin/python -m bodyzero.run "$@"
