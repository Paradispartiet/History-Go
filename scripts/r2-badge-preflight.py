"""Read-only reconciliation of current badge inventory and historical R2 evidence.

Consumes fresh inventory artifacts from r2-media-pilot.py. Never uploads, changes
runtime settings, or interprets an integrity match as a license or approval.
"""
import argparse
import json
from pathlib import Path, PurePosixPath
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = (
    "R2_BADGE_APPROVAL_EVIDENCE_20261210.json",
    "R2_SCIENCE_ARTWORK_EVIDENCE_20261210.json",
    "R2_HISTORY_ARTWORK_EVIDENCE_20261212.json",
    "R2_KUNST_ARTWORK_EVIDENCE_20261212.json",
    "R2_REMAINING_PARENT_ARTWORK_EVIDENCE_20261212.json",
)
TRANSFER = (
    "R2_MEDIA_VERIFIED_PILOT.json",
    "R2_MEDIA_LITERATURE_TRANSFER_20261209.json",
)
HASH = re.compile(r"[a-f0-9]{64}")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def index_rows(rows, label):
    result = {}
    for row in rows:
        path = row["path"]
        require(path not in result, f"Duplicate {label} path: {path}")
        result[path] = row
    return result


def check_prior(current, prior):
    path = current["path"]
    values = [prior[k] for k in ("sha256", "registered_sha256") if prior.get(k) is not None]
    for digest in values:
        require(isinstance(digest, str) and HASH.fullmatch(digest)
                and digest == current["sha256"], f"SHA-256 mismatch: {path}")
    for field in ("bytes", "registered_bytes"):
        if prior.get(field) is not None:
            require(prior[field] == current["bytes"], f"Byte count mismatch: {path}")
    for field in ("key", "content_type"):
        if prior.get(field) is not None:
            require(prior[field] == current[field], f"{field} mismatch: {path}")
    return "matched_previous_digest" if values else "fresh_digest_no_prior_baseline"


def reconcile(inventory, transferred, evidence):
    active = index_rows(inventory, "inventory")
    old = index_rows(transferred, "transfer")
    pending = index_rows(evidence, "evidence")
    require(not (old.keys() & pending.keys()), "Transfer and pending evidence overlap")
    require(active.keys() == old.keys() | pending.keys(), "Evidence coverage differs from active inventory")
    output = []
    for path, row in sorted(active.items()):
        suffix = PurePosixPath(path).suffix.lower()
        require(suffix in {".webp", ".png"}, f"Unsupported format: {path}")
        require(row["content_type"] == {".webp": "image/webp", ".png": "image/png"}[suffix],
                f"Invalid MIME: {path}")
        require(isinstance(row["sha256"], str) and HASH.fullmatch(row["sha256"])
                and type(row["bytes"]) is int and row["bytes"] > 0
                and row["key"] == f"media/v1/{row['sha256']}/{PurePosixPath(path).name}"
                and "verified_url" not in row, f"Invalid inventory: {path}")
        is_old = path in old
        prior = old[path] if is_old else pending[path]
        if prior.get("category"):
            require(prior["category"] == row["category"], f"Category mismatch: {path}")
        status = check_prior(row, prior)
        if is_old:
            require(status == "matched_previous_digest", f"Missing transfer digest: {path}")
        # Preserve all original evidence. Report is not an authorization format.
        output.append({**row, "evidence_file": prior["evidence_file"],
                       "integrity": status,
                       "transfer_status": "previous_transfer_documented" if is_old else "not_transferred_in_evidence",
                       "rights_status": "not_reassessed" if is_old else "not_established_in_this_review",
                       "prior_evidence": prior,
                       "approved_for_new_upload": False,
                       "approved_for_pages_exclusion": False})
    return output


def promote_verified_kunst(evidence, transfer_doc, approval):
    """Reclassify only the five proven copies, retaining their historical review."""
    require(transfer_doc["production_enabled"] is False
            and transfer_doc["physical_ipad_acceptance"] is False
            and transfer_doc["preserve_github_originals"] is True
            and approval["approved_for_upload"] is True
            and approval["category"] == "kunst-originalillustrasjoner",
            "Kunst transfer state changed")
    rows = transfer_doc["images"]
    approved = index_rows(approval["images"], "Kunst approval")
    verified = index_rows(rows, "Kunst transfer")
    require(len(verified) == 5 and verified.keys() == approved.keys()
            and sum(row["bytes"] for row in rows) == transfer_doc["total_bytes"]
            == approval["total_bytes"] == 2673556, "Kunst transfer scope changed")
    pending = index_rows(evidence, "historical evidence")
    promoted = []
    for path, row in verified.items():
        require(path in pending, f"Missing historical Kunst evidence: {path}")
        require({k: v for k, v in row.items() if k != "verified_url"} == approved[path],
                f"Kunst approval mismatch: {path}")
        require(row["verified_url"] == transfer_doc["public_base"] + "/" + row["key"],
                f"Kunst public URL mismatch: {path}")
        prior = pending.pop(path)
        require(prior["evidence_file"] == "docs/R2_KUNST_ARTWORK_EVIDENCE_20261212.json"
                and check_prior(row, prior) == "matched_previous_digest",
                f"Kunst historical evidence mismatch: {path}")
        promoted.append({**row, "category": "kunst",
                         "evidence_file": "docs/R2_MEDIA_KUNST_TRANSFER_20261215.json",
                         "historical_review": prior})
    return list(pending.values()), promoted


