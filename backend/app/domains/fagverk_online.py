from __future__ import annotations

import hashlib
import json
from typing import Any
from uuid import UUID

from sqlalchemy import Connection, text

from app.core.database import Database
from app.domains.fagverk_editorial import verify_worklist
from app.domains.fagverk_online_models import OnlineReview

# Shared by the operator importer and online writers; serializes cutover and append.
LOCK = "select pg_advisory_xact_lock(638450550)"
TABLE = "hg_editorial_private.online_reviews"


class ReviewConflict(ValueError):
    pass


class InvalidReview(ValueError):
    pass


def encode(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def digest(value: object) -> str:
    return hashlib.sha256(encode(value).encode()).hexdigest()


def online_table_exists(connection: Connection) -> bool:
    result = connection.execute(text("select to_regclass(:name)"), {"name": TABLE})
    return result.scalar() is not None


def _product(worklist: dict[str, Any], decision: dict[str, Any]) -> dict[str, Any]:
    for package in worklist["packages"]:
        if package["extensionDigest"] == decision["extensionDigest"]:
            for product in package["products"]:
                if product["id"] == decision["productId"]:
                    if not isinstance(product, dict):
                        raise InvalidReview("Invalid product")
                    return product
    raise InvalidReview("Unknown product")


def apply_event(
    worklist: dict[str, Any], decision: dict[str, Any], event: str, sequence: int
) -> None:
    product = _product(worklist, decision)
    if decision["expectedPrevious"] != product["expectedPrevious"]:
        raise ReviewConflict("Stale editorial decision")
    if decision["decision"] == "recommend-for-further-review" and (
        product["disposition"] != "proposed-extension"
        or any(value != "reviewer-reports-checked" for value in decision["checks"].values())
    ):
        raise InvalidReview("Unresolved checks or held product")
    product["latestReview"] = {
        **decision,
        "eventDigest": event,
        "sequence": sequence,
        "reviewerIdentityVerified": True,
    }
    product["expectedPrevious"] = event
    product["reviewStatus"] = decision["decision"]
    worklist["reviewHead"] = event
    counts = worklist["counts"]
    counts["reviewEvents"] += 1
    products = [p for package in worklist["packages"] for p in package["products"]]
    for key, status in (
        ("pending", "pending"),
        ("needsRevision", "needs-revision"),
        ("deferred", "defer"),
        ("recommendedForFurtherReview", "recommend-for-further-review"),
        ("rejected", "reject"),
    ):
        counts[key] = sum(p["reviewStatus"] == status for p in products)


def _load(
    connection: Connection,
) -> tuple[dict[str, Any], str, list[dict[str, Any]]]:
    row = connection.execute(
        text(
            "select archive_digest, worklist_text, worklist_sha256 "
            "from hg_editorial_private.register_snapshots order by sequence desc limit 1"
        )
    ).one_or_none()
    if row is None:
        raise InvalidReview("No verified register imported")
    anchor, raw, checksum = row
    if not isinstance(anchor, str) or not isinstance(raw, str) or not isinstance(checksum, str):
        raise ValueError("Invalid register snapshot row")
    verify_worklist(raw, checksum)
    worklist: dict[str, Any] = json.loads(raw)
    events: list[dict[str, Any]] = []
    previous = worklist["reviewHead"]
    if online_table_exists(connection):
        snapshots = connection.execute(
            text("select archive_digest, sequence from hg_editorial_private.register_snapshots")
        ).all()
        snapshot_order = {str(row[0]): int(row[1]) for row in snapshots}
        last_snapshot = 0
        rows = connection.execute(
            text(
                "select sequence, snapshot_digest, decision_digest, event_digest, "
                "previous, decision_text from hg_editorial_private.online_reviews "
                "order by sequence"
            )
        ).mappings()
        for row_data in rows:
            event = dict(row_data)
            decision = json.loads(event["decision_text"])
            body = {key: value for key, value in decision.items() if key != "reviewerId"}
            OnlineReview.model_validate(body)
            UUID(decision["reviewerId"])
            seq = len(events) + 1
            event_anchor = event["snapshot_digest"]
            anchor_sequence = snapshot_order.get(event_anchor, 0)
            expected = digest(
                {
                    "snapshot": event_anchor,
                    "sequence": seq,
                    "previous": previous,
                    "decision": decision,
                }
            )
            if (
                event["sequence"] != seq
                or not anchor_sequence
                or anchor_sequence < last_snapshot
                or anchor_sequence > snapshot_order[anchor]
                or event["previous"] != previous
                or event["decision_digest"] != digest(decision)
                or event["event_digest"] != expected
            ):
                raise ValueError("Online review chain mismatch")
            apply_event(worklist, decision, expected, seq)
            previous = expected
            last_snapshot = anchor_sequence
            events.append(event)
    return worklist, anchor, events


def read_online_worklist(database: Database) -> str:
    with database.engine.begin() as connection:
        connection.execute(text(LOCK))
        worklist, _, _ = _load(connection)
    return encode(worklist)


def record_online_review(
    database: Database, payload: OnlineReview, reviewer: UUID
) -> dict[str, Any]:
    decision = {**payload.model_dump(), "reviewerId": str(reviewer)}
    decision_hash = digest(decision)
    with database.engine.begin() as connection:
        connection.execute(text(LOCK))
        if not online_table_exists(connection):
            raise ValueError("Online review schema missing")
        worklist, anchor, events = _load(connection)
        for event in events:
            if event["decision_digest"] == decision_hash:
                return {
                    "receipt": {
                        "status": "already-recorded",
                        "eventDigest": event["event_digest"],
                        "publicationAllowed": False,
                    },
                    "worklist": worklist,
                }
        sequence = len(events) + 1
        previous = worklist["reviewHead"]
        event_digest = digest(
            {
                "snapshot": anchor,
                "sequence": sequence,
                "previous": previous,
                "decision": decision,
            }
        )
        apply_event(worklist, decision, event_digest, sequence)
        connection.execute(
            text(
                "insert into hg_editorial_private.online_reviews "
                "(sequence, snapshot_digest, decision_digest, event_digest, "
                "previous, decision_text) "
                "values (:sequence, :anchor, :decision, :event, :previous, :body)"
            ),
            {
                "sequence": sequence,
                "anchor": anchor,
                "decision": decision_hash,
                "event": event_digest,
                "previous": previous,
                "body": encode(decision),
            },
        )
    return {
        "receipt": {
            "status": "review-recorded",
            "eventDigest": event_digest,
            "reviewerIdentityVerified": True,
            "publicationAllowed": False,
        },
        "worklist": worklist,
    }
