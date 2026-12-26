from __future__ import annotations

import logging
from dataclasses import dataclass
from threading import Lock
from time import monotonic
from typing import Any

from psycopg import OperationalError as DriverOperationalError
from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.engine import Dialect
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from sqlalchemy.pool import ConnectionPoolEntry

from app.core.config import Settings

logger = logging.getLogger(__name__)


def database_failure_category(exc: BaseException) -> str:
    """Classify known driver failures without exposing driver text."""
    original = exc.orig if isinstance(exc, OperationalError) else exc
    message = str(original).lower()
    sqlstate = getattr(original, "sqlstate", None)
    if (
        "ecircuitbreaker" in message
        or "too many authentication failures" in message
        or "circuit breaker open" in message
    ):
        category = "database_connection_blocked"
    elif sqlstate == "28P01" or "password authentication failed" in message:
        category = "database_authentication_failed"
    else:
        category = "database_unavailable"
    return category


def log_database_failure(exc: BaseException) -> None:
    """Emit a fixed category, never driver text, SQL, credentials or parameters."""
    logger.warning("%s", database_failure_category(exc))


@dataclass(frozen=True, slots=True)
class DatabaseStatus:
    configured: bool
    ok: bool
    detail: str


def normalize_database_url(raw_url: str) -> str:
    """Use psycopg 3 explicitly for standard PostgreSQL URLs."""

    value = raw_url.strip()
    if value.startswith("postgres://"):
        return "postgresql+psycopg://" + value.removeprefix("postgres://")
    if value.startswith("postgresql://"):
        return "postgresql+psycopg://" + value.removeprefix("postgresql://")
    return value


class Database:
    """Lazy SQLAlchemy engine boundary shared by server-owned domains."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._engine: Engine | None = None
        self._connect_lock = Lock()
        self._blocked_until = 0.0

    @property
    def configured(self) -> bool:
        return self._settings.database_configured

    @property
    def engine(self) -> Engine:
        if not self.configured:
            raise RuntimeError("Database is not configured")
        if self._engine is None:
            assert self._settings.database_url is not None
            database_url = normalize_database_url(self._settings.database_url.get_secret_value())
            self._engine = create_engine(
                database_url,
                pool_pre_ping=True,
                pool_recycle=300,
            )
            if (
                self._engine.dialect.name == "postgresql"
                and self._engine.dialect.driver == "psycopg"
            ):
                event.listen(self._engine, "do_connect", self._connect_with_cooldown)
        return self._engine

    def _connect_with_cooldown(
        self,
        dialect: Dialect,
        _record: ConnectionPoolEntry,
        cargs: list[Any],
        cparams: dict[str, Any],
    ) -> Any:
        # Only new physical connections are serialized; established pool connections are unaffected.
        with self._connect_lock:
            if monotonic() < self._blocked_until:
                raise DriverOperationalError(
                    "database connection temporarily blocked (ECIRCUITBREAKER)"
                )
            try:
                return dialect.connect(*cargs, **cparams)
            except DriverOperationalError as exc:
                if database_failure_category(exc) in {
                    "database_authentication_failed",
                    "database_connection_blocked",
                }:
                    self._blocked_until = monotonic() + 125.0
                raise

    def ping(self) -> DatabaseStatus:
        if not self.configured:
            return DatabaseStatus(
                configured=False,
                ok=False,
                detail="not_configured",
            )

        try:
            with self.engine.connect() as connection:
                connection.execute(text("select 1"))
        except (SQLAlchemyError, OSError) as exc:
            log_database_failure(exc)
            return DatabaseStatus(
                configured=True,
                ok=False,
                detail=f"unavailable:{exc.__class__.__name__}",
            )

        return DatabaseStatus(configured=True, ok=True, detail="ok")

    def dispose(self) -> None:
        if self._engine is not None:
            self._engine.dispose()
            self._engine = None
