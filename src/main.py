from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import Depends, FastAPI, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from src.agents.timing import enabled as chat_timing_enabled
from src.agents.timing import finish as finish_chat_timing
from src.agents.timing import start as start_chat_timing
from src.api.admin_routes import router as admin_router
from src.api.analytics_routes import router as analytics_router
from src.api.auth_routes import router as auth_router
from src.api.behavior_routes import consultant_router as behavior_consultant_router
from src.api.behavior_routes import router as behavior_router
from src.api.catalog_routes import public_router as public_catalog_router
from src.api.catalog_routes import router as catalog_router
from src.api.feedback_routes import router as feedback_router
from src.api.lead_routes import consultant_router, lead_router
from src.api.part_routes import router as part_router
from src.api.recommendation_routes import router as recommendation_router
from src.api.routes import router
from src.api.session_routes import router as session_router
from src.api.showroom_routes import router as showroom_router
from src.api.staff_routes import router as staff_router
from src.api.tco_routes import router as tco_router
from src.api.vehicle_intelligence_routes import router as vehicle_intelligence_router
from src.config import DEV_JWT_SECRET, get_settings
from src.database import get_db
from src.observability import RequestContextMiddleware, configure_logging, init_sentry
from src.services.rate_limit import RateLimitMiddleware

configure_logging()
init_sentry()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if settings.app_env == "production" and (settings.jwt_secret_key == DEV_JWT_SECRET or len(settings.jwt_secret_key) < 32):
        raise RuntimeError("Production requires a unique JWT_SECRET_KEY of at least 32 characters")
    print(f"Starting {settings.app_name} in {settings.app_env} mode")

    # Pre-warm catalog vector index on startup to avoid on-demand indexing spikes
    try:
        from src.agents.nodes.retrieval_node import warmup_catalog
        await warmup_catalog()
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning(f"Startup catalog warmup skipped or failed: {exc}")

    yield
    print("Shutting down...")


app = FastAPI(
    title="AI20K Agent",
    description="AI Agent built with LangGraph",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(RequestContextMiddleware)
# Added after the context middleware so it runs first and rejects abuse before any work.
app.add_middleware(RateLimitMiddleware)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def profile_chat_request(request, call_next):
    if request.url.path != "/api/v1/chat" or not chat_timing_enabled():
        return await call_next(request)
    trace, token = start_chat_timing()
    started = perf_counter()
    try:
        return await call_next(request)
    finally:
        finish_chat_timing(trace, token, (perf_counter() - started) * 1000)

app.include_router(router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(analytics_router, prefix="/api/v1")
app.include_router(catalog_router, prefix="/api/v1")
app.include_router(public_catalog_router, prefix="/api/v1")
app.include_router(recommendation_router, prefix="/api/v1")
app.include_router(part_router, prefix="/api/v1")
app.include_router(session_router, prefix="/api/v1")
app.include_router(showroom_router, prefix="/api/v1")
app.include_router(lead_router, prefix="/api/v1")
app.include_router(consultant_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(staff_router, prefix="/api/v1")
app.include_router(feedback_router, prefix="/api/v1")
app.include_router(tco_router, prefix="/api/v1")
app.include_router(vehicle_intelligence_router, prefix="/api/v1")
app.include_router(behavior_router, prefix="/api/v1")
app.include_router(behavior_consultant_router, prefix="/api/v1")


@app.get("/health")
def health(response: Response, db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        database_status = "ok"
    except SQLAlchemyError:
        database_status = "unavailable"
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    cache_status = "configured" if settings.cache_enabled and settings.redis_url else "disabled"
    return {
        "status": "ok" if database_status == "ok" else "unhealthy",
        "env": settings.app_env,
        "database": database_status,
        "cache": cache_status,
    }
