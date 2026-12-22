# BodyZero Analytics: application roadmap

Written 24 Nov 2026, after reviewing the Antigravity session, its build plan, your two design images, and everything in `Major Project/`.

## 1. Where things stand

| Piece | Location | State |
|---|---|---|
| Analysis pipeline | `bodyzero/bodyzero/` | **Working and tested.** Pose → cleaning (swap fix, leg despike, Kalman) → holds → features → Body Zero → BZDI → drift → frame-to-frame motion → charts, per-minute overlays, SQLite. Self-tests pass. |
| Results | `bodyzero/results/` | 10 analysed sessions: 5 full (Sanket 54 min, Hasan 47, Sayali 40, Vaishnavi 38, Mrunal 15) and 5 three-minute pilots. |
| Old local website | `bodyzero/app.py` + `web/` (Flask) | Working: upload and analyse, saved athletes, session list and comparison, cancel, **hand-labelling tool**. Single user, no login. |
| Stick-figure viewer | `prototype/` | Working prototype (three.js), cleaned skeleton, raw toggle, speeds vs noise floor. |
| **New app** | `bodyzero-app/` | **Skeleton only, does not run yet** (details below). |
| Antigravity's plan | `~/.gemini/antigravity/brain/…/BodyZero_Build_Plan.md` | FastAPI + React + PostgreSQL, 11 pages, 5 phases. This roadmap builds on it, with corrections. |

### What exists in `bodyzero-app/`
- **Backend (FastAPI):**
  - code: about 900 lines covering signup, OTP, login, refresh, forgot/reset password, athlete profile and onboarding steps, session list and detail, and video streaming
  - database: the tables are created at startup; the migration file is empty
- **Frontend (React + Vite + Tailwind):**
  - present: `package.json`, the API client, the auth store, one `Button` component and the CSS theme
  - missing: **no pages and no `App.jsx`**, so it won't build. The frontend agent stopped at its usage quota before writing them.
- **Your machine:**
  - **PostgreSQL 18 is installed and running**
  - Docker is **not** installed, so `docker-compose.yml` can't be used, but it isn't needed
  - Node 26 and Python 3.13 are present

## 2. Problems in the new app (fix before building on it)

| # | Problem | Concrete effect |
|---|---|---|
| 1 | **The sessions API reads keys that don't exist.** It asks for `session_label`, `bzdi_mean`, `bzdi_max`, `drift_verdict` and `drift_vs_noise`; the pipeline writes `session`, `BZDI_mean`, `BZDI_max`, and a `drift` object. | The session list shows blank values. Session detail **crashes with a 500 error**, because `summary_text` is a list but the schema expects text. |
| 2 | **Sessions are matched to athletes by first name.** | Any new user named "Sayali" sees Sayali's data, and two athletes with the same first name see each other's sessions. |
| 3 | **No ownership check** on session detail or video. | Any logged-in user can open any session or video if they know the folder name. That breaks the pilot's confidentiality rule. |
| 4 | **A refresh token works as a login token.** `get_current_user` doesn't check the token type. | A 7-day refresh token can be used as a normal login token, so the 30-minute expiry means nothing. |
| 5 | **The OTP can be brute-forced.** It comes from `random`, not `secrets`, is stored as plain text, and there's no limit on attempts or resends. | A 6-digit code can be guessed within its 10-minute window. Also, an unverified sign-up can never get a new code. |
| 6 | **The video player can't authenticate.** The endpoint requires a Bearer header, which a browser `<video>` tag can't send. | The Session Analysis video won't play as designed. It needs a short-lived signed link or a cookie. |
| 7 | **The default `SECRET_KEY` is "change-me".** | Anyone who knows the default could forge login tokens. |
| 8 | **Onboarding can't reach step 3.** Step 3 only completes on a second `PUT`, and the gear step has no endpoint. | New users get stuck in onboarding. |
| 9 | **No way to upload or run the pipeline from the app.** | The new app can only show old results. Upload, run, progress and cancel exist only in the old Flask app. |
| 10 | **Migrations aren't real** (an empty Alembic file). | Any later change to a table needs manual database work. |

