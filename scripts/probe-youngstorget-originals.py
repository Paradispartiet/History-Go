#!/usr/bin/env python3
"""Read-only verification of documented Youngstorget originals and display variants."""
import hashlib
import io
import json
import os
import sys
import urllib.error
import urllib.request
from PIL import Image, ImageFile

MAX_BYTES = 32 * 1024 * 1024
ImageFile.LOAD_TRUNCATED_IMAGES = False
ORIG = "https://upload.wikimedia.org/wikipedia/commons/"
THUMB = "https://thumb.wikimedia.org/wikipedia/commons/thumb/"
HERO = "2/28/2019-08-23_Oslo_09_-_Youngstorget.jpg"
FRONT = "2/27/Anders_Svarstad_-_Youngstorget_-_1927_-_Oslo_Museum_-_OB.11032.jpg"
FILES = [
    ("hero-original", ORIG + HERO, (2528, 856)),
    ("hero-display-1280", THUMB + HERO + "/1280px-" + HERO.split("/")[-1], (1280, 433)),
    ("hero-display-960", THUMB + HERO + "/960px-" + HERO.split("/")[-1], (960, 325)),
    ("front-original", ORIG + FRONT, (885, 1200)),
    ("front-display-500", THUMB + FRONT + "/500px-" + FRONT.split("/")[-1], (500, 678)),
]
def evidence(raw, expected, length=None):
    if len(raw) > MAX_BYTES:
        raise ValueError("Source exceeds bounded download limit")
    if length is not None and len(raw) != length:
        raise ValueError("HTTP body length differs from Content-Length")
    if not raw.startswith(b"\xff\xd8"):
        raise ValueError("Not a JPEG signature")
    # Some valid originals contain data after the JPEG EOI marker. A strict
    # endswith check rejects those incorrectly. Check actual full decode instead,
    # without permitting Pillow's truncated-image mode.
    with Image.open(io.BytesIO(raw)) as im:
        if im.format != "JPEG" or im.size != expected:
            raise ValueError(f"Unexpected format or dimensions: {im.format} {im.size}")
        im.verify()
    with Image.open(io.BytesIO(raw)) as im:
        im.load()
        return {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
                "width": im.width, "height": im.height, "format": im.format,
                "decoded": True, "ends_in_eoi": raw.endswith(b"\xff\xd9")}

def self_test():
    buf = io.BytesIO()
    Image.new("RGB", (32, 16), (30, 80, 120)).save(buf, "JPEG")
    original = buf.getvalue()
    assert evidence(original + b"trailing metadata", (32, 16))["decoded"]
    for bad, shape, length in [(original[:50], (32, 16), None),
                               (original, (16, 32), None),
                               (original, (32, 16), len(original)+1)]:
        try:
            evidence(bad, shape, length)
        except Exception:
            continue
        raise AssertionError("Invalid response unexpectedly accepted")
    print("JPEG evidence self-test passed")

def main():
    self_test()
    if "--self-test" in sys.argv:
        return
    results = []
    for role, url, expected in FILES:
        row = {"role": role, "url": url, "verified": False, "decoded": False}
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": "HistoryGoImageAudit/1.0 (https://github.com/Paradispartiet/History-Go)",
                "Accept": "image/jpeg", "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=20) as response:
                raw_length = response.headers.get("Content-Length")
                length = int(raw_length) if raw_length is not None else None
                row.update(http_status=response.status, content_type=response.headers.get_content_type(),
                           final_url=response.geturl(), content_length=length)
                if length is not None and length > MAX_BYTES:
                    raise ValueError("Declared body exceeds bounded download limit")
                raw = response.read(MAX_BYTES + 1)
            row.update(received_bytes=len(raw), jpeg_prefix=raw[:2].hex())
            if row["http_status"] != 200 or row["content_type"] != "image/jpeg":
                raise ValueError("Not an HTTP 200 JPEG response")
            row.update(evidence(raw, expected, length))
            row["verified"] = True
        except urllib.error.HTTPError as exc:
            row.update(http_status=exc.code, error=str(exc))
        except Exception as exc:
            row["error"] = str(exc)
        results.append(row)
    by_role = {r["role"]:r for r in results}
    originals = [by_role["hero-original"], by_role["front-original"]]
    display = [by_role["hero-display-1280"], by_role["hero-display-960"]]
    selected = next((x for x in display if x["verified"]), None)
    ready = (all(x["verified"] for x in originals) and selected is not None
             and by_role["front-display-500"]["verified"]
             and originals[0]["sha256"] != originals[1]["sha256"])
    report = {"schema": 3, "scope": "HTTP and image byte evidence only; no change or publication.",
              "pair_verified": ready, "chosen_hero_display": selected["url"] if selected else None,
              "results": results}
    target = os.environ.get("YOUNGSTORGET_PROBE_REPORT", "youngstorget-image-probe.json")
    with open(target, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))
if __name__ == "__main__":
    main()
