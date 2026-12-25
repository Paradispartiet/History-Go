from unittest.mock import MagicMock

import app.core.database as database_module
from app.core.config import Settings
from app.core.database import Database, normalize_database_url


def test_normalize_database_url_uses_psycopg3() -> None:
    assert (
        normalize_database_url("postgresql://user:pass@example.com/db")
        == "postgresql+psycopg://user:pass@example.com/db"
    )
    assert (
        normalize_database_url("postgres://user:pass@example.com/db")
        == "postgresql+psycopg://user:pass@example.com/db"
    )


def test_normalize_database_url_preserves_explicit_driver() -> None:
    value = "postgresql+psycopg://user:pass@example.com/db"
    assert normalize_database_url(value) == value


def test_unconfigured_database_does_not_create_engine() -> None:
    database = Database(Settings(environment="test"))

    status = database.ping()

    assert status.configured is False
    assert status.ok is False
    assert status.detail == "not_configured"


def test_configured_database_ping_and_dispose(monkeypatch) -> None:
    engine = MagicMock()
    connection = engine.connect.return_value.__enter__.return_value
    monkeypatch.setattr(database_module, "create_engine", MagicMock(return_value=engine))
    database = Database(
        Settings(environment="test", database_url="postgresql://user:pass@example.com/db")
    )

    status = database.ping()
    database.dispose()

    assert status.configured is True
    assert status.ok is True
    connection.execute.assert_called_once()
    engine.dispose.assert_called_once()


def test_database_ping_reports_connection_failure(monkeypatch) -> None:
    monkeypatch.setattr(
        database_module,
        "create_engine",
        MagicMock(side_effect=OSError("down")),
    )
    database = Database(
        Settings(environment="test", database_url="postgresql://user:pass@example.com/db")
    )

    status = database.ping()

    assert status.configured is True
    assert status.ok is False
    assert status.detail == "unavailable:OSError"


def test_database_ping_logs_auth_failure_without_credentials(monkeypatch, caplog) -> None:
    from sqlalchemy.exc import OperationalError

    error = OperationalError(
        None,
        None,
        OSError("password authentication failed for user secret-user"),
    )
    monkeypatch.setattr(database_module, "create_engine", MagicMock(side_effect=error))
    database = Database(
        Settings(environment="test", database_url="postgresql://user:pass@example.com/db")
    )

    assert database.ping().detail == "unavailable:OperationalError"
    assert "database_authentication_failed" in caplog.text
    assert "secret-user" not in caplog.text


def test_repeated_auth_failures_do_not_reopen_connections_immediately(monkeypatch) -> None:
    from psycopg import OperationalError as DriverOperationalError

    database = Database(
        Settings(environment="test", database_url="postgresql://user:pass@example.com/db")
    )
    attempts = 0

    def failed_connect(*args, **kwargs):
        nonlocal attempts
        attempts += 1
        raise DriverOperationalError("password authentication failed for user test")

    monkeypatch.setattr(database.engine.dialect, "connect", failed_connect)
    for _ in range(5):
        status = database.ping()
        assert status.configured and not status.ok
        assert status.detail == "unavailable:OperationalError"
    assert attempts == 1
    database.dispose()


def test_cooldown_allows_one_new_probe_after_pooler_lockout(monkeypatch) -> None:
    from psycopg import OperationalError as DriverOperationalError

    time = 1000.0
    monkeypatch.setattr(database_module, "monotonic", lambda: time)
    database = Database(
        Settings(environment="test", database_url="postgresql://user:pass@example.com/db")
    )
    attempts = 0

    def blocked_connect(*args, **kwargs):
        nonlocal attempts
        attempts += 1
        raise DriverOperationalError("(ECIRCUITBREAKER) too many authentication failures")

    monkeypatch.setattr(database.engine.dialect, "connect", blocked_connect)
    assert not database.ping().ok
    time += 120
    assert not database.ping().ok
    assert attempts == 1
    time += 6
    assert not database.ping().ok
    assert attempts == 2
    assert not database.ping().ok
    assert attempts == 2
    database.dispose()


def test_other_connection_failures_do_not_start_auth_cooldown(monkeypatch) -> None:
    from psycopg import OperationalError as DriverOperationalError

    database = Database(
        Settings(environment="test", database_url="postgresql://user:pass@example.com/db")
    )
    attempts = 0

    def unreachable_connect(*args, **kwargs):
        nonlocal attempts
        attempts += 1
        raise DriverOperationalError("connection timed out")

    monkeypatch.setattr(database.engine.dialect, "connect", unreachable_connect)
    assert not database.ping().ok
    assert not database.ping().ok
    assert attempts == 2
    database.dispose()


def test_concurrent_readiness_and_api_connects_share_one_auth_failure(monkeypatch) -> None:
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from time import sleep

    from psycopg import OperationalError as DriverOperationalError

    database = Database(
        Settings(environment="test", database_url="postgresql://user:pass@example.com/db")
    )
    attempts = 0
    start = Barrier(8)

    def blocked_connect(*args, **kwargs):
        nonlocal attempts
        attempts += 1
        sleep(0.02)
        raise DriverOperationalError("password authentication failed")

    monkeypatch.setattr(database.engine.dialect, "connect", blocked_connect)

    def ping():
        start.wait(timeout=5)
        return database.ping().ok

    with ThreadPoolExecutor(max_workers=8) as executor:
        assert not any(executor.map(lambda _: ping(), range(8)))
    assert attempts == 1
    database.dispose()
