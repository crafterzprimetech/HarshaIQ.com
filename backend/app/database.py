import asyncio
import logging
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

try:
    import certifi
except ImportError:  # pragma: no cover - optional fallback for local dev
    certifi = None

from fastapi import FastAPI
from pymongo import AsyncMongoClient

from app.core.config import get_settings

logger = logging.getLogger(__name__)


async def init_database(app: FastAPI) -> Any:
    if hasattr(app.state, "database"):
        return app.state.database
    settings = get_settings()
    client_kwargs: dict[str, Any] = {
        "serverSelectionTimeoutMS": 5000,
        "connectTimeoutMS": 5000,
        "maxPoolSize": 10,
    }
    if certifi is not None and (
        settings.mongodb_url.startswith("mongodb+srv://") or "mongodb.net" in settings.mongodb_url
    ):
        client_kwargs["tlsCAFile"] = certifi.where()
    client = AsyncMongoClient(settings.mongodb_url, **client_kwargs)
    database = client[settings.mongodb_database]
    await asyncio.gather(
        database.users.create_index("email", unique=True),
        database.conversations.create_index([("user_id", 1), ("updated_at", -1)]),
        database.conversations.create_index([("user_id", 1), ("archived", 1), ("updated_at", -1)]),
        database.conversations.create_index("expires_at", expireAfterSeconds=0),
        database.folders.create_index([("user_id", 1), ("name", 1)], unique=True),
        database.memories.create_index([("user_id", 1), ("created_at", -1)]),
        database.documents.create_index([("user_id", 1), ("created_at", -1)]),
        database.voice_usage.create_index([("user_id", 1), ("date", 1)], unique=True),
        database.study_scores.create_index([("user_id", 1), ("created_at", -1)]),
        database.shared_chats.create_index("slug", unique=True),
        database.shared_chats.create_index([("user_id", 1), ("conversation_id", 1)]),
    )
    app.state.mongo_client = client
    app.state.database = database
    app.state.db_error = None
    return database


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    try:
        await init_database(app)
    except Exception as exc:
        logger.exception("Database initialization failed during startup")
        app.state.db_error = f"{type(exc).__name__}: {exc}"
    try:
        yield
    finally:
        client = getattr(app.state, "mongo_client", None)
        if client is not None:
            await client.close()
