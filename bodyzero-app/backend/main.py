"""BodyZero Analytics FastAPI application entry point."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.auth import router as auth_router
from api.athletes import router as athletes_router
from api.sessions import router as sessions_router
from api.ai_insights import router as ai_insights_router
from api.media import router as media_router
from api.runs import router as runs_router
from api.account import router as account_router
from api.privacy import router as privacy_router
from core.config import settings
import models.athlete, models.audit, models.session, models.user  # noqa: E401,F401  register all tables (schema: alembic upgrade head)

app = FastAPI(title="BodyZero Analytics API", version="1.0.0")

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.update({"X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                             "X-Frame-Options": "DENY"})        # no-referrer: media links carry a token in the URL
    return response


# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------
app.include_router(auth_router, prefix="/auth")
app.include_router(account_router, prefix="/auth")
app.include_router(athletes_router, prefix="/athletes")
app.include_router(sessions_router, prefix="/sessions")
app.include_router(ai_insights_router, prefix="/sessions")
app.include_router(media_router, prefix="/media")
app.include_router(privacy_router)                 # /sessions/{folder}/video, /retention, /audit
app.include_router(runs_router)                    # /uploads/{name}, POST /sessions, /sessions/{folder}/status|cancel


# ---------------------------------------------------------------------------
# Root endpoints
# ---------------------------------------------------------------------------

@app.get("/")
def root() -> dict:
    """Health-check / root endpoint."""
    return {"status": "ok", "version": "1.0.0"}


@app.get("/health")
def health() -> dict:
    """Kubernetes-style health probe."""
    return {"status": "healthy"}
