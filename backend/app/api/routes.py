import asyncio
import json
import logging
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

from bson import Binary, ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from slowapi import Limiter
from slowapi.util import get_remote_address
from starlette.responses import Response, StreamingResponse

from app.core.config import get_settings
from app.database import init_database
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.schemas import (
    AccountDeleteRequest,
    AuthResponse,
    BookmarkItemResponse,
    ChatRequest,
    CompareRequest,
    CompareResponse,
    ConversationArchive,
    ConversationCreate,
    ConversationExpiryRequest,
    ConversationFolderAssign,
    ConversationPin,
    ConversationRename,
    ConversationResponse,
    DocumentDetailResponse,
    DocumentSummaryResponse,
    ExportDocumentRequest,
    FolderCreate,
    FolderResponse,
    LoginRequest,
    MemoryCreate,
    MemoryResponse,
    MessageBookmarkRequest,
    MessageFeedbackRequest,
    MessageResponse,
    PersonalizationSettings,
    PersonalizationUpdate,
    RegisterRequest,
    SharedChatResponse,
    ShareLinkResponse,
    StatsResponse,
    StudyGenerateRequest,
    StudyScoreCreate,
    StudyScoreResponse,
    TempChatRequest,
    TempChatSessionResponse,
    ToolRunRequest,
    UserResponse,
    VoiceQuotaResponse,
    VoiceUsageConsumeRequest,
)
from app.services.ai_provider import GeminiProvider
from app.services.document_exporter import build_docx, build_pdf
from app.services.document_parser import DocumentParseError, MAX_DOCUMENT_BYTES, parse_document
from app.services.temp_sessions import TemporarySessionStore
from app.services.web_fetcher import fetch_urls_from_text

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")
bearer_scheme = HTTPBearer(auto_error=False)
limiter = Limiter(key_func=get_remote_address)
temp_sessions = TemporarySessionStore()

REMEMBER_PATTERN = re.compile(
    r"^(?:please\s+)?(?:remember\s+(?:that\s+)?|note\s+that\s+)(.+)$",
    re.IGNORECASE,
)


async def database(request: Request) -> Any:
    if not hasattr(request.app.state, "database"):
        await init_database(request.app)
    return request.app.state.database


async def current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(bearer_scheme)
    ],
    db: Annotated[Any, Depends(database)],
) -> dict[str, Any]:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    user_id = decode_access_token(credentials.credentials)
    if not user_id or not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account no longer exists")
    return user


def to_user_response(user: dict[str, Any]) -> UserResponse:
    return UserResponse(id=str(user["_id"]), name=user["name"], email=user["email"])


def to_personalization(user: dict[str, Any]) -> PersonalizationSettings:
    prefs = user.get("preferences") or {}
    return PersonalizationSettings(
        ai_memory_enabled=prefs.get("ai_memory_enabled", True),
        custom_instructions=prefs.get("custom_instructions", ""),
        persona=prefs.get("persona", "general"),
        study_mode=prefs.get("study_mode", False),
        response_tone=prefs.get("response_tone", "balanced"),
        context_messages=prefs.get("context_messages", 20),
        theme=prefs.get("theme", "light"),
        language=prefs.get("language", "en"),
    )


def to_conversation_response(item: dict[str, Any]) -> ConversationResponse:
    return ConversationResponse(
        id=str(item["_id"]),
        title=item["title"],
        pinned=item.get("pinned", False),
        archived=item.get("archived", False),
        folder_id=str(item["folder_id"]) if item.get("folder_id") else None,
        expires_at=item.get("expires_at"),
        messages=[
            MessageResponse(
                role=message["role"],
                text=message["text"],
                created_at=message["created_at"],
                feedback=message.get("feedback"),
                bookmarked=bool(message.get("bookmarked", False)),
                images=list(message.get("images") or []),
            )
            for message in item.get("messages", [])
        ],
        updated_at=item["updated_at"],
    )


def to_folder_response(item: dict[str, Any]) -> FolderResponse:
    return FolderResponse(
        id=str(item["_id"]),
        name=item["name"],
        created_at=item["created_at"],
    )


def to_memory_response(item: dict[str, Any]) -> MemoryResponse:
    return MemoryResponse(
        id=str(item["_id"]),
        content=item["content"],
        created_at=item["created_at"],
    )


def to_document_summary(item: dict[str, Any]) -> DocumentSummaryResponse:
    return DocumentSummaryResponse(
        id=str(item["_id"]),
        filename=item["filename"],
        file_type=item["file_type"],
        size_bytes=item["size_bytes"],
        char_count=item["char_count"],
        preview_text=item["preview_text"],
        meta=item.get("meta", {}),
        created_at=item["created_at"],
    )


async def _load_user_documents(
    db: Any,
    user_id: ObjectId,
    document_ids: list[str],
    single_document_id: str | None = None,
) -> list[dict[str, Any]]:
    combined_ids: list[str] = []
    for raw_id in ([single_document_id] if single_document_id else []) + list(document_ids):
        if raw_id and raw_id not in combined_ids:
            combined_ids.append(raw_id)
    if not combined_ids:
        return []

    contexts: list[dict[str, Any]] = []
    for doc_id in combined_ids[:3]:
        if not ObjectId.is_valid(doc_id):
            raise HTTPException(status_code=404, detail="Attached document not found")
        doc = await db.documents.find_one({"_id": ObjectId(doc_id), "user_id": user_id})
        if doc is None:
            raise HTTPException(status_code=404, detail="Attached document not found")
        raw_bytes = doc.get("raw_bytes")
        contexts.append({
            "filename": doc["filename"],
            "file_type": doc["file_type"],
            "content_text": doc.get("content_text", ""),
            "raw_bytes": bytes(raw_bytes) if raw_bytes is not None else None,
        })
    return contexts


