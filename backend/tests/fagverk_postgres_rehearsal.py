"""Disposable CI database only; never invoke against a production register."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api.dependencies import get_current_user
from app.auth.authorization import HISTORY_GO_ADMIN_ROLE
from app.auth.supabase import AuthPrincipal
from app.core.config import Settings
from app.core.database import Database
from app.domains.fagverk_editorial import read_worklist
from app.domains.fagverk_import import import_archive
from app.main import create_app


def run(initial: Path, final: Path, root: Path) -> None:
    operator = Database(Settings(database_url=os.environ["EDITORIAL_TEST_OPERATOR_URL"]))
    settings = Settings(
        environment="test",
        database_url=os.environ["EDITORIAL_TEST_BACKEND_URL"],
        fagverk_editorial_read_enabled=True,
    )
    backend = Database(settings)
    try:
        with operator.engine.connect() as connection:
            assert connection.execute(text("select current_database()")).scalar_one() == (
                "editorial_test"
            )
        assert import_archive(operator, initial, root) == "imported"
        before = read_worklist(backend)
        assert before is not None
        assert json.loads(before)["counts"]["pending"] == 17
        assert import_archive(operator, final, root) == "imported"
        assert import_archive(operator, final, root) == "already-imported"
        try:
            import_archive(operator, initial, root)
        except ValueError as exc:
            assert "diverged" in str(exc)
        else:
            raise AssertionError("Earlier snapshot was incorrectly accepted")
        with operator.engine.connect() as connection:
            assert (
                connection.execute(
                    text("select count(*) from hg_editorial_private.register_snapshots")
                ).scalar_one()
                == 2
            )
            for role in ("anon", "authenticated", "service_role"):
                assert not connection.execute(
                    text("select has_schema_privilege(:role, 'hg_editorial_private', 'USAGE')"),
                    {"role": role},
                ).scalar_one()
            for privilege in ("INSERT", "UPDATE", "DELETE", "TRUNCATE"):
                assert not connection.execute(
                    text(
                        "select has_table_privilege('history_go_backend', "
                        "'hg_editorial_private.register_snapshots', :privilege)"
                    ),
                    {"privilege": privilege},
                ).scalar_one()
        try:
            with backend.engine.begin() as connection:
                connection.execute(text("delete from hg_editorial_private.register_snapshots"))
        except SQLAlchemyError:
            pass
        else:
            raise AssertionError("Read-only backend deleted data")
        app = create_app(settings)
        url = "/api/v1/fagverk/editorial/worklist"
        with TestClient(app) as client:
            assert client.get(url).status_code == 401
            app.dependency_overrides[get_current_user] = lambda: AuthPrincipal(user_id=uuid4())
            assert client.get(url).status_code == 403
            app.dependency_overrides[get_current_user] = lambda: AuthPrincipal(
                user_id=uuid4(), app_roles=frozenset({HISTORY_GO_ADMIN_ROLE})
            )
            response = client.get(url)
            assert response.status_code == 200
            counts = response.json()["counts"]
            assert counts["products"] == 17
            assert counts["pending"] == 15
            assert counts["reviewEvents"] == 2
            assert counts["publicationReady"] == 0
            assert response.text == read_worklist(backend)
            assert response.headers["cache-control"] == "no-store"
        backend.dispose()
        assert read_worklist(backend) == response.text
        print(json.dumps({"snapshots": 2, "counts": counts, "accessChecks": "passed"}))
    finally:
        backend.dispose()
        operator.dispose()


if __name__ == "__main__":
    run(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
