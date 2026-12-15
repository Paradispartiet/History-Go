"""Operator-only snapshot import. Never expose this as an HTTP endpoint."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from sqlalchemy import text

from app.core.config import get_settings
from app.core.database import Database
from app.domains.fagverk_editorial import verify_worklist
from app.domains.fagverk_online import LOCK, online_table_exists


def import_archive(database: Database, archive_path: Path, repo_root: Path) -> str:
    # Rebuild the projection from the verified source; never accept caller-supplied worklists.
    with tempfile.TemporaryDirectory() as folder:
        prepared = Path(folder) / "snapshot.json"
        subprocess.run(
            [
                "node",
                str(repo_root / "scripts/prepare-fagverk-postgres-snapshot.mjs"),
                str(archive_path.resolve()),
                str(prepared),
            ],
            check=True,
            timeout=120,
        )
        bundle = json.loads(prepared.read_text(encoding="utf-8"))
    verify_worklist(bundle["worklistText"], bundle["worklistSha256"])
    new_archive = json.loads(bundle["archiveText"])
    with database.engine.begin() as connection:
        connection.execute(text(LOCK))
        connection.execute(
            text("lock table hg_editorial_private.register_snapshots in exclusive mode")
        )
        previous = connection.execute(
            text(
                "select sequence, archive_digest, archive_text "
                "from hg_editorial_private.register_snapshots order by sequence desc limit 1"
            )
        ).one_or_none()
        sequence = 1
        if previous is not None:
            if previous.archive_digest == bundle["archiveDigest"]:
                return "already-imported"
            sequence = previous.sequence + 1
            old_archive = json.loads(previous.archive_text)
            for key in ("receipts", "reviews"):
                old: list[Any] = old_archive[key]
                if new_archive[key][: len(old)] != old:
                    raise ValueError("Archive history diverged; no snapshot written")
            if (
                online_table_exists(connection)
                and connection.execute(
                    text("select exists(select 1 from hg_editorial_private.online_reviews)")
                ).scalar_one()
                and new_archive["reviews"] != old_archive["reviews"]
            ):
                raise ValueError("Offline reviews frozen after online cutover")
        connection.execute(
            text(
                "insert into hg_editorial_private.register_snapshots "
                "(sequence, archive_digest, archive_text, worklist_text, worklist_sha256) "
                "values (:sequence, :digest, :archive, :worklist, :sha)"
            ),
            {
                "sequence": sequence,
                "digest": bundle["archiveDigest"],
                "archive": bundle["archiveText"],
                "worklist": bundle["worklistText"],
                "sha": bundle["worklistSha256"],
            },
        )
    return "imported"


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python -m app.domains.fagverk_import ARCHIVE REPO_ROOT")
    db = Database(get_settings())
    try:
        print(import_archive(db, Path(sys.argv[1]), Path(sys.argv[2])))
    finally:
        db.dispose()