async def _maybe_save_explicit_memory(
    db: Any,
    user_id: ObjectId,
    message: str,
) -> None:
    match = REMEMBER_PATTERN.match(message.strip())
    if not match:
        return
    fact = match.group(1).strip().rstrip(".")
    if len(fact) < 3 or len(fact) > 500:
        return
    existing = await db.memories.find_one({"user_id": user_id, "content": fact})
    if existing is not None:
        return
    await db.memories.insert_one({
        "user_id": user_id,
        "content": fact,
        "created_at": datetime.now(timezone.utc),
    })


# -------------------- Auth & Account --------------------


@router.post("/auth/register", response_model=AuthResponse, status_code=201)
@limiter.limit("5/minute")
async def register(request: Request, body: RegisterRequest, db: Any = Depends(database)) -> AuthResponse:
    email = str(body.email).lower()
    hashed_pw = await asyncio.to_thread(hash_password, body.password)
    user = {
        "name": body.name,
        "email": email,
        "password_hash": hashed_pw,
        "created_at": datetime.now(timezone.utc),
    }
    try:
        result = await db.users.insert_one(user)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    user["_id"] = result.inserted_id
    return AuthResponse(access_token=create_access_token(str(result.inserted_id)), user=to_user_response(user))


@router.post("/auth/login", response_model=AuthResponse)
@limiter.limit("10/minute")
async def login(request: Request, body: LoginRequest, db: Any = Depends(database)) -> AuthResponse:
    user = await db.users.find_one({"email": str(body.email).lower()})
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    is_valid = await asyncio.to_thread(verify_password, body.password, user["password_hash"])
    if not is_valid:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return AuthResponse(access_token=create_access_token(str(user["_id"])), user=to_user_response(user))


@router.get("/auth/me", response_model=UserResponse)
async def me(user: Annotated[dict[str, Any], Depends(current_user)]) -> UserResponse:
    return to_user_response(user)


@router.get("/account/export")
async def export_account_data(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> Response:
    user_id = user["_id"]
    conversations = [
        to_conversation_response(item).model_dump(mode="json")
        async for item in db.conversations.find({"user_id": user_id}).sort("updated_at", -1)
    ]
    folders = [
        to_folder_response(item).model_dump(mode="json")
        async for item in db.folders.find({"user_id": user_id})
    ]
    memories = [
        to_memory_response(item).model_dump(mode="json")
        async for item in db.memories.find({"user_id": user_id})
    ]
    documents = [
        {
            "id": str(doc["_id"]),
            "filename": doc["filename"],
            "file_type": doc["file_type"],
            "size_bytes": doc["size_bytes"],
            "content_text": doc.get("content_text", ""),
            "created_at": doc["created_at"].isoformat(),
        }
        async for doc in db.documents.find({"user_id": user_id}, {"raw_bytes": 0})
    ]
    study_scores = [
        {
            "id": str(score["_id"]),
            "topic": score["topic"],
            "score": score["score"],
            "total": score["total"],
            "difficulty": score["difficulty"],
            "created_at": score["created_at"].isoformat(),
        }
        async for score in db.study_scores.find({"user_id": user_id})
    ]

    bundle = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": to_user_response(user).model_dump(mode="json"),
        "personalization": to_personalization(user).model_dump(mode="json"),
        "folders": folders,
        "conversations": conversations,
        "memories": memories,
        "documents": documents,
        "study_scores": study_scores,
    }
    return Response(
        content=json.dumps(bundle, indent=2, ensure_ascii=False),
        media_type="application/json",
        headers={
            "Content-Disposition": 'attachment; filename="harsha-ai-account-backup.json"',
            "Cache-Control": "no-store",
        },
    )


