#!/bin/bash
# Starts the BodyZero front end. Then open http://127.0.0.1:8765 in your browser. Stop with Ctrl+C.
cd "$(dirname "$0")"
echo "BodyZero front end: http://127.0.0.1:8765  (Ctrl+C to stop)"
exec ./.venv/bin/python app.py
