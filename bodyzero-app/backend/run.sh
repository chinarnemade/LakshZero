#!/bin/bash
# Start the BodyZero API on http://localhost:8000 (docs at /docs). Applies any pending database migrations first.
cd "$(dirname "$0")"
./.venv/bin/alembic upgrade head && exec ./.venv/bin/uvicorn main:app --reload --port 8000
