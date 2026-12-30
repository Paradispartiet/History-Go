from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import cast
from unittest.mock import MagicMock
from uuid import UUID, uuid4

import pytest

from app.core.database import Database
from app.domains.social_meet import spotmeeting_repository as repository_module
from app.domains.social_meet.abuse_models import InviteAbuseSnapshot
from app.domains.social_meet.spotmeeting_models import (
    CreateSpotmeetingInviteRequest,
    SpotmeetingContext,
    SpotmeetingContextType,
    SpotmeetingInviteRecord,
    SpotmeetingInviteState,
    SpotmeetingPresetId,
)
from app.domains.social_meet.spotmeeting_repository import PostgresSpotmeetingInviteRepository

NOW = datetime(2026, 7, 20, 17, 0, tzinfo=UTC)


def test_find_by_idempotency_key_maps_public_profile_ids() -> None:
    row = _joined_row()
    database, connection = _database_with_connect_results([_mapped_result(row)])
    repository = PostgresSpotmeetingInviteRepository(database)

    record = repository.find_by_idempotency_key(row["created_by"], "retry-key-0001")

    assert record is not None
    assert record.sender_profile_id == row["sender_profile_id"]
    assert record.recipient_profile_id == row["recipient_profile_id"]
    assert record.sync_version == 9
    statement = str(connection.execute.call_args.args[0])
    assert "hg_profiles sender" in statement
    assert "idempotency_key" in statement


