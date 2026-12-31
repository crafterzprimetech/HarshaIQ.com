from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

Password = Annotated[str, StringConstraints(min_length=8, max_length=128)]
PersonaId = Literal["general", "developer", "teacher", "researcher", "writer", "interview"]
LanguageCode = Annotated[str, StringConstraints(pattern=r"^(en|ta|hi|te|ml|es)$")]


class RegisterRequest(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    email: EmailStr
    password: Password


class LoginRequest(BaseModel):
    email: EmailStr
    password: Password


class UserResponse(BaseModel):
    id: str
    name: str
    email: EmailStr


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ConversationCreate(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)] = (
        "New Chat"
    )
    folder_id: str | None = None


class ConversationRename(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class ConversationPin(BaseModel):
    pinned: bool


class ConversationArchive(BaseModel):
    archived: bool


class ConversationExpiryRequest(BaseModel):
    ttl_hours: Literal[24, 168] | None = None


class ConversationFolderAssign(BaseModel):
    folder_id: str | None = None


class MessageFeedbackRequest(BaseModel):
    feedback: Literal["up", "down"] | None = None


class MessageBookmarkRequest(BaseModel):
    bookmarked: bool


class MessageResponse(BaseModel):
    role: str
    text: str
    created_at: datetime
    feedback: Literal["up", "down"] | None = None
    bookmarked: bool = False
    images: list[str] = Field(default_factory=list)


class ConversationResponse(BaseModel):
    id: str
    title: str
    pinned: bool = False
    archived: bool = False
    folder_id: str | None = None
    expires_at: datetime | None = None
    messages: list[MessageResponse] = Field(default_factory=list)
    updated_at: datetime


class BookmarkItemResponse(BaseModel):
    conversation_id: str
    conversation_title: str
    message_index: int
    text: str
    created_at: datetime


class FolderCreate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class FolderResponse(BaseModel):
    id: str
    name: str
    created_at: datetime


class ChatRequest(BaseModel):
    conversation_id: str
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20000)]
    language: LanguageCode = "en"
    truncate_to: int | None = Field(default=None, ge=0, le=200)
    continue_last: bool = False
    document_id: str | None = None
    document_ids: list[str] = Field(default_factory=list, max_length=3)
    images: list[str] = Field(default_factory=list, max_length=3)
    fetch_urls: bool = True
    persona: PersonaId | None = None
    study_mode: bool | None = None


class TempChatSessionResponse(BaseModel):
    session_id: str


class TempChatRequest(BaseModel):
    session_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=8, max_length=128)]
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20000)]
    language: LanguageCode = "en"
    truncate_to: int | None = Field(default=None, ge=0, le=200)
    continue_last: bool = False
    document_id: str | None = None
    document_ids: list[str] = Field(default_factory=list, max_length=3)
    images: list[str] = Field(default_factory=list, max_length=3)
    fetch_urls: bool = True
    persona: PersonaId | None = None
    study_mode: bool | None = None


class CompareRequest(BaseModel):
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10000)]
    language: LanguageCode = "en"
    left_label: str = "Concise"
    left_persona: PersonaId = "general"
    left_tone: Literal["balanced", "concise", "detailed"] = "concise"
    right_label: str = "Detailed"
    right_persona: PersonaId = "developer"
    right_tone: Literal["balanced", "concise", "detailed"] = "detailed"


class CompareResponse(BaseModel):
    left_label: str
    left_text: str
    right_label: str
    right_text: str


class PersonalizationSettings(BaseModel):
    ai_memory_enabled: bool = True
    custom_instructions: Annotated[str, StringConstraints(max_length=2000)] = ""
    persona: PersonaId = "general"
    study_mode: bool = False
    response_tone: Literal["balanced", "concise", "detailed"] = "balanced"
    context_messages: int = Field(default=20, ge=4, le=30)
    theme: Literal["dark", "light"] = "light"
    language: LanguageCode = "en"


class PersonalizationUpdate(BaseModel):
    ai_memory_enabled: bool | None = None
    custom_instructions: Annotated[str, StringConstraints(max_length=2000)] | None = None
    persona: PersonaId | None = None
    study_mode: bool | None = None
    response_tone: Literal["balanced", "concise", "detailed"] | None = None
    context_messages: int | None = Field(default=None, ge=4, le=30)
    theme: Literal["dark", "light"] | None = None
    language: LanguageCode | None = None


class MemoryCreate(BaseModel):
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=500)]


class MemoryResponse(BaseModel):
    id: str
    content: str
    created_at: datetime


class DocumentSummaryResponse(BaseModel):
    id: str
    filename: str
    file_type: str
    size_bytes: int
    char_count: int
    preview_text: str
    meta: dict = Field(default_factory=dict)
    created_at: datetime


class DocumentDetailResponse(DocumentSummaryResponse):
    content_text: str


class ToolRunRequest(BaseModel):
    tool: Literal[
        "code_explain",
        "code_debug",
        "code_format",
        "detect_language",
        "summarize_text",
        "translate",
        "grammar",
        "quiz",
    ]
    input_text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=25000)]
    target_language: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)] = "Tamil"
    difficulty: Literal["beginner", "intermediate", "advanced"] = "intermediate"
    question_count: int = Field(default=5, ge=3, le=15)


class StudyGenerateRequest(BaseModel):
    mode: Literal["flashcards", "quiz"]
    topic: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
    difficulty: Literal["beginner", "intermediate", "advanced"] = "intermediate"
    count: int = Field(default=5, ge=3, le=12)
    document_ids: list[str] = Field(default_factory=list, max_length=3)
    language: LanguageCode = "en"


class StudyScoreCreate(BaseModel):
    topic: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=140)]
    score: int = Field(ge=0, le=50)
    total: int = Field(ge=1, le=50)
    difficulty: Literal["beginner", "intermediate", "advanced"] = "intermediate"


class StudyScoreResponse(BaseModel):
    id: str
    topic: str
    score: int
    total: int
    difficulty: str
    created_at: datetime


class ExportDocumentRequest(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=140)] = "Harsha AI Document"
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100000)]


class VoiceQuotaResponse(BaseModel):
    limit_seconds: int
    used_seconds: int
    remaining_seconds: int
    date: str
    resets_at: datetime


class VoiceUsageConsumeRequest(BaseModel):
    seconds: int = Field(ge=1, le=60)


class ShareLinkResponse(BaseModel):
    slug: str
    title: str
    created_at: datetime


class SharedChatResponse(BaseModel):
    slug: str
    title: str
    created_at: datetime
    messages: list[MessageResponse] = Field(default_factory=list)


class StatsResponse(BaseModel):
    total_conversations: int
    total_messages: int
    user_messages: int
    assistant_messages: int
    bookmarked_messages: int
    memories_count: int
    documents_count: int
    folders_count: int
    shared_chats_count: int
    quizzes_taken: int
    average_quiz_percent: int
    voice_used_seconds: int
    voice_limit_seconds: int


class AccountDeleteRequest(BaseModel):
    password: Password


class HealthResponse(BaseModel):
    status: str
    model_config = ConfigDict(extra="forbid")