@router.delete("/account", status_code=204)
async def delete_account(
    body: AccountDeleteRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    is_valid = await asyncio.to_thread(verify_password, body.password, user["password_hash"])
    if not is_valid:
        raise HTTPException(status_code=403, detail="Incorrect password. Account was not deleted.")
    user_id = user["_id"]
    await db.conversations.delete_many({"user_id": user_id})
    await db.folders.delete_many({"user_id": user_id})
    await db.memories.delete_many({"user_id": user_id})
    await db.documents.delete_many({"user_id": user_id})
    await db.voice_usage.delete_many({"user_id": user_id})
    await db.study_scores.delete_many({"user_id": user_id})
    await db.shared_chats.delete_many({"user_id": user_id})
    await db.users.delete_one({"_id": user_id})


# -------------------- Conversations, Bookmarks & Folders --------------------


@router.get("/conversations", response_model=list[ConversationResponse])
async def list_conversations(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> list[ConversationResponse]:
    now = datetime.now(timezone.utc)
    cursor = (
        db.conversations.find({
            "user_id": user["_id"],
            "$or": [{"expires_at": None}, {"expires_at": {"$gt": now}}],
        })
        .sort([("pinned", -1), ("updated_at", -1)])
        .limit(200)
    )
    return [to_conversation_response(item) async for item in cursor]


@router.post("/conversations", response_model=ConversationResponse, status_code=201)
async def create_conversation(
    body: ConversationCreate,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    folder_obj_id = None
    if body.folder_id:
        if not ObjectId.is_valid(body.folder_id):
            raise HTTPException(status_code=404, detail="Folder not found")
        folder = await db.folders.find_one({"_id": ObjectId(body.folder_id), "user_id": user["_id"]})
        if folder is None:
            raise HTTPException(status_code=404, detail="Folder not found")
        folder_obj_id = folder["_id"]

    now = datetime.now(timezone.utc)
    item = {
        "user_id": user["_id"],
        "title": body.title,
        "messages": [],
        "created_at": now,
        "updated_at": now,
        "pinned": False,
        "archived": False,
        "folder_id": folder_obj_id,
        "expires_at": None,
    }
    result = await db.conversations.insert_one(item)
    item["_id"] = result.inserted_id
    return to_conversation_response(item)


@router.delete("/conversations", status_code=204)
async def clear_all_conversations(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    await db.conversations.delete_many({"user_id": user["_id"]})


@router.patch("/conversations/{conversation_id}", response_model=ConversationResponse)
async def rename_conversation(
    conversation_id: str,
    body: ConversationRename,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": {"title": body.title, "updated_at": datetime.now(timezone.utc)}},
        return_document=ReturnDocument.AFTER,
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return to_conversation_response(item)


@router.patch("/conversations/{conversation_id}/pin", response_model=ConversationResponse)
async def pin_conversation(
    conversation_id: str,
    body: ConversationPin,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": {"pinned": body.pinned, "updated_at": datetime.now(timezone.utc)}},
        return_document=ReturnDocument.AFTER,
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return to_conversation_response(item)


@router.patch("/conversations/{conversation_id}/archive", response_model=ConversationResponse)
async def archive_conversation(
    conversation_id: str,
    body: ConversationArchive,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    updates: dict[str, Any] = {
        "archived": body.archived,
        "updated_at": datetime.now(timezone.utc),
    }
    if body.archived:
        updates["pinned"] = False
    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": updates},
        return_document=ReturnDocument.AFTER,
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return to_conversation_response(item)


@router.patch("/conversations/{conversation_id}/expiry", response_model=ConversationResponse)
async def set_conversation_expiry(
    conversation_id: str,
    body: ConversationExpiryRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(hours=body.ttl_hours) if body.ttl_hours else None
    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": {"expires_at": expires_at, "updated_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return to_conversation_response(item)


@router.patch("/conversations/{conversation_id}/folder", response_model=ConversationResponse)
async def assign_conversation_folder(
    conversation_id: str,
    body: ConversationFolderAssign,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    folder_obj_id = None
    if body.folder_id:
        if not ObjectId.is_valid(body.folder_id):
            raise HTTPException(status_code=404, detail="Folder not found")
        folder = await db.folders.find_one({"_id": ObjectId(body.folder_id), "user_id": user["_id"]})
        if folder is None:
            raise HTTPException(status_code=404, detail="Folder not found")
        folder_obj_id = folder["_id"]

    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": {"folder_id": folder_obj_id, "updated_at": datetime.now(timezone.utc)}},
        return_document=ReturnDocument.AFTER,
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return to_conversation_response(item)


@router.patch("/conversations/{conversation_id}/messages/{message_index}/feedback", response_model=ConversationResponse)
async def set_message_feedback(
    conversation_id: str,
    message_index: int,
    body: MessageFeedbackRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id) or message_index < 0:
        raise HTTPException(status_code=404, detail="Conversation or message not found")
    conversation = await db.conversations.find_one({"_id": ObjectId(conversation_id), "user_id": user["_id"]})
    if conversation is None or message_index >= len(conversation.get("messages", [])):
        raise HTTPException(status_code=404, detail="Conversation or message not found")
    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": {f"messages.{message_index}.feedback": body.feedback}},
        return_document=ReturnDocument.AFTER,
    )
    return to_conversation_response(item)


@router.patch("/conversations/{conversation_id}/messages/{message_index}/bookmark", response_model=ConversationResponse)
async def set_message_bookmark(
    conversation_id: str,
    message_index: int,
    body: MessageBookmarkRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id) or message_index < 0:
        raise HTTPException(status_code=404, detail="Conversation or message not found")
    conversation = await db.conversations.find_one({"_id": ObjectId(conversation_id), "user_id": user["_id"]})
    if conversation is None or message_index >= len(conversation.get("messages", [])):
        raise HTTPException(status_code=404, detail="Conversation or message not found")
    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": {f"messages.{message_index}.bookmarked": body.bookmarked}},
        return_document=ReturnDocument.AFTER,
    )
    return to_conversation_response(item)


@router.get("/bookmarks", response_model=list[BookmarkItemResponse])
async def list_bookmarks(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> list[BookmarkItemResponse]:
    now = datetime.now(timezone.utc)
    cursor = db.conversations.find({
        "user_id": user["_id"],
        "messages.bookmarked": True,
        "$or": [{"expires_at": None}, {"expires_at": {"$gt": now}}],
    }).sort("updated_at", -1).limit(100)

    items: list[BookmarkItemResponse] = []
    async for conv in cursor:
        conv_id = str(conv["_id"])
        title = conv["title"]
        for idx, msg in enumerate(conv.get("messages", [])):
            if msg.get("bookmarked"):
                items.append(
                    BookmarkItemResponse(
                        conversation_id=conv_id,
                        conversation_title=title,
                        message_index=idx,
                        text=msg["text"],
                        created_at=msg["created_at"],
                    )
                )
    return items


@router.delete("/conversations/{conversation_id}/messages", response_model=ConversationResponse)
async def clear_conversation(
    conversation_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ConversationResponse:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    item = await db.conversations.find_one_and_update(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]},
        {"$set": {"messages": [], "updated_at": datetime.now(timezone.utc)}},
        return_document=ReturnDocument.AFTER,
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return to_conversation_response(item)


@router.delete("/conversations/{conversation_id}", status_code=204)
async def delete_conversation(
    conversation_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    result = await db.conversations.delete_one(
        {"_id": ObjectId(conversation_id), "user_id": user["_id"]}
    )
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await db.shared_chats.delete_many({"conversation_id": ObjectId(conversation_id), "user_id": user["_id"]})


@router.post("/conversations/{conversation_id}/share", response_model=ShareLinkResponse)
async def create_share_link(
    conversation_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> ShareLinkResponse:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    conv_obj_id = ObjectId(conversation_id)
    conv = await db.conversations.find_one({"_id": conv_obj_id, "user_id": user["_id"]})
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not conv.get("messages"):
        raise HTTPException(status_code=422, detail="Cannot share an empty conversation.")

    now = datetime.now(timezone.utc)
    snapshot_messages = [
        {
            "role": m["role"],
            "text": m["text"],
            "created_at": m["created_at"],
            "images": list(m.get("images") or []),
        }
        for m in conv.get("messages", [])
    ]
    existing = await db.shared_chats.find_one(
        {"conversation_id": conv_obj_id, "user_id": user["_id"]}
    )
    if existing:
        await db.shared_chats.update_one(
            {"_id": existing["_id"]},
            {"$set": {"title": conv["title"], "messages": snapshot_messages, "created_at": now}},
        )
        return ShareLinkResponse(slug=existing["slug"], title=conv["title"], created_at=now)

    slug = secrets.token_urlsafe(9)
    await db.shared_chats.insert_one({
        "slug": slug,
        "user_id": user["_id"],
        "conversation_id": conv_obj_id,
        "title": conv["title"],
        "messages": snapshot_messages,
        "created_at": now,
    })
    return ShareLinkResponse(slug=slug, title=conv["title"], created_at=now)


@router.delete("/conversations/{conversation_id}/share", status_code=204)
async def revoke_share_link(
    conversation_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    if not ObjectId.is_valid(conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    await db.shared_chats.delete_many(
        {"conversation_id": ObjectId(conversation_id), "user_id": user["_id"]}
    )


@router.get("/share/{slug}", response_model=SharedChatResponse)
async def get_shared_chat(
    slug: str,
    db: Annotated[Any, Depends(database)],
) -> SharedChatResponse:
    item = await db.shared_chats.find_one({"slug": slug})
    if item is None:
        raise HTTPException(status_code=404, detail="Shared chat link not found or expired.")
    return SharedChatResponse(
        slug=item["slug"],
        title=item["title"],
        created_at=item["created_at"],
        messages=[
            MessageResponse(
                role=msg["role"],
                text=msg["text"],
                created_at=msg["created_at"],
                images=list(msg.get("images") or []),
            )
            for msg in item.get("messages", [])
        ],
    )


@router.get("/folders", response_model=list[FolderResponse])
async def list_folders(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> list[FolderResponse]:
    cursor = db.folders.find({"user_id": user["_id"]}).sort("name", 1).limit(50)
    return [to_folder_response(item) async for item in cursor]


@router.post("/folders", response_model=FolderResponse, status_code=201)
async def create_folder(
    body: FolderCreate,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> FolderResponse:
    item = {
        "user_id": user["_id"],
        "name": body.name,
        "created_at": datetime.now(timezone.utc),
    }
    try:
        result = await db.folders.insert_one(item)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="A folder with this name already exists") from exc
    item["_id"] = result.inserted_id
    return to_folder_response(item)


@router.delete("/folders/{folder_id}", status_code=204)
async def delete_folder(
    folder_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    if not ObjectId.is_valid(folder_id):
        raise HTTPException(status_code=404, detail="Folder not found")
    obj_id = ObjectId(folder_id)
    result = await db.folders.delete_one({"_id": obj_id, "user_id": user["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Folder not found")
    await db.conversations.update_many(
        {"user_id": user["_id"], "folder_id": obj_id},
        {"$set": {"folder_id": None}},
    )


# -------------------- Personalization & Memory --------------------


@router.get("/personalization", response_model=PersonalizationSettings)
async def get_personalization(
    user: Annotated[dict[str, Any], Depends(current_user)],
) -> PersonalizationSettings:
    return to_personalization(user)


@router.patch("/personalization", response_model=PersonalizationSettings)
async def update_personalization(
    body: PersonalizationUpdate,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> PersonalizationSettings:
    current = to_personalization(user).model_dump()
    patch = body.model_dump(exclude_none=True)
    current.update(patch)
    updated = await db.users.find_one_and_update(
        {"_id": user["_id"]},
        {"$set": {"preferences": current}},
        return_document=ReturnDocument.AFTER,
    )
    return to_personalization(updated or user)


@router.get("/memories", response_model=list[MemoryResponse])
async def list_memories(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> list[MemoryResponse]:
    cursor = db.memories.find({"user_id": user["_id"]}).sort("created_at", -1).limit(100)
    return [to_memory_response(item) async for item in cursor]


@router.post("/memories", response_model=MemoryResponse, status_code=201)
async def create_memory(
    body: MemoryCreate,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> MemoryResponse:
    existing = await db.memories.find_one({"user_id": user["_id"], "content": body.content})
    if existing is not None:
        return to_memory_response(existing)
    item = {
        "user_id": user["_id"],
        "content": body.content,
        "created_at": datetime.now(timezone.utc),
    }
    result = await db.memories.insert_one(item)
    item["_id"] = result.inserted_id
    return to_memory_response(item)


@router.delete("/memories/{memory_id}", status_code=204)
async def delete_memory(
    memory_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    if not ObjectId.is_valid(memory_id):
        raise HTTPException(status_code=404, detail="Memory not found")
    result = await db.memories.delete_one({"_id": ObjectId(memory_id), "user_id": user["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Memory not found")


@router.delete("/memories", status_code=204)
async def clear_memories(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    await db.memories.delete_many({"user_id": user["_id"]})


# -------------------- Document Management --------------------


@router.get("/documents", response_model=list[DocumentSummaryResponse])
async def list_documents(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> list[DocumentSummaryResponse]:
    cursor = (
        db.documents.find({"user_id": user["_id"]}, {"raw_bytes": 0, "content_text": 0})
        .sort("created_at", -1)
        .limit(50)
    )
    return [to_document_summary(item) async for item in cursor]


@router.post("/documents/upload", response_model=DocumentSummaryResponse, status_code=201)
@limiter.limit("10/minute")
async def upload_document(
    request: Request,
    file: Annotated[UploadFile, File()],
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> DocumentSummaryResponse:
    data = await file.read(MAX_DOCUMENT_BYTES + 1)
    if len(data) > MAX_DOCUMENT_BYTES:
        raise HTTPException(status_code=413, detail="Documents must be 5 MB or smaller.")
    filename = (file.filename or "document.txt").strip()[:160]
    try:
        parsed = parse_document(filename, data)
    except DocumentParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    doc = {
        "user_id": user["_id"],
        "filename": filename,
        "file_type": parsed["file_type"],
        "size_bytes": len(data),
        "char_count": parsed["char_count"],
        "preview_text": parsed["preview_text"],
        "content_text": parsed["content_text"],
        "meta": parsed["meta"],
        "raw_bytes": Binary(parsed["raw_bytes"]) if parsed["raw_bytes"] else None,
        "created_at": datetime.now(timezone.utc),
    }
    result = await db.documents.insert_one(doc)
    doc["_id"] = result.inserted_id
    return to_document_summary(doc)


@router.get("/documents/{doc_id}", response_model=DocumentDetailResponse)
async def get_document(
    doc_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> DocumentDetailResponse:
    if not ObjectId.is_valid(doc_id):
        raise HTTPException(status_code=404, detail="Document not found")
    doc = await db.documents.find_one({"_id": ObjectId(doc_id), "user_id": user["_id"]}, {"raw_bytes": 0})
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    return DocumentDetailResponse(
        id=str(doc["_id"]),
        filename=doc["filename"],
        file_type=doc["file_type"],
        size_bytes=doc["size_bytes"],
        char_count=doc["char_count"],
        preview_text=doc["preview_text"],
        content_text=doc["content_text"],
        meta=doc.get("meta", {}),
        created_at=doc["created_at"],
    )


@router.delete("/documents/{doc_id}", status_code=204)
async def delete_document(
    doc_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> None:
    if not ObjectId.is_valid(doc_id):
        raise HTTPException(status_code=404, detail="Document not found")
    result = await db.documents.delete_one({"_id": ObjectId(doc_id), "user_id": user["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Document not found")


# -------------------- Normal Chat Streaming & Compare --------------------


@router.post("/chat/stream")
@limiter.limit("20/minute")
async def stream_chat(
    request: Request,
    body: ChatRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> StreamingResponse:
    if not ObjectId.is_valid(body.conversation_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    conversation_id = ObjectId(body.conversation_id)
    conversation = await db.conversations.find_one(
        {"_id": conversation_id, "user_id": user["_id"]}
    )
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")

    prefs = to_personalization(user)
    document_contexts = await _load_user_documents(
        db,
        user["_id"],
        body.document_ids,
        body.document_id,
    )
    memories: list[str] = []
    if prefs.ai_memory_enabled:
        if not body.continue_last:
            await _maybe_save_explicit_memory(db, user["_id"], body.message)
        cursor = db.memories.find({"user_id": user["_id"]}).sort("created_at", -1).limit(20)
        memories = [item["content"] async for item in cursor]

    now = datetime.now(timezone.utc)
    existing_messages = list(conversation.get("messages", []))
    is_first_turn = not body.continue_last and len(existing_messages) == 0

    if body.continue_last:
        if not existing_messages or existing_messages[-1]["role"] != "assistant":
            raise HTTPException(status_code=422, detail="There is no assistant response to continue.")
        history = existing_messages[-prefs.context_messages:]
        prompt_history = [
            {"role": m["role"], "text": m["text"]}
            for m in history
        ] + [{"role": "user", "text": body.message}]
        sanitized_images: list[str] = []
        web_contexts: list[dict[str, str]] = []
    else:
        sanitized_images = [
            img for img in (body.images or [])[:3]
            if isinstance(img, str) and img.startswith("data:image/") and len(img) <= 1_400_000
        ]
        web_contexts = await fetch_urls_from_text(body.message) if body.fetch_urls else []
        if body.truncate_to is not None:
            existing_messages = existing_messages[:body.truncate_to]
            is_first_turn = len(existing_messages) == 0
        history = existing_messages[-prefs.context_messages:]
        user_message: dict[str, Any] = {
            "role": "user",
            "text": body.message,
            "created_at": now,
            **({"images": sanitized_images} if sanitized_images else {}),
        }
        updated_messages = (existing_messages + [user_message])[-200:]
        await db.conversations.update_one(
            {"_id": conversation_id, "user_id": user["_id"]},
            {
                "$set": {
                    "messages": updated_messages,
                    "updated_at": now,
                    **(
                        {"title": body.message[:60]}
                        if not existing_messages
                        else {}
                    ),
                },
            },
        )
        prompt_history = [
            {"role": m["role"], "text": m["text"]}
            for m in history
        ] + [{"role": "user", "text": body.message}]

    persona = body.persona or prefs.persona
    study_mode = prefs.study_mode if body.study_mode is None else body.study_mode

    async def events():
        reply_parts: list[str] = []
        try:
            provider = GeminiProvider()
            async for text in provider.stream_reply(
                user_name=user["name"],
                language=body.language,
                history=prompt_history,
                temporary_mode=False,
                persona=persona,
                study_mode=study_mode,
                custom_instructions=prefs.custom_instructions,
                response_tone=prefs.response_tone,
                memories=memories,
                document_contexts=document_contexts,
                images=sanitized_images,
                web_contexts=web_contexts,
                continue_last=body.continue_last,
            ):
                reply_parts.append(text)
                yield f"data: {json.dumps({'type': 'token', 'text': text}, ensure_ascii=False)}\n\n"
            answer = "".join(reply_parts)
            if not answer.strip():
                yield f"data: {json.dumps({'type': 'error', 'detail': 'The AI provider returned an empty response'})}\n\n"
                return
            completed_at = datetime.now(timezone.utc)
            if body.continue_last:
                latest_conv = await db.conversations.find_one(
                    {"_id": conversation_id, "user_id": user["_id"]}
                )
                msgs = list((latest_conv or {}).get("messages", []))
                if msgs and msgs[-1]["role"] == "assistant":
                    msgs[-1]["text"] = f"{msgs[-1]['text']}{answer}"
                    await db.conversations.update_one(
                        {"_id": conversation_id, "user_id": user["_id"]},
                        {"$set": {"messages": msgs, "updated_at": completed_at}},
                    )
            else:
                smart_title = None
                if is_first_turn:
                    smart_title = await provider.generate_smart_title(body.message, answer)
                update_ops: dict[str, Any] = {
                    "$push": {
                        "messages": {
                            "$each": [{
                                "role": "assistant",
                                "text": answer.strip(),
                                "created_at": completed_at,
                            }],
                            "$slice": -200,
                        }
                    },
                    "$set": {
                        "updated_at": completed_at,
                        **({"title": smart_title} if smart_title else {}),
                    },
                }
                await db.conversations.update_one(
                    {"_id": conversation_id, "user_id": user["_id"]},
                    update_ops,
                )
                if smart_title:
                    yield f"data: {json.dumps({'type': 'title', 'title': smart_title}, ensure_ascii=False)}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception:
            logger.exception(
                "Gemini response failed for user %s, conversation %s",
                user["_id"],
                conversation_id,
            )
            yield f"data: {json.dumps({'type': 'error', 'detail': 'AI response failed. Check the server configuration and try again.'})}\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/chat/compare", response_model=CompareResponse)
@limiter.limit("10/minute")
async def compare_chat_answers(
    request: Request,
    body: CompareRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
) -> CompareResponse:
    try:
        left_text, right_text = await GeminiProvider().compare_replies(
            prompt=body.prompt,
            language=body.language,
            left_persona=body.left_persona,
            left_tone=body.left_tone,
            right_persona=body.right_persona,
            right_tone=body.right_tone,
        )
    except Exception as exc:
        logger.exception("Compare answers failed for user %s", user["_id"])
        raise HTTPException(status_code=502, detail="Could not compare responses right now.") from exc

    return CompareResponse(
        left_label=body.left_label,
        left_text=left_text,
        right_label=body.right_label,
        right_text=right_text,
    )


# -------------------- Temporary Chat --------------------


@router.post("/chat/temporary", response_model=TempChatSessionResponse, status_code=201)
@limiter.limit("30/minute")
async def create_temporary_chat(
    request: Request,
    user: Annotated[dict[str, Any], Depends(current_user)],
) -> TempChatSessionResponse:
    session_id = temp_sessions.create_session(str(user["_id"]))
    return TempChatSessionResponse(session_id=session_id)


@router.delete("/chat/temporary/{session_id}", status_code=204)
async def delete_temporary_chat(
    session_id: str,
    user: Annotated[dict[str, Any], Depends(current_user)],
) -> None:
    temp_sessions.delete_session(str(user["_id"]), session_id)


@router.post("/chat/temporary/stream")
@limiter.limit("20/minute")
async def stream_temporary_chat(
    request: Request,
    body: TempChatRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> StreamingResponse:
    user_id = str(user["_id"])
    history = temp_sessions.get_history(
        user_id,
        body.session_id,
        truncate_to=None if body.continue_last else body.truncate_to,
    )
    if history is None:
        raise HTTPException(status_code=404, detail="Temporary chat session expired or not found")
    if body.continue_last and (not history or history[-1]["role"] != "assistant"):
        raise HTTPException(status_code=422, detail="There is no assistant response to continue.")

    document_contexts = await _load_user_documents(
        db,
        user["_id"],
        body.document_ids,
        body.document_id,
    )
    prefs = to_personalization(user)
    persona = body.persona or prefs.persona
    study_mode = prefs.study_mode if body.study_mode is None else body.study_mode
    sanitized_images = [
        img for img in (body.images or [])[:3]
        if isinstance(img, str) and img.startswith("data:image/") and len(img) <= 1_400_000
    ]
    web_contexts = (
        await fetch_urls_from_text(body.message)
        if body.fetch_urls and not body.continue_last
        else []
    )

    async def events():
        reply_parts: list[str] = []
        try:
            provider = GeminiProvider()
            prompt_history = history + [{"role": "user", "text": body.message}]
            async for text in provider.stream_reply(
                user_name=user["name"],
                language=body.language,
                history=prompt_history,
                temporary_mode=True,
                persona=persona,
                study_mode=study_mode,
                response_tone=prefs.response_tone,
                memories=None,
                document_contexts=document_contexts,
                images=sanitized_images,
                web_contexts=web_contexts,
                continue_last=body.continue_last,
            ):
                reply_parts.append(text)
                yield f"data: {json.dumps({'type': 'token', 'text': text}, ensure_ascii=False)}\n\n"
            answer = "".join(reply_parts)
            if not answer.strip():
                yield f"data: {json.dumps({'type': 'error', 'detail': 'The AI provider returned an empty response'})}\n\n"
                return
            if body.continue_last:
                temp_sessions.append_continuation(user_id, body.session_id, answer)
            else:
                temp_sessions.append_turn(user_id, body.session_id, body.message, answer.strip())
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception:
            logger.warning("Gemini temporary response failed for user %s", user_id)
            yield f"data: {json.dumps({'type': 'error', 'detail': 'AI response failed. Check the server configuration and try again.'})}\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store, no-cache", "X-Accel-Buffering": "no"},
    )


# -------------------- Developer & Study Tools + Flashcards/Quiz --------------------


@router.post("/tools/stream")
@limiter.limit("20/minute")
async def stream_tool(
    request: Request,
    body: ToolRunRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
) -> StreamingResponse:
    async def events():
        try:
            provider = GeminiProvider()
            any_output = False
            async for text in provider.stream_tool(
                tool=body.tool,
                input_text=body.input_text,
                target_language=body.target_language,
                difficulty=body.difficulty,
                question_count=body.question_count,
            ):
                any_output = True
                yield f"data: {json.dumps({'type': 'token', 'text': text}, ensure_ascii=False)}\n\n"
            if not any_output:
                yield f"data: {json.dumps({'type': 'error', 'detail': 'The AI provider returned an empty response'})}\n\n"
                return
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception:
            logger.exception("Gemini tool stream failed for user %s", user["_id"])
            yield f"data: {json.dumps({'type': 'error', 'detail': 'Tool execution failed. Please try again.'})}\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store, no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/study/generate")
@limiter.limit("12/minute")
async def generate_study_deck(
    request: Request,
    body: StudyGenerateRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> dict[str, Any]:
    document_contexts = await _load_user_documents(db, user["_id"], body.document_ids)
    try:
        return await GeminiProvider().generate_study_deck(
            mode=body.mode,
            topic=body.topic,
            difficulty=body.difficulty,
            count=body.count,
            language=body.language,
            document_contexts=document_contexts,
        )
    except Exception as exc:
        logger.exception("Study deck generation failed for user %s", user["_id"])
        raise HTTPException(
            status_code=502,
            detail="Could not generate flashcards or quiz right now. Try again.",
        ) from exc


@router.get("/study/scores", response_model=list[StudyScoreResponse])
async def list_study_scores(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> list[StudyScoreResponse]:
    cursor = db.study_scores.find({"user_id": user["_id"]}).sort("created_at", -1).limit(30)
    return [
        StudyScoreResponse(
            id=str(item["_id"]),
            topic=item["topic"],
            score=item["score"],
            total=item["total"],
            difficulty=item["difficulty"],
            created_at=item["created_at"],
        )
        async for item in cursor
    ]


@router.post("/study/scores", response_model=StudyScoreResponse, status_code=201)
async def save_study_score(
    body: StudyScoreCreate,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> StudyScoreResponse:
    now = datetime.now(timezone.utc)
    item = {
        "user_id": user["_id"],
        "topic": body.topic,
        "score": min(body.score, body.total),
        "total": body.total,
        "difficulty": body.difficulty,
        "created_at": now,
    }
    result = await db.study_scores.insert_one(item)
    return StudyScoreResponse(
        id=str(result.inserted_id),
        topic=item["topic"],
        score=item["score"],
        total=item["total"],
        difficulty=item["difficulty"],
        created_at=now,
    )


# -------------------- PDF & DOCX Exports --------------------


@router.post("/export/pdf")
async def export_pdf_document(
    body: ExportDocumentRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
) -> Response:
    pdf_bytes = build_pdf(body.title, body.content)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="harsha-ai-document.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/export/docx")
async def export_docx_document(
    body: ExportDocumentRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
) -> Response:
    docx_bytes = build_docx(body.title, body.content)
    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={
            "Content-Disposition": 'attachment; filename="harsha-ai-document.docx"',
            "Cache-Control": "no-store",
        },
    )


# -------------------- Voice Conversation Daily Quota --------------------


def _today_utc_window() -> tuple[str, datetime]:
    now = datetime.now(timezone.utc)
    today_start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
    return now.strftime("%Y-%m-%d"), today_start + timedelta(days=1)


def _to_voice_quota(used_seconds: int, limit_seconds: int, date_str: str, resets_at: datetime) -> VoiceQuotaResponse:
    clamped = min(limit_seconds, max(0, used_seconds))
    return VoiceQuotaResponse(
        limit_seconds=limit_seconds,
        used_seconds=clamped,
        remaining_seconds=max(0, limit_seconds - clamped),
        date=date_str,
        resets_at=resets_at,
    )


@router.get("/voice/quota", response_model=VoiceQuotaResponse)
async def get_voice_quota(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> VoiceQuotaResponse:
    limit_seconds = get_settings().daily_voice_limit_seconds
    date_str, resets_at = _today_utc_window()
    usage = await db.voice_usage.find_one({"user_id": user["_id"], "date": date_str})
    used = int(usage.get("used_seconds", 0)) if usage else 0
    return _to_voice_quota(used, limit_seconds, date_str, resets_at)


@router.post("/voice/consume", response_model=VoiceQuotaResponse)
async def consume_voice_quota(
    body: VoiceUsageConsumeRequest,
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> VoiceQuotaResponse:
    limit_seconds = get_settings().daily_voice_limit_seconds
    date_str, resets_at = _today_utc_window()
    now = datetime.now(timezone.utc)
    try:
        await db.voice_usage.update_one(
            {"user_id": user["_id"], "date": date_str},
            {"$setOnInsert": {"used_seconds": 0, "created_at": now, "updated_at": now}},
            upsert=True,
        )
    except DuplicateKeyError:
        pass

    current = await db.voice_usage.find_one({"user_id": user["_id"], "date": date_str})
    current_used = int(current.get("used_seconds", 0)) if current else 0
    if current_used >= limit_seconds:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Daily voice conversation limit reached (5 minutes per day). Resets automatically at 00:00 UTC.",
        )

    increment = min(body.seconds, max(0, limit_seconds - current_used))
    updated = await db.voice_usage.find_one_and_update(
        {"user_id": user["_id"], "date": date_str, "used_seconds": {"$lt": limit_seconds}},
        {"$inc": {"used_seconds": increment}, "$set": {"updated_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Daily voice conversation limit reached (5 minutes per day). Resets automatically at 00:00 UTC.",
        )
    used = min(limit_seconds, int(updated.get("used_seconds", limit_seconds)))
    return _to_voice_quota(used, limit_seconds, date_str, resets_at)


# -------------------- Personal Usage Stats Dashboard --------------------


@router.get("/stats", response_model=StatsResponse)
async def get_usage_stats(
    user: Annotated[dict[str, Any], Depends(current_user)],
    db: Annotated[Any, Depends(database)],
) -> StatsResponse:
    user_id = user["_id"]
    convs = [item async for item in db.conversations.find({"user_id": user_id}, {"messages": 1})]
    total_convs = len(convs)
    total_msgs = 0
    user_msgs = 0
    assistant_msgs = 0
    bookmarked_msgs = 0
    for conv in convs:
        for msg in conv.get("messages", []):
            total_msgs += 1
            if msg.get("role") == "user":
                user_msgs += 1
            else:
                assistant_msgs += 1
            if msg.get("bookmarked"):
                bookmarked_msgs += 1

    memories_count = await db.memories.count_documents({"user_id": user_id})
    documents_count = await db.documents.count_documents({"user_id": user_id})
    folders_count = await db.folders.count_documents({"user_id": user_id})
    shared_chats_count = await db.shared_chats.count_documents({"user_id": user_id})
    scores = [item async for item in db.study_scores.find({"user_id": user_id}, {"score": 1, "total": 1})]
    quizzes_taken = len(scores)
    avg_pct = 0
    if quizzes_taken > 0:
        percents = [
            (item["score"] / max(1, item["total"])) * 100.0
            for item in scores
        ]
        avg_pct = round(sum(percents) / len(percents))

    limit_seconds = get_settings().daily_voice_limit_seconds
    date_str, _ = _today_utc_window()
    voice_usage = await db.voice_usage.find_one({"user_id": user_id, "date": date_str})
    voice_used = min(limit_seconds, int(voice_usage.get("used_seconds", 0))) if voice_usage else 0

    return StatsResponse(
        total_conversations=total_convs,
        total_messages=total_msgs,
        user_messages=user_msgs,
        assistant_messages=assistant_msgs,
        bookmarked_messages=bookmarked_msgs,
        memories_count=memories_count,
        documents_count=documents_count,
        folders_count=folders_count,
        shared_chats_count=shared_chats_count,
        quizzes_taken=quizzes_taken,
        average_quiz_percent=avg_pct,
        voice_used_seconds=voice_used,
        voice_limit_seconds=limit_seconds,
    )


