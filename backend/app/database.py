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

_init_lock = asyncio.Lock()
_mongo_client: AsyncMongoClient | None = None
_database: Any | None = None
_indexes_ready = False


async def init_database(app: FastAPI) -> Any:
    global _mongo_client, _database, _indexes_ready
    if hasattr(app.state, "database"):
        return app.state.database

    async with _init_lock:
        if hasattr(app.state, "database"):
            return app.state.database

        settings = get_settings()
        if _mongo_client is None or _database is None:
            client_kwargs: dict[str, Any] = {
                "serverSelectionTimeoutMS": 5000,
                "connectTimeoutMS": 5000,
                "maxPoolSize": 10,
            }
            if certifi is not None and (
                settings.mongodb_url.startswith("mongodb+srv://") or "mongodb.net" in settings.mongodb_url
            ):
                client_kwargs["tlsCAFile"] = certifi.where()
            _mongo_client = AsyncMongoClient(settings.mongodb_url, **client_kwargs)
            _database = _mongo_client[settings.mongodb_database]

        if not _indexes_ready:
            await asyncio.gather(
                _database.users.create_index("email", unique=True),
                _database.conversations.create_index([("user_id", 1), ("updated_at", -1)]),
                _database.conversations.create_index([("user_id", 1), ("archived", 1), ("updated_at", -1)]),
                _database.conversations.create_index("expires_at", expireAfterSeconds=0),
                _database.folders.create_index([("user_id", 1), ("name", 1)], unique=True),
                _database.memories.create_index([("user_id", 1), ("created_at", -1)]),
                _database.documents.create_index([("user_id", 1), ("created_at", -1)]),
                _database.voice_usage.create_index([("user_id", 1), ("date", 1)], unique=True),
                _database.study_scores.create_index([("user_id", 1), ("created_at", -1)]),
                _database.shared_chats.create_index("slug", unique=True),
                _database.shared_chats.create_index([("user_id", 1), ("conversation_id", 1)]),
            )
            _indexes_ready = True

        app.state.mongo_client = _mongo_client
        app.state.database = _database
        app.state.db_error = None
        return _database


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
        # Preserve warm module-level connection pool across serverless invocations.
        pass
