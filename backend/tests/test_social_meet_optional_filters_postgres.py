"""Real PostgreSQL regression for nullable inbox and moderation state filters.

Run only against the dedicated empty loopback GitHub Actions service database.
The auth stub is intentionally minimal; this checks the repository SQL and
participant boundary, not Supabase Auth/REST itself.
"""

from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path
from urllib.parse import urlparse
from uuid import UUID, uuid4

import psycopg
import pytest
from psycopg import sql

from app.core.config import Settings
from app.core.database import Database
from app.domains.social_meet.moderation_models import ModerationQueueState
from app.domains.social_meet.moderation_repository import PostgresSocialMeetModerationRepository
from app.domains.social_meet.spotmeeting_models import SpotmeetingInviteState
from app.domains.social_meet.spotmeeting_repository import PostgresSpotmeetingInviteRepository

_TEST_URL = os.environ.get("HG_TEST_POSTGRES_URL")
pytestmark = pytest.mark.skipif(
    not _TEST_URL, reason="Requires dedicated disposable PostgreSQL service"
)


@pytest.fixture(scope="module")
def native_database() -> Generator[tuple[Database, UUID, UUID, UUID], None, None]:
    assert _TEST_URL is not None
    parsed = urlparse(_TEST_URL)
    assert parsed.hostname in {"127.0.0.1", "localhost"}
    assert parsed.path == "/hg_filter_test"
    with psycopg.connect(_TEST_URL, autocommit=True) as admin:
        assert admin.execute("select current_database()").fetchone() == ("hg_filter_test",)
        assert admin.execute("select to_regclass('public.hg_profiles')").fetchone() == (None,)
        admin.execute(
            """
            create role anon nologin;
            create role authenticated nologin;
            create schema auth;
            create table auth.users (id uuid primary key);
            create function auth.uid() returns uuid language sql stable as
            $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
            """
        )
        migrations = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
        for path in sorted(migrations.glob("0[01][0-9]_*.sql")):
            admin.execute(path.read_text(encoding="utf-8"))
        # Confirm that the canonical invitation migration was applied.
        assert admin.execute(
            "select to_regclass('public.hg_spotmeeting_invite_sync_seq')"
        ).fetchone() != (None,)
        backend_password = uuid4().hex
        admin.execute(
            sql.SQL("alter role history_go_backend login password {}").format(
                sql.Literal(backend_password)
            )
        )
        actor, peer, third = uuid4(), uuid4(), uuid4()
        profiles = [uuid4() for _ in range(3)]
        for user, profile_id in zip((actor, peer, third), profiles, strict=True):
            admin.execute("insert into auth.users(id) values(%s)", (user,))
            admin.execute(
                """
                insert into public.hg_profiles(user_id,profile_id,display_name)
                values(%s,%s,'fixture')
                """,
                (user, profile_id),
            )
        for sender, recipient, status in (
            (actor, peer, "pending"),
            (peer, actor, "completed"),
            (peer, third, "pending"),
        ):
            admin.execute(
                """
                insert into public.hg_spotmeeting_invites
                (created_by,target_user_id,context_type,context_id,context_title,
                 context_reason,source_surface,preset_message_id,status)
                values(%s,%s,'topic',%s,'Fixture','Fixture','test','meet_topic',%s)
                """,
                (sender, recipient, str(uuid4()), status),
            )
        admin.execute(
            """
            insert into public.hg_social_meet_reports
            (reporter_profile_id,reported_profile_id,reason_code)
            values(%s,%s,'spam')
            """,
            (profiles[0], profiles[1]),
        )
    db = Database(
        Settings(
            database_url=f"postgresql://history_go_backend:{backend_password}"
            f"@{parsed.hostname}:{parsed.port or 5432}/hg_filter_test"
        )
    )
    try:
        yield db, actor, peer, third
    finally:
        db.dispose()


def test_native_postgres_inbox_unfiltered_and_filtered_are_participant_scoped(
    native_database: tuple[Database, UUID, UUID, UUID],
) -> None:
    db, actor, _, third = native_database
    repo = PostgresSpotmeetingInviteRepository(db)
    records, has_more = repo.list_participant_invites(actor, cursor=0, limit=10, state=None)
    assert not has_more
    assert {record.state for record in records} == {
        SpotmeetingInviteState.PENDING,
        SpotmeetingInviteState.COMPLETED,
    }
    assert len(records) == 2
    pending, _ = repo.list_participant_invites(
        actor, cursor=0, limit=10, state=SpotmeetingInviteState.PENDING
    )
    assert len(pending) == 1 and pending[0].state is SpotmeetingInviteState.PENDING
    unrelated, _ = repo.list_participant_invites(third, cursor=0, limit=10, state=None)
    assert len(unrelated) == 1 and unrelated[0].invite_id not in {
        record.invite_id for record in records
    }


def test_native_postgres_moderation_queue_unfiltered_and_filtered(
    native_database: tuple[Database, UUID, UUID, UUID],
) -> None:
    db, _, _, _ = native_database
    repo = PostgresSocialMeetModerationRepository(db)
    unfiltered = repo.list_queue(state=None, limit=10)
    assert len(unfiltered) == 1
    assert unfiltered[0].state is ModerationQueueState.QUEUED
    filtered = repo.list_queue(state=ModerationQueueState.QUEUED, limit=10)
    assert [item.queue_item_id for item in filtered] == [item.queue_item_id for item in unfiltered]
    assert repo.list_queue(state=ModerationQueueState.CLOSED, limit=10) == []
