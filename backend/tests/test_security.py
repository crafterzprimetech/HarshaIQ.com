import os
import sys
import unittest
from pathlib import Path

os.environ.setdefault("GEMINI_API_KEY", "test-key")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-with-at-least-32-characters")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.security import (  # noqa: E402
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.core.config import Settings  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas import ChatRequest  # noqa: E402


class SecurityTests(unittest.TestCase):
    def test_default_cors_origins_allow_vite_fallback_port(self):
        default_origins = Settings.model_fields["cors_origins"].default
        settings = Settings(
            _env_file=None,
            gemini_api_key="test-key",
            jwt_secret_key="test-secret-key-with-at-least-32-characters",
            cors_origins=default_origins,
        )

        self.assertIn("http://localhost:5174", settings.allowed_origins)
        self.assertIn("http://127.0.0.1:5174", settings.allowed_origins)

    def test_api_app_registers_core_routes(self):
        routes = app.openapi()["paths"]

        self.assertIn("/api/auth/register", routes)
        self.assertIn("/api/chat/stream", routes)
        self.assertNotIn("/api/images/quota", routes)
        self.assertNotIn("/api/images/generate", routes)
        self.assertNotIn("/api/images/edit", routes)
        self.assertNotIn("/api/images/credits", routes)
        self.assertNotIn("/api/conversations/save-temporary", routes)

    def test_chat_requests_only_use_persistent_conversation_fields(self):
        body = ChatRequest(
            conversation_id="0123456789abcdef01234567",
            message="Next question",
        )

        self.assertNotIn("temporary", ChatRequest.model_fields)
        self.assertNotIn("history", ChatRequest.model_fields)

    def test_password_hash_verifies_only_matching_password(self):
        hashed = hash_password("strong-password")

        self.assertTrue(verify_password("strong-password", hashed))
        self.assertFalse(verify_password("different-password", hashed))

    def test_jwt_round_trip_and_rejects_invalid_token(self):
        user_id = "0123456789abcdef01234567"

        self.assertEqual(decode_access_token(create_access_token(user_id)), user_id)
        self.assertIsNone(decode_access_token("not-a-valid-token"))


if __name__ == "__main__":
    unittest.main()
