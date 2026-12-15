"""Private operator backup and restore; never exposed through HTTP."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy import text

from app.core.config import get_settings
from app.core.database import Database
from app.domains.fagverk_online import LOCK, _load, digest, encode

MAX_BYTES = 256 * 1024 * 1024
SNAPSHOTS = "hg_editorial_private.register_snapshots"
REVIEWS = "hg_editorial_private.online_reviews"


def _rows(rows: Any) -> list[dict[str, Any]]:
    result = []
    for row in rows:
        item = dict(row)
        item["created_at"] = item["created_at"].isoformat()
        result.append(item)
    return result


def capture(database: Database) -> dict[str, Any]:
    with database.engine.begin() as connection:
        connection.execute(text(LOCK))
        worklist, _, _ = _load(connection)
        snapshots = _rows(
            connection.execute(
                text(
                    "select sequence, archive_digest, archive_text, worklist_text, "
                    "worklist_sha256, created_at from "
                    f"{SNAPSHOTS} order by sequence"
                )
            ).mappings()
        )
        reviews = _rows(
            connection.execute(
                text(
                    "select sequence, snapshot_digest, decision_digest, event_digest, "
                    f"previous, decision_text, created_at from {REVIEWS} order by sequence"
                )
            ).mappings()
        )
        body = {
            "version": 58,
            "mode": "private-editorial-backup",
            "snapshots": snapshots,
            "reviews": reviews,
            "worklistDigest": digest(worklist),
            "publicationAllowed": False,
        }
    return {**body, "backupDigest": digest(body)}


def write_backup(database: Database, destination: Path) -> str:
    bundle = capture(database)
    raw = encode(bundle).encode("utf-8")
    if len(raw) > MAX_BYTES:
        raise ValueError("Backup exceeds configured limit")
    # Exclusive creation. No overwrite, no world-readable permissions.
    fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
    except BaseException:
        destination.unlink(missing_ok=True)
        raise
    return str(bundle["backupDigest"])


def _verify_snapshots(snapshots: list[dict[str, Any]], repo_root: Path) -> None:
    old_archive: dict[str, Any] | None = None
    for sequence, item in enumerate(snapshots, 1):
        if item["sequence"] != sequence:
            raise ValueError("Snapshot sequence mismatch")
        datetime.fromisoformat(item["created_at"])
        with tempfile.TemporaryDirectory() as folder:
            src = Path(folder) / "archive.json"
            result = Path(folder) / "prepared.json"
            src.write_text(item["archive_text"], encoding="utf-8")
            subprocess.run(
                [
                    "node",
                    str(repo_root / "scripts/prepare-fagverk-postgres-snapshot.mjs"),
                    str(src),
                    str(result),
                ],
                check=True,
                timeout=120,
            )
            prepared = json.loads(result.read_text(encoding="utf-8"))
        if (
            prepared["archiveDigest"] != item["archive_digest"]
            or prepared["worklistText"] != item["worklist_text"]
            or prepared["worklistSha256"] != item["worklist_sha256"]
        ):
            raise ValueError("Snapshot projection mismatch")
        archive = json.loads(item["archive_text"])
        if old_archive is not None:
            for key in ("receipts", "reviews"):
                if archive[key][: len(old_archive[key])] != old_archive[key]:
                    raise ValueError("Snapshot history diverged")
        old_archive = archive


def restore_backup(
    database: Database, source: Path, expected_digest: str, repo_root: Path
) -> str:
    if not source.is_file() or source.stat().st_size > MAX_BYTES:
        raise ValueError("Invalid backup size")
    bundle = json.loads(source.read_text(encoding="utf-8"))
    if not isinstance(bundle, dict):
        raise ValueError("Invalid backup")
    claimed = bundle.pop("backupDigest", None)
    if claimed != expected_digest or digest(bundle) != expected_digest:
        raise ValueError("Backup digest mismatch")
    if (
        bundle.get("version") != 58
        or bundle.get("mode") != "private-editorial-backup"
        or bundle.get("publicationAllowed") is not False
        or not isinstance(bundle.get("snapshots"), list)
        or not bundle["snapshots"]
        or not isinstance(bundle.get("reviews"), list)
    ):
        raise ValueError("Invalid backup contract")
    snapshots = bundle["snapshots"]
    reviews = bundle["reviews"]
    _verify_snapshots(snapshots, repo_root)
    with database.engine.begin() as connection:
        connection.execute(text(LOCK))
        connection.execute(text(f"lock table {SNAPSHOTS}, {REVIEWS} in exclusive mode"))
        for table in (SNAPSHOTS, REVIEWS):
            if connection.execute(text(f"select exists(select 1 from {table})")).scalar_one():
                raise ValueError("Restore target must be empty")
        for item in snapshots:
            connection.execute(
                text(
                    f"insert into {SNAPSHOTS} "
                    "(sequence, archive_digest, archive_text, worklist_text, "
                    "worklist_sha256, created_at) values "
                    "(:sequence, :archive_digest, :archive_text, :worklist_text, "
                    ":worklist_sha256, :created_at)"
                ),
                {**item, "created_at": datetime.fromisoformat(item["created_at"])},
            )
        for event in reviews:
            connection.execute(
                text(
                    f"insert into {REVIEWS} "
                    "(sequence, snapshot_digest, decision_digest, event_digest, "
                    "previous, decision_text, created_at) values "
                    "(:sequence, :snapshot_digest, :decision_digest, :event_digest, "
                    ":previous, :decision_text, :created_at)"
                ),
                {**event, "created_at": datetime.fromisoformat(event["created_at"])},
            )
        worklist, _, _ = _load(connection)
        if digest(worklist) != bundle["worklistDigest"]:
            raise ValueError("Restored worklist mismatch")
    return expected_digest


if __name__ == "__main__":
    if len(sys.argv) not in (3, 5):
        raise SystemExit("Usage: export FILE | restore FILE EXPECTED_DIGEST REPO_ROOT")
    db = Database(get_settings())
    try:
        if sys.argv[1] == "export" and len(sys.argv) == 3:
            print(write_backup(db, Path(sys.argv[2])))
        elif sys.argv[1] == "restore" and len(sys.argv) == 5:
            print(restore_backup(db, Path(sys.argv[2]), sys.argv[3], Path(sys.argv[4])))
        else:
            raise SystemExit("Invalid arguments")
    finally:
        db.dispose()
