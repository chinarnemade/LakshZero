# Deployment (do not start before Lakshya's written permission)

The pilot protocol forbids putting footage, derived data or athlete identities online without Lakshya Shooting Club's explicit written permission. Until that letter exists, the app runs only on this Mac.

## The plan
| Part | Where | Why |
|---|---|---|
| Frontend (the React pages) | **Vercel**, at `<name>.vercel.app` (free) | Static files only. Vercel never holds athlete data: the browser talks to the API directly. |
| Backend (FastAPI + pipeline + Postgres) | **One server**: DigitalOcean, Bangalore, Ubuntu 24.04, 4 vCPU / 8 GB / 100 GB (about $48/month; the GitHub Student Pack gives $200 credit) | The analysis needs several cores, gigabytes of disk and minutes per video; uploads can be 3 GB. Vercel's functions allow about 4.5 MB per request and short time limits, so the backend can't run there. |
| API address | `https://<name>-api.duckdns.org` (free) or a subdomain of your own domain | The API must be on HTTPS, which needs a hostname. Caddy gets the certificate automatically. |

## Before deploying
- [ ] Written permission from Lakshya Shooting Club, saying what may go online (the app? results? videos?). Keep a copy with the project.
- [ ] Code mentions pilot athletes' first names (tests, comments, the roadmap). Remove them, or keep any GitHub repo **private** and check with Dr. Kadu. The Vercel CLI step below uploads only `frontend/`.

## 1. Server (backend)
1. Create the server. Allow only SSH (key login, no password) and ports 80/443: `ufw allow OpenSSH; ufw allow 80,443/tcp; ufw enable`.
2. Install: `apt install postgresql python3-venv caddy rsync`. Copy `bodyzero/` (code and `models/`, no videos or results unless the permission covers them) and `bodyzero-app/backend/`.
3. Create the venvs as in `bodyzero-app/README.md`. Create the database user with a **new** password.
4. Write `backend/.env` from `bodyzero-app/.env.example` (`chmod 600`):
   - a **new** `SECRET_KEY`
   - `DATABASE_URL` with the new password
   - `FRONTEND_URL=https://<name>.vercel.app` (the only origin the API accepts)
   - `SMTP_*`, so codes are emailed and never printed in server logs
   - `PIPELINE_RESULTS_PATH` / `PIPELINE_VIDEOS_PATH` on the server's private disk
5. `cd backend && ./.venv/bin/alembic upgrade head`
6. Service `/etc/systemd/system/bodyzero.service`. **One worker**: the one-analysis-at-a-time check and the login limits live in memory.
   ```ini
   [Service]
   User=bodyzero
   WorkingDirectory=/srv/bodyzero-app/backend
   ExecStart=/srv/bodyzero-app/backend/.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1 --proxy-headers --forwarded-allow-ips 127.0.0.1
   Restart=always
   [Install]
   WantedBy=multi-user.target
   ```
   `--proxy-headers` makes the login limit see each user's address instead of Caddy's.
7. `/etc/caddy/Caddyfile`. Caddy has no upload size limit by default, which the 3 GB videos need:
   ```
   <name>-api.duckdns.org {
       reverse_proxy 127.0.0.1:8000
   }
   ```
8. Backups: `crontab -e` → `30 2 * * * /srv/bodyzero-app/backup.sh /srv/backups`. Copy `/srv/backups` off the server weekly to an encrypted disk.

## 2. Vercel (frontend)
1. In `frontend/vercel.json`, replace the three `API_HOST_CHANGE_ME` with the API hostname (the security policy only lets the pages talk to that host).
2. `cd frontend && npx vercel` (log in with your own account), then in the Vercel project settings add the environment variable `VITE_API_URL=https://<name>-api.duckdns.org`, then `npx vercel --prod`.
3. Vercel's Hobby plan is for non-commercial use, which a student project is.

## 3. After deploying
- [ ] `admin.py make-coach EMAIL` for the coaches; check the Privacy page records views.
- [ ] Sign up a test athlete, run a short clip, then delete the test account.
- [ ] Updates: copy the new backend code, `systemctl restart bodyzero`; for the frontend, `npx vercel --prod`.
