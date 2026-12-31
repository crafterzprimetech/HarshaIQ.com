from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi import _rate_limit_exceeded_handler

from app.api.routes import limiter, router
from app.core.config import get_settings
from app.database import init_database, lifespan as database_lifespan


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with database_lifespan(app):
        yield


settings = get_settings()
app = FastAPI(title="Harsha AI API", version="1.1.0", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["Retry-After"],
)
app.include_router(router)


@app.get("/api/health")
async def health() -> dict[str, str]:
    if not hasattr(app.state, "database"):
        try:
            await init_database(app)
        except Exception as exc:
            return {"status": "degraded", "database": f"{type(exc).__name__}: {exc}"}
    return {"status": "ok", "database": "connected"}
