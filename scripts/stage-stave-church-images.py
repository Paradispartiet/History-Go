#!/usr/bin/env python3
"""Stage licensed stave-church photographs for review; never edit runtime assets."""
import argparse
import hashlib
import io
import json
import re
import time
from pathlib import Path
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs/collections/stave-church-image-candidates.json"
MAX_BYTES = 30 * 1024 * 1024
REVIEW_LOCK = ROOT / "docs/collections/stave-church-image-review-04.json"

def source_url(name):
    if "/" in name or "\\" in name or not name.lower().endswith((".jpg", ".jpeg")):
        raise ValueError("Expected a Commons JPEG filename")
    name = name.replace(" ", "_")
    digest = hashlib.md5(name.encode("utf-8")).hexdigest()
    return f"https://upload.wikimedia.org/wikipedia/commons/{digest[0]}/{digest[:2]}/{quote(name, safe='')}"

def read_candidates():
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    rows = data["candidates"]
    if data["scope"] != "research_only_not_live_place_data" or len(rows) != 11:
        raise ValueError("Unexpected scope or count")
    if len({r["id"] for r in rows}) != 11:
        raise ValueError("Duplicate candidate IDs")
    for r in rows:
        if not re.fullmatch(r"[a-z0-9_]+", r["id"]):
            raise ValueError("Unsafe ID")
        source_url(r["commonsFile"])
        if not r["author"] or not r["licenseUrl"].startswith("https://creativecommons.org/licenses/by-sa/"):
            raise ValueError("Missing attribution")
        if r["originalDimensions"]["width"] < 1 or r["originalDimensions"]["height"] < 1:
            raise ValueError("Missing dimensions")
    return rows

def read_approved_lock(rows):
    review = json.loads(REVIEW_LOCK.read_text(encoding="utf-8"))
    approved = {r["id"]: r for r in review["items"] if r["decision"] == "accept_candidate"}
    if len(approved) != 11:
        raise ValueError("Expected eleven previously approved sources")
    for row in rows:
        if row["id"] in approved:
            lock = approved[row["id"]]
            if any(row[key] != lock[key] for key in ("commonsFile", "sourcePage", "author", "licenseUrl")):
                raise ValueError("Approved source or attribution changed: " + row["id"])
            if any(not re.fullmatch(r"[a-f0-9]{64}", lock[key]) for key in ("originalSha256", "cardSha256")):
                raise ValueError("Missing approved image hash")
    return approved

def verify_approved_bytes(result, approved):
    lock = approved.get(result["id"])
    if lock and any(result[key] != lock[key] for key in ("originalSha256", "cardSha256")):
        raise ValueError("Previously approved image bytes changed; require fresh visual review")
    return result

def fetch_original(url):
    request = Request(url, headers={"User-Agent": "HistoryGoStaveChurchReview/1.0 (+https://github.com/Paradispartiet/History-Go)", "Accept": "image/jpeg"})
    with urlopen(request, timeout=45) as response:
        if urlsplit(response.geturl()).hostname != "upload.wikimedia.org":
            raise ValueError("Unexpected download host")
        if response.headers.get_content_type() != "image/jpeg":
            raise ValueError("Unexpected content type")
        data = response.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES or not data.startswith(b"\xff\xd8"):
        raise ValueError("Invalid or oversized JPEG")
    return data

def prepare(row, out):
    from PIL import Image, ImageOps
    url = source_url(row["commonsFile"])
    data = fetch_original(url)
    with Image.open(io.BytesIO(data)) as img:
        if img.format != "JPEG":
            raise ValueError("Not a JPEG")
        expected = row["originalDimensions"]
        if img.size != (expected["width"], expected["height"]):
            raise ValueError(f"Source dimensions changed: {img.size}")
        img.load()
        image = ImageOps.exif_transpose(img).convert("RGB")
        image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        original = out / "originals" / (row["id"] + ".jpg")
        card = out / "cards" / (row["id"] + ".jpg")
        original.write_bytes(data)
        image.save(card, format="JPEG", quality=88, optimize=True)
        return {"id": row["id"], "name": row["name"], "originalUrl": url,
                "sourcePage": row["sourcePage"], "credit": row["credit"],
                "author": row["author"], "license": row["license"],
                "licenseUrl": row["licenseUrl"], "original": str(original.relative_to(out)),
                "originalSha256": hashlib.sha256(data).hexdigest(),
                "card": str(card.relative_to(out)), "cardSha256": hashlib.sha256(card.read_bytes()).hexdigest(),
                "cardDimensions": {"width": image.width, "height": image.height},
                "modifications": "EXIF orientation applied, resized without cropping, JPEG re-encoded, metadata omitted",
                "status": "downloaded_pending_visual_review"}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Validate inputs without network")
    parser.add_argument("--out", type=Path, default=Path("/tmp/historygo-stave-church-review"))
    args = parser.parse_args()
    rows = read_candidates()
    approved = read_approved_lock(rows)
    if args.check:
        print(f"Validated {len(rows)} candidate records (no downloads)")
        return
    out = args.out.resolve()
    if out == ROOT or ROOT in out.parents:
        raise ValueError("Review artifacts must be outside the repository")
    (out / "originals").mkdir(parents=True, exist_ok=True)
    (out / "cards").mkdir(parents=True, exist_ok=True)
    report = {"scope": "review_only_not_live", "images": [], "errors": []}
    for row in rows:
        try:
            report["images"].append(verify_approved_bytes(prepare(row, out), approved))
            print("Downloaded:", row["id"], flush=True)
        except Exception as exc:
            report["errors"].append({"id": row["id"], "error": str(exc)})
            print("Failed:", row["id"], str(exc), flush=True)
        time.sleep(1)
    (out / "review-manifest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(f"Downloaded {len(report['images'])}/{len(rows)}; visual review still required")
    if report["errors"]:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