## 3. Decisions to make now

1. **Database:** use the **local PostgreSQL 18** that's already running (create a `bodyzero` user and database) and drop Docker from the setup. A smaller option: SQLite for the app data, switching to Postgres for cloud by changing one URL. Either works; Postgres matches the plan.
2. **One app, not two:** the new FastAPI app should **replace** the Flask app. That means porting upload, run, cancel and labelling (problem 9), then retiring `bodyzero/app.py`. The pipeline itself stays unchanged and is called as a subprocess, as the plan says.
3. **Who is a user:** athletes only, or **coach and athlete roles**? The plan mentions "coach can view all", but there's no role in the database yet. This decides problems 2 and 3.
4. **Mockup metrics we can't measure honestly.** Several numbers in the mockup aren't computed by the pipeline, and some can't be from one side camera:

| Mockup shows | Can we measure it? | Use instead |
|---|---|---|
| Stability score % | Not defined | Define it from per-hold movement above noise, or show BZDI |
| Body Zero drift | ✅ | BZDI, per-minute overlay change in cm |
| Fatigue level, fatigue onset | ⚠️ Partly | Drift verdict, the per-10-minute trend, hold length. "Possible fatigue onset" (rolling BZDI rule, provisional until checked against tiredness ratings). |
| Spine inclination | ✅ | Trunk lean |
| Shoulder tilt, shoulder symmetry, pelvic tilt | ❌ Needs the **rear camera** | Show as "needs rear camera" until the second camera is recorded |
| Rifle cant, rifle orientation | ❌ No rifle tracking | Leave out (future work: ArUco marker on the rifle) |
| Knee alignment | ⚠️ Unreliable through trousers | Leave out of headline numbers |
| Previous vs current frame change | ✅ | Frame-to-frame layer and the cleaned skeleton |

5. **Sharing and cloud:** the pilot protocol says no footage, derived data or identities online without Lakshya's written permission. So the **"Share link"** report option and **cloud deployment** wait for that approval. Build local-first.

## 4. Roadmap

Each phase ends with something you can demo. Estimates assume one person working steadily with AI help.

### Phase 0: Make the skeleton sound (1–2 days)
- [x] Set up the database: create the Postgres user and database, add `.env` with a long random `SECRET_KEY`, start the backend, and confirm `/docs` loads.
- [x] Fix the sessions API (problem 1): map the real summary keys and return `summary_text` as a list.
- [x] Link sessions to athletes properly (problem 2): add a `sessions` table (athlete id, results folder, label, status), and backfill the 10 existing folders to the 5 pilot athletes.
- [x] Add ownership checks to session detail and video (problem 3), and reject folder names that aren't simple names.
- [x] Auth fixes (problems 4, 5 and 7): only accept access tokens for logins; use `secrets` for OTPs; store them hashed; limit to 5 attempts; add a resend-OTP endpoint.
- [x] Onboarding (problem 8): a clear step 1 → 2 → 3 flow, with the gear step allowed to be "skip for now".
- [x] Write a real first migration (problem 10).
- [x] Add a minimal `App.jsx` with routes and a protected route, so the frontend builds.
- [x] A few backend tests: sign up → OTP → login, one user can't read another's session, and the session list shows real values.

**Done when:** you can sign up, verify, log in and see your own sessions as JSON, and the tests pass.

✅ **Done 24 Nov 2026.** Postgres was chosen, Flask will be replaced, and coach/athlete roles were added. The 5 backend tests pass, and a live check against the real database showed a linked account seeing exactly its own sessions. How to run: `bodyzero-app/README.md`.

