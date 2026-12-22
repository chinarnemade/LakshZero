# BodyZero Analytics app

FastAPI backend + React frontend on top of the existing `../bodyzero` pipeline (called in place, unchanged).

## Run it
Backend (http://localhost:8000, API docs at /docs):
```bash
cd backend && ./run.sh
```
Frontend (http://localhost:5173):
```bash
cd frontend && npm run dev
```
Sign-up and reset codes are emailed once `SMTP_*` is filled in `backend/.env` (see `.env.example`); until then they are printed in the backend's terminal.

## First-time setup (already done on this Mac)
1. PostgreSQL 18 (Homebrew) with a `bodyzero` user and database; credentials and a random `SECRET_KEY` in `backend/.env` (template: `.env.example`).
2. `cd backend && python3 -m venv .venv && ./.venv/bin/pip install -r requirements.txt`
3. `cd frontend && npm install`

## Admin
From `backend/`:
```bash
./.venv/bin/python admin.py import-results            # add new pipeline results as sessions (safe to re-run)
./.venv/bin/python admin.py make-coach EMAIL          # account sees every athlete
./.venv/bin/python admin.py link "Sayali" EMAIL        # give a pilot athlete a login
```
Athletes see only sessions of the athlete profile linked to their login; coaches see all.

## Analysing a new video
Session Analysis → drop a side-on .mp4/.mov → label → Upload and analyse. Videos are saved to `PIPELINE_VIDEOS_PATH`; results to `PIPELINE_RESULTS_PATH/<athlete>_<label>`. One analysis runs at a time (it uses most CPU cores); the upload is refused if it would leave under 2 GB free. A session's page plays its video only while the original file is still on this computer.

## Backups
`./backup.sh [folder]` writes a dated database dump (newest 14 kept) and mirrors the results folder (default `~/BodyZero-backups`). Keep backups on an encrypted disk.

## Deployment
See `DEPLOYMENT.md` (frontend on Vercel, backend on one server). Not before Lakshya's written permission.

## Privacy (Phase 7)
- **Audit log** (coaches: Privacy page): logins, session views, opened videos/files, runs, deleted videos, password changes and deleted accounts, with who and when. Repeat views within 10 minutes count once.
- **Videos older than 30 days** are listed on the Privacy page for a coach to delete by hand (nothing is deleted automatically). A session's own page has "Delete video". Results stay; re-runs work from the pose cache.
- Only videos inside `PIPELINE_VIDEOS_PATH` are ever deleted by the app.
- Consent is checked on paper by the team, not in the app.

## Tests
```bash
cd backend && ./.venv/bin/python -m pytest -q tests
```
