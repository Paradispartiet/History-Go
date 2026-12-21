import hashlib
import json
from copy import deepcopy
from typing import Any
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.domains import fagverk_source_online as online
from app.domains.fagverk_online import InvalidReview, ReviewConflict
from app.domains.fagverk_source_online_models import SourceReview

ZERO = "0" * 64
JOURNAL = "1" * 64


def snapshot() -> dict[str, Any]:
    payload = {"type": "journal", "journal": JOURNAL}
    body = {"seq": 1, "previous": ZERO, "payload": payload}
    head = online.digest(body)
    return {
        "schema": "hg-fagverk-source-editorial-register-v1",
        "publicationAllowed": False,
        "runtimeAllowed": False,
        "independentApproval": False,
        "canonicalWrites": 0,
        "head": head,
        "events": [{**body, "digest": head}],
        "journals": [
            {
                "journalSha256": JOURNAL,
                "completeEvidenceVerified": True,
                "products": [
                    {
                        "id": "mu-a1",
                        "reviewStatus": "pending",
                        "expectedPrevious": ZERO,
                    }
                ],
            }
        ],
        "counts": {"events": 1, "decisions": 0, "pending": 1},
    }


def checksum(w: dict[str, Any]) -> tuple[str, str]:
    raw = json.dumps(w, ensure_ascii=False)
    return raw, hashlib.sha256(raw.encode()).hexdigest()


def payload(w: dict[str, Any]) -> SourceReview:
    return SourceReview(
        expectedHead=w["head"],
        journal=JOURNAL,
        product="mu-a1",
        expectedPrevious=ZERO,
        action="defer",
        reason="  Review  ",
    )


def test_snapshot_and_gate() -> None:
    w = snapshot()
    raw, sha = checksum(w)
    assert online.load_snapshot(raw, sha, sha) == w
    with pytest.raises(ValueError, match="Untrusted"):
        online.load_snapshot(raw, sha, ZERO)
    for key, value in (
        ("publicationAllowed", True),
        ("head", ZERO),
        ("canonicalWrites", 1),
    ):
        broken = {**w, key: value}
        raw, sha = checksum(broken)
        with pytest.raises(ValueError):
            online.load_snapshot(raw, sha, sha)
    broken = deepcopy(w)
    broken["events"][0]["digest"] = ZERO
    raw, sha = checksum(broken)
    with pytest.raises(ValueError, match="chain"):
        online.load_snapshot(raw, sha, sha)


def test_review_validation() -> None:
    p = payload(snapshot())
    assert p.reason == "Review"
    with pytest.raises(ValidationError):
        SourceReview.model_validate({**p.model_dump(), "reviewerId": "client"})
    with pytest.raises(ValidationError):
        SourceReview.model_validate({**p.model_dump(), "reason": " "})


def test_apply_and_conflicts() -> None:
    w = snapshot()
    d = {**payload(w).model_dump(), "reviewerId": str(uuid4())}
    online.apply(w, d, "2" * 64, 2)
    assert w["counts"] == {"events": 2, "decisions": 1, "pending": 0}
    assert w["events"][-1]["reviewerIdentityVerified"]
    assert w["journals"][0]["products"][0]["reviewStatus"] == "defer"
    assert not w["publicationAllowed"]
    with pytest.raises(ReviewConflict):
        online.apply(w, d, "3" * 64, 3)
    with pytest.raises(ReviewConflict):
        online.apply(w, {**d, "expectedHead": w["head"]}, "3" * 64, 3)
    w = snapshot()
    w["journals"][0]["completeEvidenceVerified"] = False
    with pytest.raises(InvalidReview, match="Incomplete"):
        online.apply(w, {**d, "action": "recommend-for-further-review"}, ZERO, 2)
    for key, value in (("journal", ZERO), ("product", "mu-q1")):
        with pytest.raises(InvalidReview, match="Unknown"):
            online.apply(w, {**d, key: value}, ZERO, 2)


def test_load_replay_and_corruption() -> None:
    w = snapshot()
    raw, sha = checksum(w)
    d = {**payload(w).model_dump(), "reviewerId": str(uuid4())}
    key = online.digest(
        {
            "snapshot": sha,
            "sequence": 2,
            "previous": w["head"],
            "decision": d,
        }
    )
    row = {
        "sequence": 2,
        "previous": w["head"],
        "event_digest": key,
        "decision_text": online.encode(d),
    }
    conn = MagicMock()
    conn.execute.return_value.one_or_none.return_value = (raw, sha)
    conn.execute.return_value.mappings.return_value = [row]
    result, events = online.load(conn, sha)
    assert result["head"] == key
    assert events[0]["decision"] == d
    conn.execute.return_value.mappings.return_value = [{**row, "event_digest": ZERO}]
    with pytest.raises(ValueError, match="chain"):
        online.load(conn, sha)
    conn.execute.return_value.one_or_none.return_value = None
    with pytest.raises(ValueError, match="No verified"):
        online.load(conn, sha)


def test_record_and_read(monkeypatch: pytest.MonkeyPatch) -> None:
    w = snapshot()
    db = MagicMock()
    actor = uuid4()
    p = payload(w)
    load = MagicMock(return_value=(deepcopy(w), []))
    monkeypatch.setattr(online, "load", load)
    result = online.record(db, ZERO, p, actor)
    assert result["receipt"]["status"] == "recorded"
    assert result["worklist"]["events"][-1]["payload"]["reviewer"] == str(actor)
    decision = {**p.model_dump(), "reviewerId": str(actor)}
    load.return_value = (
        result["worklist"],
        [{"decision": decision, "eventDigest": result["receipt"]["eventDigest"]}],
    )
    assert online.record(db, ZERO, p, actor)["receipt"]["status"] == "already-recorded"
    assert online.read(db, ZERO) == result["worklist"]
