#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/bodyzero-app/backend"
FRONTEND="$ROOT/bodyzero-app/frontend"
PYTHON="$BACKEND/.venv/bin/python"

if [[ ! -x "$PYTHON" ]]; then
    echo "Backend environment missing. Run ./setup.sh first."
    exit 1
fi

echo "Applying database migrations..."
(cd "$BACKEND" && "$PYTHON" -m alembic upgrade head)

echo "Starting BodyZero backend..."
(
    cd "$BACKEND"
    exec "$PYTHON" -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
) &
BACKEND_PID=$!

echo "Starting BodyZero frontend..."
(
    cd "$FRONTEND"
    exec npm run dev -- --host 127.0.0.1
) &
FRONTEND_PID=$!

cleanup() {
    echo "Stopping BodyZero..."
    kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo
echo "Frontend: http://localhost:5173"
echo "Backend:  http://localhost:8000"
echo "API docs: http://localhost:8000/docs"
echo "Press Ctrl+C to stop both services."

wait