def build_report(root, inventory_dir, source_commit):
    categories = {Path(p).stem for p in read_json(root / "data/badges/index.json")["files"]}
    inventory = []
    for category in sorted(categories):
        suffix = {"musikk": "", "film_tv": "-film-tv"}.get(category, "-" + category)
        report = read_json(inventory_dir / f"r2-media-inventory{suffix}.json")
        require(report["category"] == category and report["mode"] == "inventory"
                and report["source_commit"] == source_commit, f"Stale or invalid inventory: {category}")
        rows = report["images"]
        require(report["total_bytes"] == sum(x["bytes"] for x in rows), f"Incorrect inventory total: {category}")
        inventory.extend({**row, "category": category} for row in rows)
    evidence = []
    for name in EVIDENCE:
        doc = read_json(root / "docs" / name)
        require(doc["approved_for_upload"] is False and doc["approved_for_pages_exclusion"] is False
                and doc["physical_ipad_acceptance"] is False, f"Review state changed: {name}")
        rows = doc["files"] if "files" in doc else [doc["parent"], *doc["legacy_rows"], *doc["additional_rows"]]
        if "total_files" in doc:
            require(len(rows) == doc["total_files"], f"Evidence count mismatch: {name}")
        evidence.extend({**row, "evidence_file": "docs/" + name} for row in rows)
    transferred = []
    for name in TRANSFER:
        doc = read_json(root / "docs" / name)
        require(doc["production_enabled"] is False, f"Production state changed: {name}")
        rows = doc["images"]
        if isinstance(rows, dict):
            rows = [{"path": path, **row} for path, row in rows.items()]
        require(sum(row["bytes"] for row in rows) == doc["total_bytes"], f"Transfer total mismatch: {name}")
        transferred.extend({**row, "evidence_file": "docs/" + name} for row in rows)
    require(len(categories) == 19 and len(inventory) == 113
            and len(transferred) == 18 and len(evidence) == 95, "Reviewed snapshot scope changed")
    evidence, promoted = promote_verified_kunst(
        evidence, read_json(root / "docs" / "R2_MEDIA_KUNST_TRANSFER_20261215.json"),
        read_json(root / "docs" / "R2_KUNST_PUBLIC_DISTRIBUTION_APPROVAL_20261215.json"))
    transferred.extend(promoted)
    require(len(transferred) == 23 and len(evidence) == 90, "Updated transfer scope changed")
    rows = reconcile(inventory, transferred, evidence)
    remaining = [row for row in rows if row["transfer_status"] == "not_transferred_in_evidence"]
    groups = {}
    for category in sorted(categories):
        group = [row for row in remaining if row["category"] == category]
        groups[category] = {"remaining": len(group), "bytes": sum(row["bytes"] for row in group),
                            "png": sum(row["content_type"] == "image/png" for row in group),
                            "approved_for_new_upload": 0}
    return {"schema": "history-go-r2-badge-preflight-v1",
            "source_commit": source_commit, "mode": "read_only_evidence_reconciliation",
            "total": len(rows), "previous_transfer_documented": len(transferred),
            "remaining": len(remaining), "remaining_bytes": sum(row["bytes"] for row in remaining),
            "remaining_matched_previous_digest": sum(row["integrity"] == "matched_previous_digest" for row in remaining),
            "remaining_without_prior_digest": sum(row["integrity"] == "fresh_digest_no_prior_baseline" for row in remaining),
            "approved_for_new_upload": 0, "physical_ipad_acceptance": False,
            "production_enabled": False, "groups": groups, "images": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory-dir", required=True, type=Path)
    parser.add_argument("--report", required=True, type=Path)
    args = parser.parse_args()
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    report = build_report(ROOT, args.inventory_dir, commit)
    args.report.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k not in {"images", "groups"}}))


if __name__ == "__main__":
    main()
