"""Recovery rehearsal in a disposable CI PostgreSQL database only."""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path

from sqlalchemy import text

from app.core.config import Settings
from app.core.database import Database
from app.domains.fagverk_backup import capture, restore_backup, write_backup
from app.domains.fagverk_online import digest, read_online_worklist


def run(root: Path) -> None:
    operator = Database(Settings(database_url=os.environ["EDITORIAL_TEST_OPERATOR_URL"]))
    backend = Database(Settings(database_url=os.environ["EDITORIAL_TEST_BACKEND_URL"]))
    try:
        with operator.engine.connect() as conn:
            assert conn.execute(text("select current_database()")).scalar_one() == "editorial_test"
        original = capture(operator)
        before = read_online_worklist(backend)
        assert len(original["snapshots"]) == 3
        assert len(original["reviews"]) == 2
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "private.json"
            checksum = write_backup(operator, path)
            assert path.stat().st_mode & 0o777 == 0o600
            try:
                write_backup(operator, path)
            except FileExistsError:
                pass
            else:
                raise AssertionError("Backup overwritten")
            try:
                restore_backup(operator, path, checksum, root)
            except ValueError as exc:
                assert "empty" in str(exc)
            else:
                raise AssertionError("Nonempty target accepted")
            assert capture(operator) == original
            # Destructive only in this isolated, explicitly named CI database.
            with operator.engine.begin() as conn:
                conn.execute(text("truncate hg_editorial_private.online_reviews"))
                conn.execute(
                    text(
                        "truncate hg_editorial_private.register_snapshots, "
                        "hg_editorial_private.online_reviews"
                    )
                )
            bad = json.loads(path.read_text())
            bad["reviews"][0]["event_digest"] = "0" * 64
            altered = Path(folder) / "altered.json"
            altered.write_text(json.dumps(bad))
            try:
                restore_backup(operator, altered, checksum, root)
            except ValueError as exc:
                assert "digest" in str(exc)
            else:
                raise AssertionError("Tampered backup accepted")
            bad.pop("backupDigest")
            bad_digest = digest(bad)
            bad["backupDigest"] = bad_digest
            altered.write_text(json.dumps(bad))
            try:
                restore_backup(operator, altered, bad_digest, root)
            except ValueError as exc:
                assert "chain" in str(exc)
            else:
                raise AssertionError("Invalid event chain accepted")
            with operator.engine.connect() as conn:
                for table in ("register_snapshots", "online_reviews"):
                    count = conn.execute(
                        text(f"select count(*) from hg_editorial_private.{table}")
                    ).scalar_one()
                    assert count == 0
            assert restore_backup(operator, path, checksum, root) == checksum
            assert read_online_worklist(backend) == before
            assert capture(operator) == original
        print(json.dumps({"snapshots": 3, "onlineEvents": 2, "recovery": "passed"}))
    finally:
        operator.dispose()
        backend.dispose()


if __name__ == "__main__":
    run(Path(sys.argv[1]))
