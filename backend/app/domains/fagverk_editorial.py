from __future__ import annotations

import hashlib
import json

from sqlalchemy import text

from app.core.database import Database


def verify_worklist(raw: str, digest: str) -> None:
    if hashlib.sha256(raw.encode("utf-8")).hexdigest() != digest:
        raise ValueError("Worklist digest mismatch")
    value = json.loads(raw)
    if (
        not isinstance(value, dict)
        or value.get("version") != 48
        or value.get("mode") != "editorial-worklist-not-publication-approval"
        or value.get("publicationAllowed") is not False
        or value.get("runtimeAllowed") is not False
        or value.get("independentApprovals") != 0
        or not isinstance(value.get("counts"), dict)
        or value["counts"].get("publicationReady") != 0
        or not isinstance(value.get("packages"), list)
    ):
        raise ValueError("Invalid editorial worklist")


def read_worklist(database: Database) -> str | None:
    from app.domains.fagverk_online import LOCK, _load, encode, online_table_exists

    with database.engine.begin() as connection:
        connection.execute(text(LOCK))
        row = connection.execute(
            text(
                "select worklist_text, worklist_sha256 "
                "from hg_editorial_private.register_snapshots "
                "order by sequence desc limit 1"
            )
        ).one_or_none()
        if row is not None and online_table_exists(connection):
            worklist, _, _ = _load(connection)
            return encode(worklist)
    if row is None:
        return None
    raw, digest = row
    if not isinstance(raw, str) or not isinstance(digest, str):
        raise ValueError("Invalid register row")
    verify_worklist(raw, digest)
    return raw
