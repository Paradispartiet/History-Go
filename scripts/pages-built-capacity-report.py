#!/usr/bin/env python3
"""Measure an actual Jekyll Pages tar locally; report only, never deploy."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path, PurePosixPath
import tarfile
import tempfile
import zipfile

TARGET_BYTES = 900_000_000


def require(condition, message):
    if not condition:
        raise ValueError(message)


def measure(archive):
    archive = Path(archive)
    groups = defaultdict(lambda: {"files": 0, "bytes": 0})
    entries = []
    seen = set()
    with tarfile.open(archive, mode="r:") as tar:
        for member in tar:
            name = member.name
            normalized = name.removeprefix("./")
            if normalized in ("", ".") and member.isdir():
                continue
            p = PurePosixPath(normalized)
            require(p.parts and not p.is_absolute() and ".." not in p.parts
                    and "\\" not in normalized
                    and not any(part in {".git", ".github"} for part in p.parts)
                    and p.as_posix() == normalized.rstrip("/"),
                    f"Unsafe archive member: {name}")
            require(p.as_posix() not in seen, f"Duplicate archive member: {name}")
            seen.add(p.as_posix())
            require(member.isfile() or member.isdir(), f"Non-regular archive member: {name}")
            if member.isdir():
                continue
            group = "/".join(p.parts[:2]) if p.parts[0] == "bilder" and len(p.parts) >= 3 else (
                p.parts[0] if len(p.parts) > 1 else "(root)")
            groups[group]["files"] += 1
            groups[group]["bytes"] += member.size
            entries.append({"path": p.as_posix(), "bytes": member.size, "group": group})
    require(entries, "empty built site archive")
    tar_bytes = archive.stat().st_size
    digest = hashlib.sha256()
    with archive.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    # GitHub's v3 upload-pages-artifact creates a single tar and then
    # upload-artifact DEFLATEs it at level 6. Measure the equivalent real
    # ZIP locally without sending ~1.4 GB to Actions storage.
    with tempfile.TemporaryDirectory() as tmp:
        zip_path = Path(tmp) / "pages-equivalent.zip"
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED,
                             compresslevel=6, allowZip64=True) as artifact:
            artifact.write(archive, arcname="artifact.tar")
        zip_bytes = zip_path.stat().st_size
        with zipfile.ZipFile(zip_path) as artifact:
            info = artifact.getinfo("artifact.tar")
            require(info.file_size == tar_bytes and len(artifact.infolist()) == 1,
                    "Equivalent archive contents differ")
    return {
        "schema": "history-go-pages-built-capacity-v1",
        "regular_files": len(entries),
        "site_payload_bytes": sum(row["bytes"] for row in entries),
        "tar_bytes": tar_bytes,
        "tar_sha256": digest.hexdigest(),
        "equivalent_zip_bytes": zip_bytes,
        "measurement": "actual Jekyll build tar, local equivalent ZIP DEFLATE 6; not a service upload receipt",
        "service_upload_measured": False,
        "target_bytes": TARGET_BYTES,
        "under_target": zip_bytes <= TARGET_BYTES,
        "minimum_reduction_bytes": max(0, zip_bytes - TARGET_BYTES),
        "release_authorized": False,
        "pages_exclusion_authorized": False,
        "groups": dict(sorted(groups.items())),
        "largest_files": sorted(entries, key=lambda row: (-row["bytes"], row["path"]))[:150],
        "entries": sorted(entries, key=lambda row: row["path"]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()
    report = measure(args.archive)
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                           encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k not in ("entries", "largest_files")},
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
