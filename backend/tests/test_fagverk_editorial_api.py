from __future__ import annotations

import hashlib
import json
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies import get_current_user
from app.auth.authorization import HISTORY_GO_ADMIN_ROLE
from app.auth.supabase import AuthPrincipal
from app.core.config import Settings
from app.domains.fagverk_editorial import verify_worklist
from app.main import create_app


def sample() -> str:
    return json.dumps(
        {
            "version": 48,
            "mode": "editorial-worklist-not-publication-approval",
            "publicationAllowed": False,
            "runtimeAllowed": False,
            "independentApprovals": 0,
            "counts": {"publicationReady": 0},
            "packages": [],
        }
    )


def test_worklist_integrity() -> None:
    raw = sample()
    verify_worklist(raw, hashlib.sha256(raw.encode()).hexdigest())
    with pytest.raises(ValueError, match="digest"):
        verify_worklist(raw, "0" * 64)
    bad = raw.replace('"publicationAllowed": false', '"publicationAllowed": true')
    with pytest.raises(ValueError, match="Invalid"):
        verify_worklist(bad, hashlib.sha256(bad.encode()).hexdigest())


def test_editorial_read_access(monkeypatch: pytest.MonkeyPatch) -> None:
    app = create_app(
        Settings(
            environment="test",
            fagverk_editorial_read_enabled=True,
            database_url="postgresql://test:test@localhost/test",
        )
    )
    monkeypatch.setattr(
        "app.api.routes.fagverk_editorial.read_worklist", lambda _db: sample()
    )
    url = "/api/v1/fagverk/editorial/worklist"
    with TestClient(app) as client:
        assert client.get(url).status_code == 401
        app.dependency_overrides[get_current_user] = lambda: AuthPrincipal(user_id=uuid4())
        assert client.get(url).status_code == 403
        app.dependency_overrides[get_current_user] = lambda: AuthPrincipal(
            user_id=uuid4(), app_roles=frozenset({HISTORY_GO_ADMIN_ROLE})
        )
        result = client.get(url)
        assert result.status_code == 200
        assert result.headers["cache-control"] == "no-store"
        assert result.json()["publicationAllowed"] is False
        assert client.post(url, json={}).status_code == 405
        monkeypatch.setattr("app.api.routes.fagverk_editorial.read_worklist", lambda _db: None)
        assert client.get(url).status_code == 503


def test_editorial_default_disabled() -> None:
    app = create_app(Settings(environment="test"))
    app.dependency_overrides[get_current_user] = lambda: AuthPrincipal(
        user_id=uuid4(), app_roles=frozenset({HISTORY_GO_ADMIN_ROLE})
    )
    with TestClient(app) as client:
        assert client.get("/api/v1/fagverk/editorial/worklist").status_code == 503
