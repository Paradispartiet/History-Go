#!/usr/bin/env python3
"""Download the five gallery originals to a review directory, never to production."""
import argparse
import hashlib
import io
import json
import re
from pathlib import Path
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen
from xml.sax.saxutils import unescape
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 20_000_000
UA = "HistoryGo-AerialPhotoReview/1.0 (https://github.com/Paradispartiet/History-Go)"
def fetch(url, limit):
    with urlopen(Request(url, headers={"User-Agent": UA}), timeout=60) as response:
        return response.read(limit + 1)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    if output == ROOT or ROOT in output.parents:
        raise ValueError("Use a review directory outside the repository")
    output.mkdir(parents=True, exist_ok=False)
    source = (ROOT / "js/ui/place-card-round-gallery.js").read_text(encoding="utf-8")
    photos = json.loads(re.search(r"const aerialPhotos = Object\.freeze\((\{[\s\S]*?\})\);", source)[1])
    records = []
    for place, entries in photos.items():
        for index, photo in enumerate(entries, 1):
            filename = photo["file"]
            url = "https://commons.wikimedia.org/w/api.php?" + urlencode({
                "action":"query", "format":"json", "titles":"File:"+filename,
                "prop":"imageinfo", "iiprop":"url|sha1|size|mime|extmetadata"
            })
            pages = json.loads(fetch(url, 2_000_000))["query"]["pages"]
            info = next(iter(pages.values()))["imageinfo"][0]
            meta = info["extmetadata"]
            expected_license = "https://creativecommons.org/licenses/by-sa/" + photo["license"] + "/"
            license_url = meta["LicenseUrl"]["value"]
            if license_url.replace("http://","https://").rstrip("/") != expected_license.rstrip("/"):
                raise ValueError("License mismatch: " + filename)
            if info["mime"] != "image/jpeg" or info["size"] > LIMIT:
                raise ValueError("Unexpected source format or size: " + filename)
            original = "https://upload.wikimedia.org/wikipedia/commons/" + photo["dir"] + "/" + quote(filename, safe="")
            if info["url"].split("?")[0] != original:
                # Commons may use a different percent-encoding for punctuation.
                from urllib.parse import unquote
                if unquote(info["url"]) != unquote(original):
                    raise ValueError("Source URL mismatch: " + filename)
            payload = fetch(original, LIMIT)
            if len(payload) != info["size"] or not payload.startswith(b"\xff\xd8\xff"):
                raise ValueError("JPEG size/signature mismatch: " + filename)
            digest = hashlib.sha1(payload).hexdigest()
            archive_sha1 = info["sha1"]
            if digest != archive_sha1 and int(digest,16) != int(archive_sha1,36):
                raise ValueError("Source hash mismatch: " + filename)
            name = f"{place}_aerial_{index:02}.jpg"
            (output / name).write_bytes(payload)
            records.append({"placeId":place,"file":name,"sourceFile":filename,
                "sourcePage":"https://commons.wikimedia.org/wiki/File:"+quote(filename,safe=""),
                "originalUrl":original,"author":photo["author"],"caption":photo["caption"],
                "sourceArtistMetadata":unescape(meta.get("Artist",{}).get("value","")),
                "license":"CC BY-SA "+photo["license"],"licenseUrl":expected_license,
                "sha256":hashlib.sha256(payload).hexdigest(),"bytes":len(payload),
                "width":info["width"],"height":info["height"],
                "transformation":"none","publishable":False})
            # Full-frame app copies, with no upscaling or crop; originals stay intact.
            with Image.open(io.BytesIO(payload)) as original_image:
                if original_image.format != "JPEG" or original_image.size != (info["width"], info["height"]):
                    raise ValueError("Decoded source dimensions mismatch: " + filename)
                frame = ImageOps.exif_transpose(original_image).convert("RGB")
                variants = []
                for label, max_width in (("display", 1600), ("preview", 960)):
                    variant = frame.copy()
                    variant.thumbnail((max_width, max_width), Image.Resampling.LANCZOS)
                    target = output / (Path(name).stem + "_" + label + ".webp")
                    variant.save(target, format="WEBP", quality=88, method=6)
                    with Image.open(target) as check:
                        check.load()
                        if check.format != "WEBP" or check.size != variant.size:
                            raise ValueError("Invalid derived image: " + target.name)
                    data = target.read_bytes()
                    if len(data) >= len(payload):
                        raise ValueError("Derivative not smaller than original: " + target.name)
                    variants.append({"kind":label,"file":target.name,"width":variant.width,
                        "height":variant.height,"bytes":len(data),
                        "sha256":hashlib.sha256(data).hexdigest(),
                        "transformation":"EXIF orientation, full-frame downscale, WebP quality 88; no crop or upscaling"})
                    print("Optimized", target.name, variant.size, len(data), flush=True)
                records[-1]["variants"] = variants
            print("Verified", name, flush=True)
    (output/"provenance.json").write_text(json.dumps(records,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    # A review-only handoff: stable local fallback paths and immutable R2 keys.
    # No upload, credentials, activation or deletion in this workflow.
    handoff = []
    for record in records:
        for variant in record["variants"]:
            local = "bilder/places/aerial/" + variant["file"]
            key = "media/v1/" + variant["sha256"] + "/" + variant["file"]
            handoff.append({
                "placeId":record["placeId"],"kind":variant["kind"],
                "sourceFile":variant["file"],"localPath":local,"candidateR2Key":key,
                "sha256":variant["sha256"],"bytes":variant["bytes"],
                "width":variant["width"],"height":variant["height"],
                "contentType":"image/webp","sourcePage":record["sourcePage"],
                "credit":record["author"],"license":record["license"],
                "licenseUrl":record["licenseUrl"],"transformation":variant["transformation"],
                "state":"review_only_not_uploaded"
            })
    if len(handoff) != 10 or len({row["localPath"] for row in handoff}) != 10:
        raise ValueError("Expected ten unique derivative paths for the five-photo pilot")
    (output/"storage-handoff.json").write_text(json.dumps(handoff,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")

if __name__ == "__main__":
    main()
