import secrets
from datetime import datetime, timedelta, timezone

MAX_TEMP_SESSIONS = 1000
MAX_TEMP_MESSAGES = 60
TEMP_SESSION_TTL = timedelta(hours=2)


class TemporarySessionStore:
    """In-memory, non-persistent store for isolated temporary chat sessions."""

    def __init__(self) -> None:
        self._sessions: dict[str, dict] = {}

    def _prune_expired(self, now: datetime) -> None:
        expired_ids = [
            session_id
            for session_id, session in self._sessions.items()
            if now - session["updated_at"] > TEMP_SESSION_TTL
        ]
        for session_id in expired_ids:
            session = self._sessions.pop(session_id, None)
            if session is not None:
                session["messages"].clear()

    def create_session(self, user_id: str) -> str:
        now = datetime.now(timezone.utc)
        self._prune_expired(now)
        if len(self._sessions) >= MAX_TEMP_SESSIONS:
            oldest_id = min(
                self._sessions,
                key=lambda key: self._sessions[key]["updated_at"],
            )
            removed = self._sessions.pop(oldest_id, None)
            if removed is not None:
                removed["messages"].clear()

        session_id = secrets.token_urlsafe(24)
        self._sessions[session_id] = {
            "user_id": user_id,
            "messages": [],
            "created_at": now,
            "updated_at": now,
        }
        return session_id

    def get_history(
        self,
        user_id: str,
        session_id: str,
        *,
        truncate_to: int | None = None,
    ) -> list[dict[str, str]] | None:
        now = datetime.now(timezone.utc)
        self._prune_expired(now)
        session = self._sessions.get(session_id)
        if session is None or session["user_id"] != user_id:
            return None

        session["updated_at"] = now
        if truncate_to is not None:
            session["messages"] = session["messages"][:truncate_to]
        return [
            {"role": item["role"], "text": item["text"]}
            for item in session["messages"][-30:]
        ]

    def append_turn(
        self,
        user_id: str,
        session_id: str,
        user_text: str,
        assistant_text: str,
    ) -> bool:
        now = datetime.now(timezone.utc)
        session = self._sessions.get(session_id)
        if session is None or session["user_id"] != user_id:
            return False

        session["updated_at"] = now
        session["messages"].extend([
            {"role": "user", "text": user_text},
            {"role": "assistant", "text": assistant_text},
        ])
        if len(session["messages"]) > MAX_TEMP_MESSAGES:
            session["messages"] = session["messages"][-MAX_TEMP_MESSAGES:]
        return True

    def append_continuation(
        self,
        user_id: str,
        session_id: str,
        extra_text: str,
    ) -> bool:
        now = datetime.now(timezone.utc)
        session = self._sessions.get(session_id)
        if session is None or session["user_id"] != user_id or not session["messages"]:
            return False
        if session["messages"][-1]["role"] != "assistant":
            return False

        session["updated_at"] = now
        session["messages"][-1]["text"] += extra_text
        return True

    def delete_session(self, user_id: str, session_id: str) -> bool:
        session = self._sessions.get(session_id)
        if session is None or session["user_id"] != user_id:
            return False
        removed = self._sessions.pop(session_id, None)
        if removed is not None:
            removed["messages"].clear()
        return True
