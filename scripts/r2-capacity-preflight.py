#!/usr/bin/env python3
"""Read-only R2 migration capacity ledger. This report cannot authorize writes."""
import argparse
from collections import defaultdict
from hashlib import sha1, sha256
import json
from pathlib import Path, PurePosixPath
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
TARGET_BYTES = 900_000_000
EXTENSIONS = {".png", ".webp", ".jpg", ".jpeg", ".gif", ".svg", ".avif",
              ".ico", ".bmp", ".tif", ".tiff"}
TRANSFER_DOCS = ("R2_MEDIA_VERIFIED_PILOT.json",
                 "R2_MEDIA_LITERATURE_TRANSFER_20261209.json",
                 "R2_MEDIA_KUNST_TRANSFER_20261215.json")
APPROVAL_DOC = "R2_BATCH15_PUBLIC_DISTRIBUTION_APPROVAL_20261217.json"
HEX64 = re.compile(r"^[0-9a-f]{64}$")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def safe_path(path):
    p = PurePosixPath(path)
    return (p.parts[:1] == ("bilder",) and len(p.parts) >= 2
            and p.as_posix() == path and ".." not in p.parts
            and "\\" not in path and p.suffix.lower() in EXTENSIONS)


def inventory(root):
    root = Path(root).resolve()
    entries = subprocess.check_output(["git", "-C", str(root), "ls-files",
                                       "--stage", "-z", "--", "bilder"])
    rows = []
    seen = set()
    for entry in entries.split(b"\0"):
        if not entry:
            continue
        metadata, path_bytes = entry.split(b"\t", 1)
        path = path_bytes.decode("utf-8")
        if PurePosixPath(path).suffix.lower() not in EXTENSIONS:
            continue
        mode, blob, stage = metadata.decode("ascii").split()
        require(safe_path(path) and mode == "100644" and stage == "0"
                and path not in seen, f"Unsafe or unresolved index path: {path}")
        seen.add(path)
        file = root / path
        require(file.is_file() and not file.is_symlink() and file.resolve() == file,
                f"Unsafe or missing source file: {path}")
        data = file.read_bytes()
        size = len(data)
        require(size > 0, f"Empty source image: {path}")
        actual_blob = sha1(f"blob {size}\0".encode() + data).hexdigest()
        require(actual_blob == blob, f"Git blob mismatch: {path}")
        rows.append({"path": path, "bytes": size, "git_blob": blob,
                     "sha256": sha256(data).hexdigest(),
                     "group": PurePosixPath(path).parts[1] if len(PurePosixPath(path).parts) > 2
                     else "(root)"})
    return sorted(rows, key=lambda r: r["path"])


def read_evidence(root):
    def read(name):
        return json.loads((root / "docs" / name).read_text(encoding="utf-8"))

    def unpack(doc, name):
        rows = doc["images"]
        if isinstance(rows, dict):
            rows = [{"path": path, **row} for path, row in rows.items()]
        require(sum(row["bytes"] for row in rows) == doc["total_bytes"],
                f"Evidence total mismatch: {name}")
        return [{**row, "evidence_file": f"docs/{name}"} for row in rows]

    transfer = []
    for name in TRANSFER_DOCS:
        doc = read(name)
        require(doc.get("production_enabled") is False
                and type(doc.get("verification_run")) is int
                and doc["verification_run"] > 0 and doc.get("verified_at"),
                f"Historic transfer state changed: {name}")
        transfer.extend(unpack(doc, name))
    doc = read(APPROVAL_DOC)
    require(doc.get("approved_for_upload") is True
            and doc.get("preserve_github_originals") is True
            and doc.get("production_enabled") is False
            and doc.get("approved_for_pages_exclusion") is False
            and doc.get("category") == "godkjente-15-20261217"
            and doc.get("user_statement") and len(doc["images"]) == 15
            and doc["total_bytes"] == 7798688, "Batch15 approval state changed")
    return transfer, unpack(doc, APPROVAL_DOC)


def reconcile(rows, transfers, approvals, artifact_bytes):
    require(artifact_bytes is None or type(artifact_bytes) is int and artifact_bytes > 0,
            "Artifact size must be a positive measured byte count")
    by_path = {}
    for row in rows:
        path = row["path"]
        require(safe_path(path) and path not in by_path, f"Duplicate/unsafe inventory path: {path}")
        by_path[path] = row
    evidence = {}
    states = {s: {"files": 0, "bytes": 0} for s in
              ("historic_transfer", "approved_upload_pending", "rights_unreviewed")}
    for state, items in (("historic_transfer", transfers), ("approved_upload_pending", approvals)):
        for row in items:
            path = row["path"]
            require(path in by_path and path not in evidence, f"Ambiguous/unknown evidence: {path}")
            current = by_path[path]
            digest = row.get("sha256", "")
            require(isinstance(digest, str) and HEX64.fullmatch(digest)
                    and digest == current["sha256"] and type(row.get("bytes")) is int
                    and row["bytes"] == current["bytes"]
                    and row.get("git_blob", current["git_blob"]) == current["git_blob"]
                    and row.get("key") == f"media/v1/{digest}/{PurePosixPath(path).name}"
                    and row.get("approved_for_pages_exclusion", False) is False
                    and row.get("production_enabled", False) is False,
                    f"Evidence mismatch or premature activation: {path}")
            evidence[path] = (state, row.get("evidence_file"))
    output = []
    groups = defaultdict(lambda: {"files": 0, "bytes": 0, "review_bytes": 0})
    for row in rows:
        state, document = evidence.get(row["path"], ("rights_unreviewed", None))
        states[state]["files"] += 1
        states[state]["bytes"] += row["bytes"]
        group = groups[row["group"]]
        group["files"] += 1
        group["bytes"] += row["bytes"]
        if state == "rights_unreviewed":
            group["review_bytes"] += row["bytes"]
        output.append({**row, "state": state, "evidence_file": document,
                       "current_live_verified": False, "approved_for_pages_exclusion": False})
    queue = sorted(({"path": r["path"], "bytes": r["bytes"], "sha256": r["sha256"]}
                    for r in output if r["state"] == "rights_unreviewed"),
                   key=lambda r: (-r["bytes"], r["path"]))
    return {"schema": "history-go-r2-capacity-ledger-v1",
            "target_bytes": TARGET_BYTES, "measured_artifact_bytes": artifact_bytes,
            "capacity_pass": artifact_bytes <= TARGET_BYTES if artifact_bytes is not None else None,
            "minimum_reduction_bytes": max(0, artifact_bytes - TARGET_BYTES)
            if artifact_bytes is not None else None,
            "images": len(rows), "image_bytes": sum(r["bytes"] for r in rows),
            "states": states, "groups": dict(sorted(groups.items())),
            "pages_exclusion_bytes": 0, "production_enabled": False,
            "review_queue": queue, "rows": output}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", required=True, type=Path)
    parser.add_argument("--artifact-bytes", type=int,
                        help="Actual measured Pages artifact byte count (not predicted)")
    parser.add_argument("--require-capacity", action="store_true",
                        help="Exit 2 unless measured artifact fits the 900 MB release budget")
    args = parser.parse_args()
    report = reconcile(inventory(ROOT), *read_evidence(ROOT), args.artifact_bytes)
    report["source_commit"] = subprocess.check_output(
        ["git", "-C", str(ROOT), "rev-parse", "HEAD"], text=True).strip()
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                           encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items()
                      if k not in ("rows", "review_queue")}, ensure_ascii=False))
    return 2 if args.require_capacity and report["capacity_pass"] is not True else 0


if __name__ == "__main__":
    raise SystemExit(main())