### Phase 1: The flow from your diagram (3–4 days)
- [x] Welcome page with motivational quotes, plus the link to the **quote page** (blank, 5–10 s, then the dashboard; shown to every user at every login, as you decided).
- [x] Login with "Remember me", Sign up with email check, password strength and show/hide, OTP screen, forgot/reset password.
- [x] Profile setup: name, age, gender, photo, email, phone (optional), then height, weight and shooting hand.
- [x] App shell: sidebar navigation and logout.
- [x] Dashboard, items A–G from your diagram:
  - welcome banner with last-session date and today's date
  - quick stats (average stability, sessions analysed, total video duration)
  - recent-session trend graph
  - latest session card
  - summarised insights (from `summary_text`)
  - motivational line

**Done when:** a new user can go Welcome → Sign up → Profile → Quote page → Dashboard showing real data.

✅ **Done 24 Nov 2026**, tested end to end in the browser: sign-up, the code, the quote page, the three onboarding steps, the dashboard (with real data, as a coach), logout, a wrong password, login without "Remember me", and the phone layout.
- **"Average stability" isn't defined yet,** so the dashboard shows average BZDI.
- **Sessions with fewer than 5 holds** are left out of the chart and the average.
- **Coaches see bars, not a line,** because their sessions belong to different athletes.

### Phase 2: Session Analysis ✅ done (2026-11-25)
- [x] **Upload and run from the app** (problem 9): `PUT /uploads/{name}` (streamed via a `.part` file, refuses an upload that would leave under 2 GB free), `POST /sessions`, `/status` (live log), `/cancel` (stops the whole process group). One run at a time. Sessions now have a `status` (processing / done / failed / cancelled).
- [x] Session page (`/sessions/:folder`):
  - video via a 10-minute signed link (`/media/...`, with Range support so seeking works). It renews itself on expiry and says so plainly when the original video is no longer on this computer.
  - a timeline of holds (coloured by BZDI) and stance re-sets, with ±1 frame controls
  - **previous vs current frame**: an SVG of the cleaned skeleton read from the new `skeleton.bin` the pipeline writes (19 points + 4 measures per frame, about 6 MB per 40 min). Previous can be 1 frame, 1 s or 10 s earlier.
  - Angles / Displacement (cm) / Pose tabs; shoulder tilt, pelvic tilt and rifle cant are marked "needs a rear camera"
- [x] Per-minute overlays gallery (skeleton plots only, no video frames).

Notes: all 10 pilot sessions were re-run to add `skeleton.bin`. Only the five 3-minute pilot clips still have their video on disk. Tested in the browser: a 60 s clip was uploaded, run, opened and cancelled, then the test data was deleted. The labelling page is still Flask-only.

**Done when:** you can upload a new video in the app, watch its progress, and open its analysis with the video and frame comparison side by side.

### Phase 3: Body Zero, Biomechanics, Fatigue ✅ done (2026-11-25)
- [x] **Body Zero Tracking** (`/body-zero`): Body Zero card (which holds, when, reference values), a selected hold vs Body Zero (BZDI and per-measure change), drift card, BZDI per hold chart (Body Zero shaded, stance re-sets marked, click a hold), and the average Body Zero skeleton vs that hold's average skeleton with z-scores.
- [x] **Biomechanics** (`/biomechanics`): trunk lean, hip push, head forward, **head height**, sway forward/back and up/down, knee angle, one chart each with the Body Zero line and its normal-variation band, first → last third. Rear-camera measures marked "needs a rear camera". Head height makes Sanket's ~3 cm drop visible even though BZDI misses it.
- [x] **Fatigue** (`/fatigue`): drift verdict, movement above tracking noise, final-1.5 s steadiness (first vs last third), rhythm per 10 minutes, and movement per hold.
- [x] **Possible fatigue onset** (`/fatigue`): the median BZDI of the last 8 holds reaches 1.5 and stays there for at least 5 minutes; shown only when the session is long enough for a drift verdict, and marked on the movement chart. On the pilot sessions (seven-measure BZDI) Sanket gets one at 11.1 min and Vaishnavi at 22.1 min. The 1.5 cut-off is provisional: record Borg CR-10 tiredness ratings every 10 minutes in the next sessions and check the rule against them.
- [x] All drawn with Recharts from `holds.csv` / `summary.json` (no PNGs). First/last-third numbers use the pipeline's own split (first and last n÷3 holds, median), so they match the written summary exactly. Each page has a session picker (`?s=<folder>` in the address, so a view can be bookmarked).

