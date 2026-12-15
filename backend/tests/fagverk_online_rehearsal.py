"""Second stage of the disposable PostgreSQL system rehearsal."""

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
from app.domains.fagverk_import import import_archive
from app.main import create_app


def run(initial: Path, final: Path, root: Path, extended: Path) -> None:
    settings = Settings(
        environment="test",
        database_url=os.environ["EDITORIAL_TEST_BACKEND_URL"],
        fagverk_editorial_read_enabled=True,
        fagverk_editorial_write_enabled=True,
    )
    operator = Database(Settings(database_url=os.environ["EDITORIAL_TEST_OPERATOR_URL"]))
    backend = Database(settings)
    app = create_app(settings)
    actor = uuid4()
    base = "/api/v1/fagverk/editorial"
    try:
        with TestClient(app) as client:
            assert client.post(base + "/reviews", json={}).status_code == 401
            app.dependency_overrides[get_current_user] = lambda: AuthPrincipal(user_id=uuid4())
            assert client.post(base + "/reviews", json={}).status_code == 403
            app.dependency_overrides[get_current_user] = lambda: AuthPrincipal(
                user_id=actor, app_roles=frozenset({HISTORY_GO_ADMIN_ROLE})
            )
            work = client.get(base + "/worklist").json()
            package = work["packages"][0]
            product = next(p for p in package["products"] if p["reviewStatus"] == "pending")
            d = {
                "extensionDigest": package["extensionDigest"],
                "productId": product["id"],
                "expectedPrevious": product["expectedPrevious"],
                "decision": "defer",
                "checks": dict.fromkeys(
                    ("factual", "currency", "originality", "pedagogy"), "not-reviewed"
                ),
                "reason": "Online integration test only",
            }
            forged = client.post(base + "/reviews", json={**d, "reviewerId": "forged"})
            assert forged.status_code == 422
            unresolved = client.post(
                base + "/reviews", json={**d, "decision": "recommend-for-further-review"}
            )
            assert unresolved.status_code == 422
            saved = client.post(base + "/reviews", json=d)
            assert saved.status_code == 200, saved.text
            result = saved.json()
            event = result["receipt"]["eventDigest"]
            assert result["worklist"]["counts"]["reviewEvents"] == 3
            assert result["worklist"]["counts"]["pending"] == 14
            assert result["worklist"]["counts"]["publicationReady"] == 0
            assert client.post(base + "/reviews", json=d).json()["receipt"]["status"] == (
                "already-recorded"
            )
            stale = client.post(base + "/reviews", json={**d, "reason": "Stale tab"})
            assert stale.status_code == 409
            read = client.get(base + "/worklist").json()
            latest = next(
                p for p in read["packages"][0]["products"] if p["id"] == product["id"]
            )["latestReview"]
            assert latest["eventDigest"] == event
            assert latest["reviewerId"] == str(actor)
            assert latest["reviewerIdentityVerified"] is True
            settings.fagverk_editorial_write_enabled = False
            assert client.post(base + "/reviews", json=d).status_code == 503
            assert client.get(base + "/worklist").json() == read
        assert import_archive(operator, final, root) == "already-imported"
        try:
            import_archive(operator, initial, root)
        except ValueError as exc:
            assert "diverged" in str(exc)
        else:
            raise AssertionError("Offline archive accepted after online cutover")
        assert import_archive(operator, extended, root) == "imported"
        with TestClient(app) as client:
            after = client.get(base + "/worklist").json()
            assert after["counts"]["packages"] == 2
            assert after["counts"]["reviewEvents"] == 3
            assert after["counts"]["products"] == 34
            assert after["reviewHead"] == event
            settings.fagverk_editorial_write_enabled = True
            pkg = after["packages"][1]
            item = pkg["products"][0]
            second = client.post(
                base + "/reviews",
                json={
                    **d,
                    "extensionDigest": pkg["extensionDigest"],
                    "productId": item["id"],
                    "expectedPrevious": item["expectedPrevious"],
                    "reason": "Review after new import",
                },
            )
            assert second.status_code == 200
            assert second.json()["worklist"]["counts"]["reviewEvents"] == 4
            assert client.get(base + "/worklist").json() == second.json()["worklist"]
        for command in ("update", "delete", "truncate"):
            sql = {
                "update": "update hg_editorial_private.online_reviews set previous = 'bad'",
                "delete": "delete from hg_editorial_private.online_reviews",
                "truncate": "truncate hg_editorial_private.online_reviews",
            }[command]
            try:
                with backend.engine.begin() as connection:
                    connection.execute(text(sql))
            except SQLAlchemyError:
                pass
            else:
                raise AssertionError("Append-only role permitted mutation")
        with backend.engine.connect() as connection:
            count = connection.execute(
                text("select count(*) from hg_editorial_private.online_reviews")
            ).scalar_one()
            assert count == 2
        print(json.dumps({"onlineEvents": 2, "reviewEvents": 4, "publicationReady": 0}))
    finally:
        backend.dispose()
        operator.dispose()


if __name__ == "__main__":
    run(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4]))
