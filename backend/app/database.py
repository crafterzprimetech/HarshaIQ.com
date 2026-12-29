from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import FastAPI
from pymongo import AsyncMongoClient

from app.core.config import get_settings


async def init_database(app: FastAPI) -> Any:
    if hasattr(app.state, "database"):
        return app.state.database
    settings = get_settings()
    client = AsyncMongoClient(settings.mongodb_url, serverSelectionTimeoutMS=5000)
    await client.admin.command("ping")
    database = client[settings.mongodb_database]
    await database.users.create_index("email", unique=True)
    await database.conversations.create_index([("user_id", 1), ("updated_at", -1)])
    await database.conversations.create_index([("user_id", 1), ("archived", 1), ("updated_at", -1)])
    await database.conversations.create_index("expires_at", expireAfterSeconds=0)
    await database.folders.create_index([("user_id", 1), ("name", 1)], unique=True)
    await database.memories.create_index([("user_id", 1), ("created_at", -1)])
    await database.documents.create_index([("user_id", 1), ("created_at", -1)])
    await database.voice_usage.create_index([("user_id", 1), ("date", 1)], unique=True)
    await database.study_scores.create_index([("user_id", 1), ("created_at", -1)])
    await database.shared_chats.create_index("slug", unique=True)
    await database.shared_chats.create_index([("user_id", 1), ("conversation_id", 1)])
    app.state.mongo_client = client
    app.state.database = database
    return database


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    await init_database(app)
    try:
        yield
    finally:
        client = getattr(app.state, "mongo_client", None)
        if client is not None:
            await client.close()