def test_atomic_creation_rechecks_abuse_and_inserts_in_serializable_transaction(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database, connection = _database_with_connect_results([_mapped_result(_insert_row())])
    repository = PostgresSpotmeetingInviteRepository(database, require_discovery_pilot=False)
    sender_auth = uuid4()
    recipient_auth = uuid4()
    sender_profile = uuid4()
    recipient_profile = uuid4()

    monkeypatch.setattr(repository, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repository,
        "_find_by_idempotency_key_on_connection",
        lambda *args, **kwargs: None,
    )
    monkeypatch.setattr(repository, "_active_block_exists", lambda *args, **kwargs: False)
    repository._abuse_repository.get_invite_creation_snapshot_on_connection = MagicMock(  # type: ignore[method-assign]
        return_value=_snapshot()
    )

    result = repository.create_invite_atomic(
        sender_auth_user_id=sender_auth,
        sender_profile_id=sender_profile,
        recipient_auth_user_id=recipient_auth,
        recipient_profile_id=recipient_profile,
        request=_request(recipient_profile),
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )

    assert result.record is not None
    assert result.record.sender_profile_id == sender_profile
    assert result.record.recipient_profile_id == recipient_profile
    assert result.record.expires_at == NOW + timedelta(days=14)
    connection.exec_driver_sql.assert_called_once_with(
        "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE"
    )
    repository._abuse_repository.get_invite_creation_snapshot_on_connection.assert_called_once()
    params = connection.execute.call_args.args[1]
    assert params["idempotency_key"] == "retry-key-0001"
    assert params["preset_message_id"] == "compare_place_learning"


def test_atomic_creation_returns_idempotent_replay_before_abuse_recheck(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database, _ = _database_with_connect_results([])
    repository = PostgresSpotmeetingInviteRepository(database)
    record = _record()

    monkeypatch.setattr(repository, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repository,
        "_find_by_idempotency_key_on_connection",
        lambda *args, **kwargs: record,
    )

    result = repository.create_invite_atomic(
        sender_auth_user_id=record.sender_auth_user_id,
        sender_profile_id=record.sender_profile_id,
        recipient_auth_user_id=record.recipient_auth_user_id,
        recipient_profile_id=record.recipient_profile_id,
        request=_request(record.recipient_profile_id),
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )

    assert result.record == record
    assert result.replayed is True


def test_atomic_creation_rejects_idempotency_key_payload_mismatch(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database, _ = _database_with_connect_results([])
    repository = PostgresSpotmeetingInviteRepository(database)
    record = _record()

    monkeypatch.setattr(repository, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repository,
        "_find_by_idempotency_key_on_connection",
        lambda *args, **kwargs: record,
    )
    request = _request(record.recipient_profile_id).model_copy(
        update={
            "context": SpotmeetingContext(
                context_type=SpotmeetingContextType.PLACE,
                context_id="another_context",
                title="Another",
                reason="Different retry payload",
                source_surface="place_card",
            )
        }
    )

    result = repository.create_invite_atomic(
        sender_auth_user_id=record.sender_auth_user_id,
        sender_profile_id=record.sender_profile_id,
        recipient_auth_user_id=record.recipient_auth_user_id,
        recipient_profile_id=record.recipient_profile_id,
        request=request,
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )

    assert result.record is None
    assert result.failure_code == "idempotency_conflict"


def test_atomic_creation_fails_closed_on_profile_block_and_abuse_policy(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database, _ = _database_with_connect_results([])
    repository = PostgresSpotmeetingInviteRepository(database)
    sender = uuid4()
    recipient = uuid4()

    monkeypatch.setattr(repository, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: False)
    unavailable = repository.create_invite_atomic(
        sender_auth_user_id=uuid4(),
        sender_profile_id=sender,
        recipient_auth_user_id=uuid4(),
        recipient_profile_id=recipient,
        request=_request(recipient),
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )
    assert unavailable.failure_code == "recipient_unavailable"

    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repository,
        "_find_by_idempotency_key_on_connection",
        lambda *args, **kwargs: None,
    )
    monkeypatch.setattr(repository, "_active_block_exists", lambda *args, **kwargs: True)
    blocked = repository.create_invite_atomic(
        sender_auth_user_id=uuid4(),
        sender_profile_id=sender,
        recipient_auth_user_id=uuid4(),
        recipient_profile_id=recipient,
        request=_request(recipient),
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )
    assert blocked.failure_code == "recipient_unavailable"

    monkeypatch.setattr(repository, "_active_block_exists", lambda *args, **kwargs: False)
    repository._abuse_repository.get_invite_creation_snapshot_on_connection = MagicMock(  # type: ignore[method-assign]
        return_value=_snapshot(duplicate_active_invite=True)
    )
    duplicate = repository.create_invite_atomic(
        sender_auth_user_id=uuid4(),
        sender_profile_id=sender,
        recipient_auth_user_id=uuid4(),
        recipient_profile_id=recipient,
        request=_request(recipient),
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )
    assert duplicate.failure_code == "duplicate_active_invite"


def test_expiry_update_is_participant_scoped() -> None:
    database = MagicMock(spec=Database)
    engine = MagicMock()
    connection = MagicMock()
    result = MagicMock(rowcount=3)
    database.engine = engine
    engine.begin.return_value.__enter__.return_value = connection
    connection.execute.return_value = result
    repository = PostgresSpotmeetingInviteRepository(cast(Database, database))

    count = repository.expire_stale_for_participant(uuid4(), NOW)

    assert count == 3
    statement = str(connection.execute.call_args.args[0])
    assert "created_by = :user_id or target_user_id = :user_id" in statement
    assert "expires_at <= :now" in statement


def test_list_participant_invites_uses_monotonic_sync_cursor_and_lookahead() -> None:
    rows = [_joined_row(sync_version=8), _joined_row(sync_version=9)]
    database, connection = _database_with_connect_results([_all_mapped_result(rows)])
    repository = PostgresSpotmeetingInviteRepository(database)

    records, has_more = repository.list_participant_invites(
        uuid4(),
        cursor=4,
        limit=1,
        state=SpotmeetingInviteState.PENDING,
    )

    assert len(records) == 1
    assert records[0].sync_version == 8
    assert has_more is True
    params = connection.execute.call_args.args[1]
    assert params["cursor"] == 4
    assert params["fetch_limit"] == 2
    assert params["state"] == "pending"


def test_unfiltered_inbox_binds_optional_state_as_text() -> None:
    database, connection = _database_with_connect_results([_all_mapped_result([])])
    repository = PostgresSpotmeetingInviteRepository(database)

    assert repository.list_participant_invites(uuid4(), cursor=0, limit=10, state=None) == (
        [],
        False,
    )
    statement = str(connection.execute.call_args.args[0])
    assert "cast(:state as text) is null" in statement.lower()
    assert connection.execute.call_args.args[1]["state"] is None


def test_get_participant_invite_returns_none_for_missing_record() -> None:
    database, _ = _database_with_connect_results([_mapped_result(None)])
    repository = PostgresSpotmeetingInviteRepository(database)

    assert repository.get_participant_invite(uuid4(), uuid4()) is None


def test_transition_uses_state_and_version_compare_and_swap(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database = MagicMock(spec=Database)
    engine = MagicMock()
    connection = MagicMock()
    database.engine = engine
    engine.begin.return_value.__enter__.return_value = connection
    transition_result = MagicMock()
    transition_result.scalar_one_or_none.return_value = uuid4()
    connection.execute.return_value = transition_result
    repository = PostgresSpotmeetingInviteRepository(cast(Database, database))
    updated = _record(state=SpotmeetingInviteState.ACCEPTED, version=2, sync_version=10)
    monkeypatch.setattr(
        repository,
        "_get_participant_invite_on_connection",
        lambda *args, **kwargs: updated,
    )

    record = repository.transition_invite(
        auth_user_id=updated.recipient_auth_user_id,
        invite_id=updated.invite_id,
        current_state=SpotmeetingInviteState.PENDING,
        next_state=SpotmeetingInviteState.ACCEPTED,
        expected_version=1,
        now=NOW,
    )

    assert record == updated
    params = connection.execute.call_args.args[1]
    assert params["current_state"] == "pending"
    assert params["next_state"] == "accepted"
    assert params["expected_version"] == 1


def test_transition_returns_none_after_concurrent_change() -> None:
    database = MagicMock(spec=Database)
    engine = MagicMock()
    connection = MagicMock()
    database.engine = engine
    engine.begin.return_value.__enter__.return_value = connection
    result = MagicMock()
    result.scalar_one_or_none.return_value = None
    connection.execute.return_value = result
    repository = PostgresSpotmeetingInviteRepository(cast(Database, database))

    record = repository.transition_invite(
        auth_user_id=uuid4(),
        invite_id=uuid4(),
        current_state=SpotmeetingInviteState.PENDING,
        next_state=SpotmeetingInviteState.ACCEPTED,
        expected_version=1,
        now=NOW,
    )

    assert record is None


def test_profile_eligibility_requires_exact_auth_binding_consent_and_visibility() -> None:
    sender_auth = uuid4()
    recipient_auth = uuid4()
    sender_profile = uuid4()
    recipient_profile = uuid4()
    rows = [
        {
            "user_id": sender_auth,
            "profile_id": sender_profile,
            "profile_visibility": "discoverable",
            "consent_version": "social_meet_identity_v1",
            "deleted_at": None,
        },
        {
            "user_id": recipient_auth,
            "profile_id": recipient_profile,
            "profile_visibility": "discoverable",
            "consent_version": "social_meet_identity_v1",
            "deleted_at": None,
        },
    ]

    assert repository_module._profiles_are_eligible(
        rows,  # type: ignore[arg-type]
        sender_auth_user_id=sender_auth,
        sender_profile_id=sender_profile,
        recipient_auth_user_id=recipient_auth,
        recipient_profile_id=recipient_profile,
        supported_consent_version="social_meet_identity_v1",
    )
    rows[1]["profile_visibility"] = "paused"
    assert not repository_module._profiles_are_eligible(
        rows,  # type: ignore[arg-type]
        sender_auth_user_id=sender_auth,
        sender_profile_id=sender_profile,
        recipient_auth_user_id=recipient_auth,
        recipient_profile_id=recipient_profile,
        supported_consent_version="social_meet_identity_v1",
    )


def _database_with_connect_results(results: list[MagicMock]) -> tuple[Database, MagicMock]:
    database = MagicMock(spec=Database)
    engine = MagicMock()
    connection = MagicMock()
    database.engine = engine
    engine.connect.return_value.__enter__.return_value = connection
    connection.execute.side_effect = results
    return cast(Database, database), connection


def _mapped_result(row: dict[str, object] | None) -> MagicMock:
    result = MagicMock()
    result.mappings.return_value.one_or_none.return_value = row
    result.mappings.return_value.one.return_value = row
    return result


def _all_mapped_result(rows: list[dict[str, object]]) -> MagicMock:
    result = MagicMock()
    result.mappings.return_value.all.return_value = rows
    return result


def _request(recipient_profile_id: UUID) -> CreateSpotmeetingInviteRequest:
    return CreateSpotmeetingInviteRequest(
        recipient_profile_id=recipient_profile_id,
        context=SpotmeetingContext(
            context_type=SpotmeetingContextType.PLACE,
            context_id="factory_memory",
            title="Factory Memory",
            reason="Shared learning context",
            source_surface="place_card",
        ),
        preset_message_id=SpotmeetingPresetId.COMPARE_PLACE_LEARNING,
        idempotency_key="retry-key-0001",
    )


def _record(
    *,
    state: SpotmeetingInviteState = SpotmeetingInviteState.PENDING,
    version: int = 1,
    sync_version: int = 9,
) -> SpotmeetingInviteRecord:
    row = _joined_row(state=state.value, version=version, sync_version=sync_version)
    return SpotmeetingInviteRecord(
        invite_id=cast(UUID, row["id"]),
        sender_auth_user_id=cast(UUID, row["created_by"]),
        recipient_auth_user_id=cast(UUID, row["target_user_id"]),
        sender_profile_id=cast(UUID, row["sender_profile_id"]),
        recipient_profile_id=cast(UUID, row["recipient_profile_id"]),
        context_type=SpotmeetingContextType.PLACE,
        context_id="factory_memory",
        context_title="Factory Memory",
        context_reason="Shared learning context",
        source_surface="place_card",
        preset_message_id=SpotmeetingPresetId.COMPARE_PLACE_LEARNING,
        state=state,
        created_at=NOW,
        updated_at=NOW,
        expires_at=NOW + timedelta(days=14),
        version=version,
        sync_version=sync_version,
        idempotency_key="retry-key-0001",
    )


def _joined_row(
    *,
    state: str = "pending",
    version: int = 1,
    sync_version: int = 9,
) -> dict[str, object]:
    return {
        "id": uuid4(),
        "created_by": uuid4(),
        "target_user_id": uuid4(),
        "sender_profile_id": uuid4(),
        "recipient_profile_id": uuid4(),
        "context_type": "place",
        "context_id": "factory_memory",
        "context_title": "Factory Memory",
        "context_reason": "Shared learning context",
        "source_surface": "place_card",
        "preset_message_id": "compare_place_learning",
        "status": state,
        "created_at": NOW,
        "updated_at": NOW,
        "expires_at": NOW + timedelta(days=14),
        "version": version,
        "sync_version": sync_version,
        "idempotency_key": "retry-key-0001",
    }


def _insert_row() -> dict[str, object]:
    row = _joined_row()
    row.pop("sender_profile_id")
    row.pop("recipient_profile_id")
    return row


def _snapshot(*, duplicate_active_invite: bool = False) -> InviteAbuseSnapshot:
    return InviteAbuseSnapshot(
        sender_social_meet_started_at=NOW - timedelta(days=30),
        sender_minute_count=0,
        sender_hour_count=0,
        sender_day_count=0,
        pair_day_count=0,
        recipient_day_count=0,
        cancellation_day_count=0,
        duplicate_active_invite=duplicate_active_invite,
        last_declined_at=None,
        last_recipient_report_at=None,
        last_pair_block_at=None,
        unresolved_reports_against_sender=0,
    )


@pytest.mark.parametrize(
    ("enabled", "members", "expected_code"),
    [
        (None, "none", "recipient_unavailable"),
        (False, "both", "recipient_unavailable"),
        (True, "sender", "recipient_unavailable"),
        (True, "recipient", "recipient_unavailable"),
        (True, "both", None),
    ],
)
def test_production_invite_pilot_requires_both_profiles_in_live_gate(
    monkeypatch: pytest.MonkeyPatch,
    enabled: bool | None,
    members: str,
    expected_code: str | None,
) -> None:
    sender, recipient = uuid4(), uuid4()
    member_ids = {
        "none": [],
        "sender": [sender],
        "recipient": [recipient],
        "both": [sender, recipient],
    }[members]
    gate = (
        None
        if enabled is None
        else {
            "enabled": enabled,
            "rollout_percent": 0,
            "allowed_profile_ids": member_ids,
        }
    )
    database, connection = _database_with_connect_results([])

    def respond(statement: object, params: object) -> MagicMock:
        sql = str(statement)
        if "hg_social_meet_feature_flags" in sql:
            return _mapped_result(gate)
        if "insert into public.hg_spotmeeting_invites" in sql:
            return _mapped_result(_insert_row())
        raise AssertionError(f"Unexpected SQL: {sql}")

    connection.execute.side_effect = respond
    repository = PostgresSpotmeetingInviteRepository(database)
    monkeypatch.setattr(repository, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repository, "_find_by_idempotency_key_on_connection", lambda *args, **kwargs: None
    )
    monkeypatch.setattr(repository, "_active_block_exists", lambda *args, **kwargs: False)
    repository._abuse_repository.get_invite_creation_snapshot_on_connection = MagicMock(  # type: ignore[method-assign]
        return_value=_snapshot()
    )

    result = repository.create_invite_atomic(
        sender_auth_user_id=uuid4(),
        sender_profile_id=sender,
        recipient_auth_user_id=uuid4(),
        recipient_profile_id=recipient,
        request=_request(recipient),
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )
    assert result.failure_code == expected_code
    statements = [str(call.args[0]) for call in connection.execute.call_args_list]
    assert any("hg_social_meet_feature_flags" in statement for statement in statements)
    if expected_code:
        assert result.record is None
        assert not any("insert into public.hg_spotmeeting_invites" in s for s in statements)
    else:
        assert result.record is not None
        assert any("insert into public.hg_spotmeeting_invites" in s for s in statements)


def test_friend_invite_requires_fresh_friend_check_prior_to_insert(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.domains.social_meet.discovery_models import DiscoveryFeatureGate

    database, connection = _database_with_connect_results([])
    sender, recipient = uuid4(), uuid4()
    recipient_public, sender_public = uuid4(), uuid4()
    repo = PostgresSpotmeetingInviteRepository(
        database, require_discovery_pilot=False, friends_enabled=True
    )
    monkeypatch.setattr(repo, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repo, "_find_by_idempotency_key_on_connection", lambda *args, **kwargs: None
    )
    monkeypatch.setattr(repo, "_active_block_exists", lambda *args, **kwargs: False)
    repo._abuse_repository.get_invite_creation_snapshot_on_connection = MagicMock(  # type: ignore[method-assign]
        return_value=_snapshot()
    )
    monkeypatch.setattr(
        repository_module,
        "read_discovery_feature_gate",
        lambda *args, **kwargs: DiscoveryFeatureGate(True, 100, frozenset()),
    )
    check_friend = MagicMock(return_value=False)
    monkeypatch.setattr(repository_module, "friend_allowed", check_friend)
    request = _request(recipient_public)
    request = request.model_copy(
        update={"context": request.context.model_copy(update={"source_surface": "aha_friends"})}
    )
    result = repo.create_invite_atomic(
        sender_auth_user_id=sender,
        sender_profile_id=sender_public,
        recipient_auth_user_id=recipient,
        recipient_profile_id=recipient_public,
        request=request,
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )
    assert result.record is None
    assert result.failure_code == "recipient_unavailable"
    check_friend.assert_called_once_with(connection, sender, recipient_public)
    connection.exec_driver_sql.assert_called_once_with(
        "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE"
    )
    assert not connection.execute.called


def test_friend_invites_are_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    database, connection = _database_with_connect_results([])
    recipient_public, sender_public = uuid4(), uuid4()
    repo = PostgresSpotmeetingInviteRepository(database, require_discovery_pilot=False)
    request = _request(recipient_public)
    request = request.model_copy(
        update={"context": request.context.model_copy(update={"source_surface": "aha_friends"})}
    )
    monkeypatch.setattr(repo, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repo, "_find_by_idempotency_key_on_connection", lambda *args, **kwargs: None
    )
    result = repo.create_invite_atomic(
        sender_auth_user_id=uuid4(),
        sender_profile_id=sender_public,
        recipient_auth_user_id=uuid4(),
        recipient_profile_id=recipient_public,
        request=request,
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )
    assert result.failure_code == "recipient_unavailable"
    assert not connection.execute.called


@pytest.mark.parametrize("allowed", [False, True])
def test_friend_invite_keeps_canonical_preset_and_rechecks_both_rollout_gates(
    monkeypatch: pytest.MonkeyPatch,
    allowed: bool,
) -> None:
    from app.domains.social_meet.discovery_models import DiscoveryFeatureGate

    row = _insert_row()
    database, connection = _database_with_connect_results([_mapped_result(row)] if allowed else [])
    sender, recipient = uuid4(), uuid4()
    sender_public, recipient_public = uuid4(), uuid4()
    repo = PostgresSpotmeetingInviteRepository(
        database, require_discovery_pilot=False, friends_enabled=True
    )
    monkeypatch.setattr(repo, "_lock_profiles", lambda *args, **kwargs: [])
    monkeypatch.setattr(repository_module, "_profiles_are_eligible", lambda *args, **kwargs: True)
    monkeypatch.setattr(
        repo, "_find_by_idempotency_key_on_connection", lambda *args, **kwargs: None
    )
    monkeypatch.setattr(repo, "_active_block_exists", lambda *args, **kwargs: False)
    repo._abuse_repository.get_invite_creation_snapshot_on_connection = MagicMock(  # type: ignore[method-assign]
        return_value=_snapshot()
    )
    gate_calls: list[str] = []

    def read_gate(
        *args: object, feature_key: str = "spotmeeting_discovery"
    ) -> DiscoveryFeatureGate:
        gate_calls.append(feature_key)
        cohort = (
            {sender_public, recipient_public}
            if feature_key == "spotmeeting_discovery" or allowed
            else {sender_public}
        )
        return DiscoveryFeatureGate(True, 0, frozenset(cohort))

    monkeypatch.setattr(repository_module, "read_discovery_feature_gate", read_gate)
    fresh_friend = MagicMock(return_value=True)
    monkeypatch.setattr(repository_module, "friend_allowed", fresh_friend)
    request = _request(recipient_public)
    request = request.model_copy(
        update={"context": request.context.model_copy(update={"source_surface": "aha_friends"})}
    )
    result = repo.create_invite_atomic(
        sender_auth_user_id=sender,
        sender_profile_id=sender_public,
        recipient_auth_user_id=recipient,
        recipient_profile_id=recipient_public,
        request=request,
        supported_consent_version="social_meet_identity_v1",
        now=NOW,
    )
    assert gate_calls == ["spotmeeting_discovery", "spotmeeting_friends"]
    if allowed:
        assert result.record is not None
        fresh_friend.assert_called_once_with(connection, sender, recipient_public)
        params = connection.execute.call_args.args[1]
        assert params["source_surface"] == "aha_friends"
        assert params["preset_message_id"] == "compare_place_learning"
    else:
        assert result.failure_code == "recipient_unavailable"
        fresh_friend.assert_not_called()
        assert not connection.execute.called


@pytest.mark.parametrize(
    ("gate_enabled", "friend_ok", "expected"),
    [
        (False, True, False),
        (True, False, False),
        (True, True, True),
    ],
)
def test_friend_acceptance_rechecks_canonical_friend_and_both_gates(
    monkeypatch: pytest.MonkeyPatch,
    gate_enabled: bool,
    friend_ok: bool,
    expected: bool,
) -> None:
    from app.domains.social_meet.discovery_models import DiscoveryFeatureGate

    pending = replace(_record(), source_surface="aha_friends")
    accepted = replace(pending, state=SpotmeetingInviteState.ACCEPTED, version=2)
    database = MagicMock(spec=Database)
    connection = MagicMock()
    database.engine.begin.return_value.__enter__.return_value = connection
    connection.execute.return_value.scalar_one_or_none.return_value = pending.invite_id
    repository = PostgresSpotmeetingInviteRepository(cast(Database, database), friends_enabled=True)
    identities = MagicMock(side_effect=[pending, accepted])
    monkeypatch.setattr(repository, "_get_participant_invite_on_connection", identities)
    cohort = frozenset((pending.sender_profile_id, pending.recipient_profile_id))
    gate = MagicMock(
        side_effect=[
            DiscoveryFeatureGate(True, 0, cohort),
            DiscoveryFeatureGate(gate_enabled, 0, cohort),
        ]
    )
    monkeypatch.setattr(repository_module, "read_discovery_feature_gate", gate)
    projection = MagicMock(return_value=friend_ok)
    monkeypatch.setattr(repository_module, "friend_allowed", projection)

    result = repository.transition_invite(
        auth_user_id=pending.recipient_auth_user_id,
        invite_id=pending.invite_id,
        current_state=SpotmeetingInviteState.PENDING,
        next_state=SpotmeetingInviteState.ACCEPTED,
        expected_version=1,
        now=NOW,
        friend_acceptance=True,
    )

    assert (result is not None) is expected
    connection.exec_driver_sql.assert_called_once_with(
        "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE"
    )
    if gate_enabled:
        projection.assert_called_once_with(
            connection, pending.recipient_auth_user_id, pending.sender_profile_id
        )
    if expected:
        assert connection.execute.call_count == 1
    else:
        connection.execute.assert_not_called()
