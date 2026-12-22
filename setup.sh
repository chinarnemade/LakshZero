#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/bodyzero-app/backend"
FRONTEND="$ROOT/bodyzero-app/frontend"
MODEL="$ROOT/bodyzero/models/pose_landmarker_full.task"
VENV="$BACKEND/.venv"

echo "===================================="
echo "       BODYZERO ANALYTICS SETUP"
echo "===================================="

# Require Python 3.11
PYTHON=""
for candidate in python3.11 python3; do
    if command -v "$candidate" >/dev/null 2>&1; then
        if "$candidate" -c 'import sys; raise SystemExit(sys.version_info[:2] != (3, 11))'; then
            PYTHON="$candidate"
            break
        fi
    fi
done

if [[ -z "$PYTHON" ]]; then
    echo "Python 3.11 is required."
    exit 1
fi

command -v npm >/dev/null 2>&1 || {
    echo "Node.js and npm are required."
    exit 1
}

# Reuse the existing backend environment when present.
if [[ ! -x "$VENV/bin/python" ]]; then
    echo "Creating backend Python environment..."
    "$PYTHON" -m venv "$VENV"
    "$VENV/bin/python" -m pip install --upgrade pip
    "$VENV/bin/python" -m pip install -r "$BACKEND/requirements.txt"
else
    echo "Existing backend environment found; leaving it untouched."
fi

# Install frontend packages into the existing frontend.
if [[ ! -d "$FRONTEND/node_modules" ]]; then
    echo "Installing frontend dependencies..."
    (cd "$FRONTEND" && npm ci)
else
    echo "Frontend dependencies already exist."
fi

# Download the model only if missing.
if [[ ! -f "$MODEL" ]]; then
    echo "Downloading MediaPipe pose model..."
    mkdir -p "$(dirname "$MODEL")"
    curl -fL \
      "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task" \
      -o "$MODEL"
else
    echo "MediaPipe pose model already exists."
fi

# Create local configuration without overwriting existing credentials.
if [[ ! -f "$BACKEND/.env" ]]; then
    cp "$BACKEND/.env.example" "$BACKEND/.env"
    SECRET="$("$VENV/bin/python" -c 'import secrets; print(secrets.token_urlsafe(48))')"
    if [[ "$(uname)" == "Darwin" ]]; then
        sed -i '' "s|REPLACE_WITH_A_RANDOM_SECRET_KEY_AT_LEAST_32_CHARACTERS|$SECRET|" "$BACKEND/.env"
    else
        sed -i "s|REPLACE_WITH_A_RANDOM_SECRET_KEY_AT_LEAST_32_CHARACTERS|$SECRET|" "$BACKEND/.env"
    fi
    echo "Created backend/.env. Configure DATABASE_URL for your PostgreSQL database."
else
    echo "Existing backend/.env found; leaving it untouched."
fi

echo
echo "SETUP FINISHED"
echo "Ensure PostgreSQL is installed, running, and has a bodyzero database."
