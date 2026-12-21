from __future__ import annotations

import hashlib
import json
from typing import Any
from uuid import UUID

from sqlalchemy import Connection, text

from app.core.database import Database
from app.domains.fagverk_online import InvalidReview, ReviewConflict
from app.domains.fagverk_source_online_models import SourceReview

LOCK = "select pg_advisory_xact_lock(638450568)"


def encode(value: object) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=True, separators=(",", ":"))


def digest(value: object) -> str:
    return hashlib.sha256(encode(value).encode()).hexdigest()


def load_snapshot(raw: str, checksum: str, trusted: str) -> dict[str, Any]:
    if not trusted or hashlib.sha256(raw.encode()).hexdigest() != checksum or checksum != trusted:
        raise ValueError("Untrusted source register snapshot")
    w: dict[str, Any] = json.loads(raw)
    if (
        w.get("schema") != "hg-fagverk-source-editorial-register-v1"
        or any(
            w.get(k) is not False
            for k in ("publicationAllowed", "runtimeAllowed", "independentApproval")
        )
        or w.get("canonicalWrites") != 0
    ):
        raise ValueError("Unsafe snapshot")
    previous = "0" * 64
    # V66 uses Unicode JSON, unlike the online event format.
    for i, event in enumerate(w["events"], 1):
        v = {"seq": i, "previous": previous, "payload": event["payload"]}
        raw_event = json.dumps(v, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        expected = hashlib.sha256(raw_event.encode()).hexdigest()
        if event["seq"] != i or event["previous"] != previous or event["digest"] != expected:
            raise ValueError("Offline chain mismatch")
        previous = expected
    if w["head"] != previous:
        raise ValueError("Offline head mismatch")
    return w


def apply(w: dict[str, Any], decision: dict[str, Any], key: str, seq: int) -> None:
    if decision["expectedHead"] != w["head"]:
        raise ReviewConflict("Stale register head")
    for journal in w["journals"]:
        if journal["journalSha256"] != decision["journal"]:
            continue
        for item in journal["products"]:
            if item["id"] != decision["product"]:
                continue
            if item["expectedPrevious"] != decision["expectedPrevious"]:
                raise ReviewConflict("Stale product decision")
            if (
                decision["action"] == "recommend-for-further-review"
                and not journal["completeEvidenceVerified"]
            ):
                raise InvalidReview("Incomplete evidence")
            payload = {
                "type": "decision",
                "journal": decision["journal"],
                "product": decision["product"],
                "action": decision["action"],
                "reviewer": decision["reviewerId"],
                "reason": decision["reason"],
                "expectedPrevious": decision["expectedPrevious"],
            }
            event = {
                "seq": seq,
                "digest": key,
                "previous": w["head"],
                "payload": payload,
                "reviewerIdentityVerified": True,
            }
            item.update(reviewStatus=decision["action"], latestDecision=event, expectedPrevious=key)
            w["events"].append(event)
            w["head"] = key
            w["counts"]["events"] += 1
            w["counts"]["decisions"] += 1
            w["counts"]["pending"] = sum(
                p["reviewStatus"] == "pending"
                for j in w["journals"]
                for p in j["products"]
            )
            return
    raise InvalidReview("Unknown product")


def load(connection: Connection, trusted: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    snapshot = connection.execute(
        text(
            "select snapshot_text, snapshot_sha256 "
            "from hg_editorial_private.source_snapshot where singleton"
        )
    ).one_or_none()
    if snapshot is None:
        raise ValueError("No verified snapshot")
    w = load_snapshot(snapshot[0], snapshot[1], trusted)
    events: list[dict[str, Any]] = []
    rows = connection.execute(
        text(
            "select sequence,event_digest,previous,decision_text "
            "from hg_editorial_private.source_review_events order by sequence"
        )
    ).mappings()
    for row in rows:
        decision = json.loads(row["decision_text"])
        SourceReview.model_validate({k: v for k, v in decision.items() if k != "reviewerId"})
        UUID(decision["reviewerId"])
        seq = len(w["events"]) + 1
        key = digest(
            {"snapshot": trusted, "sequence": seq, "previous": w["head"], "decision": decision}
        )
        if (
            row["sequence"] != seq
            or row["previous"] != w["head"]
            or row["event_digest"] != key
        ):
            raise ValueError("Online chain mismatch")
        apply(w, decision, key, seq)
        events.append({"decision": decision, "eventDigest": key})
    return w, events


def read(database: Database, trusted: str) -> dict[str, Any]:
    with database.engine.begin() as conn:
        conn.execute(text(LOCK))
        w, _ = load(conn, trusted)
        return w


def record(
    database: Database, trusted: str, payload: SourceReview, reviewer: UUID
) -> dict[str, Any]:
    decision = {**payload.model_dump(), "reviewerId": str(reviewer)}
    with database.engine.begin() as conn:
        conn.execute(text(LOCK))
        w, events = load(conn, trusted)
        for event in events:
            if event["decision"] == decision:
                return {
                    "receipt": {
                        "status": "already-recorded",
                        "eventDigest": event["eventDigest"],
                        "publicationAllowed": False,
                    },
                    "worklist": w,
                }
        seq, previous = len(w["events"]) + 1, w["head"]
        key = digest(
            {"snapshot": trusted, "sequence": seq, "previous": previous, "decision": decision}
        )
        apply(w, decision, key, seq)
        conn.execute(
            text(
                "insert into hg_editorial_private.source_review_events "
                "(sequence,event_digest,previous,decision_text) "
                "values (:seq,:key,:previous,:body)"
            ),
            {"seq": seq, "key": key, "previous": previous, "body": encode(decision)},
        )
        return {
            "receipt": {
                "status": "recorded",
                "eventDigest": key,
                "reviewerIdentityVerified": True,
                "publicationAllowed": False,
            },
            "worklist": w,
        }