### Phase 4: Progress & Comparison, Reports ✅ done (2026-11-25)
- [x] **Progress & Comparison** (`/progress`): coaches pick an athlete, athletes see their own. Mean BZDI per session chart; sessions side by side (length, holds, mean BZDI, drift ÷ noise, possible fatigue onset, final 1.5 s steadiness); Body Zero values across sessions, amber when one moved more than the first session's normal spread. CSV download of the table. No recording date is stored, so sessions are ordered by a date in the label, otherwise by when they were analysed.
- [x] **Reports** (`/reports`): printable per-session report (key metrics, the pipeline's written summary, its charts, and skeleton-only key frames: Body Zero vs last hold and the minute-by-minute sheet). "Save as PDF" uses the browser's print dialog, which prints dark-on-white without the sidebar; no PDF library. Holds CSV download. Every report carries the confidentiality note. The share link still waits for Lakshya's approval.

### Phase 5: Settings and Gear Personalisation ✅ done (2026-11-25)
- [x] **Appearance** (`/settings`): dark / light / auto (auto follows the computer's setting). Gear colour flow from the mockup, used in onboarding step 3 and in Settings: pick any of the 8 jacket/trouser parts on the figure or in the list, choose a colour (picker, hex, recent and quick colours), see a live preview of the app, apply. The accent is the most colourful part; an all-neutral suit keeps the default purple. Colours are adjusted automatically so text keeps 4.5:1 contrast. Athletes' gear is saved on their profile; coaches' stays in the browser. All theme colours are now CSS variables.
- [x] **Analysis defaults**: Body Zero holds (automatic or a range of 3–20 holds), minimum hold (new `--min-hold` option, 1–10 s), skip warm-up, every frame or every 2nd. Saved in this browser and shown on the upload form.
- [x] **Recording tips** from the pilot (side-on, feet in frame, tripod, whole session, 60 fps, clear background, tiredness rating every 10 min, eyes-closed Body Zero check, height in profile).
- [x] **Account**: edit profile and physical details (same forms as onboarding), change password, delete account. Deleting needs the password and typing DELETE; for an athlete it removes the login, profile, sessions, results folders, their rows in the pipeline's log database and videos uploaded through the app, never footage kept elsewhere. Covered by backend tests.
- [x] **Password change ends other logins**: every token carries the account's token version (migration 0003); changing or resetting the password bumps it, so other browsers, refresh tokens and media links stop working at once, while this browser gets fresh tokens and stays logged in.

### Phase 6: Research track, in parallel (this is what the project is graded on) — started 2026-11-26
These matter more for the report and paper than the app's polish:
- [ ] **Hand-label about 100 frames** and score accuracy. **The full videos are deleted** (Sanket, Vaishnavi and the others are not on this Mac), so labelling now uses the five 3-minute clips: 20 frames each, 100 in all. The Flask labelling page (`./frontend.sh`, then Label frames) serves them and scores raw MediaPipe, Butterworth and the pipeline's Kalman against the clicks. Waiting on the team to label. Late-session frames (jacket sitting differently) can only come from the next recordings.
- [x] **Head height and shoulder height in BZDI** (2026-11-26). BZDI now has seven measures; sigma floor 0.3% BH for both heights; self-check added. All 10 sessions re-run from their pose caches with identical holds and Body Zero. Sanket's drift ÷ noise went 0.57 → 7.55 (possible drift: he sinks about 3 cm with steady trunk lean, camera steady); the other four changed by less than 0.2. The app's Body Zero, Biomechanics and Progress pages list the seven measures.
- [ ] Record new sessions:
  - full sessions with a **levelled, locked camera** and a marked Body Zero moment; **keep the videos until labelled**
  - repeat **Sanket** with a clear view (no lane divider) to confirm or rule out the sinking
  - a **tiredness rating (Borg CR-10) every 10 minutes** to check the fatigue onset rule
  - the **rear camera**, which unlocks shoulder tilt and pelvic tilt
  - 60 fps if tremor stays in scope
- [ ] Get Mrunal's height.
- [x] **Pilot report updated** with the five full sessions and the BZDI change (2026-11-26): new sections 1–3 in `BodyZero Pilot Analysis Report.md`.

### Phase 7: Deployment and privacy — local part done (2026-11-26)
- [x] **Consent:** checked on paper by the team (the pilot protocol's signed forms, guardians for minors), not recorded in the app, as decided.
- [x] **Delete my data:** Settings → Account → Delete account (Phase 5).
- [x] **Audit log** (coach-only **Privacy** page, migration 0004): logins, session views, opened videos/files (every chart, video and CSV needs a link, so this covers downloads), runs started and cancelled, deleted videos, password changes and deleted accounts, with who and when. It keeps the email after an account is deleted. Repeat views by the same person within 10 minutes count once.
- [x] **Data retention:** uploaded videos older than 30 days are listed on the Privacy page for a coach to delete by hand; nothing is deleted automatically, so videos can be kept until labelled. Each session page has "Delete video" (owner or coach). Results stay. The app only ever deletes files inside `PIPELINE_VIDEOS_PATH`.
- [x] **Real email for codes:** standard-library SMTP, configured with `SMTP_*` in `backend/.env` (template `bodyzero-app/.env.example`). Without it codes still print to the backend terminal. If sending fails, the user is told to try again and the code is never logged.
- [x] **Before deployment (2026-11-30):**
  - **Gear colours simplified** (team feedback): pick 2 or 3 colours (main, second, optional third) on a colour wheel instead of 8 parts. The main colour leads the accent, or the second when the main is white/black/grey.
  - **Theme rebalanced** (feedback: too dark): a soft charcoal instead of near-black, with the gear colours washed lightly into the background, sidebar and dashboard banner. Old 8-part gear is read automatically.
  - **Security:** login limited to 10 tries per account and 50 per address in 15 minutes. Forgot-password now has the 60 s cooldown: before, each request issued a fresh code with 5 new guesses. Security headers on the API.
  - **Ready for a server:** the API address is a build setting (`VITE_API_URL`); logged-in pages load on demand (main bundle 262 kB); `frontend/vercel.json`; `backup.sh` (daily database dump plus results mirror); a local git repo whose ignore list keeps videos, results, PDFs, the pilot report and secrets out.
- [ ] **Cloud deployment:** waits for Lakshya's written permission. Plan: frontend on Vercel, backend on one server. Steps are in `bodyzero-app/DEPLOYMENT.md`. Until then the app runs locally on the protected machine.

## 5. Next five steps
1. Decide items 1–3 in section 3: Postgres or SQLite, whether to replace Flask, and coach roles.
2. Phase 0 database setup and `.env`, then fix problems 1–4 (about a day).
3. Add `App.jsx` and the Welcome / Login / Sign-up pages, so there's something to click through.
4. In parallel, run Vaishnavi's labelling before her video is deleted.
5. Add head and shoulder height to BZDI, and re-run the five full sessions.

## 6. What to leave out for now
- **Docker:** Postgres already runs locally.
- **Copying the pipeline into `bodyzero-app/pipeline/`:** call it in place instead, so there's one copy to maintain.
- **shadcn/ui:** Tailwind plus a few hand-made components is enough for these pages. Add it only if a component is really needed.
- **Share links, cloud, real email:** these wait on approval or deployment (Phase 7).
