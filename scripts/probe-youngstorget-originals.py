#!/usr/bin/env python3
"""Read-only probes for the two already documented Youngstorget originals."""
import hashlib
import io
import json
import os
import urllib.request

MAX_BYTES = 32 * 1024 * 1024
try:
    from PIL import Image
except ImportError:
    Image = None
BASE = "https://upload.wikimedia.org/wikipedia/commons/"
FILES = [
    ("hero-original", "2/28/2019-08-23_Oslo_09_-_Youngstorget.jpg"),
    ("hero-display", "thumb/2/28/2019-08-23_Oslo_09_-_Youngstorget.jpg/1024px-2019-08-23_Oslo_09_-_Youngstorget.jpg"),
    ("front-candidate-original", "2/27/Anders_Svarstad_-_Youngstorget_-_1927_-_Oslo_Museum_-_OB.11032.jpg"),
    ("front-candidate-display", "thumb/2/27/Anders_Svarstad_-_Youngstorget_-_1927_-_Oslo_Museum_-_OB.11032.jpg/500px-Anders_Svarstad_-_Youngstorget_-_1927_-_Oslo_Museum_-_OB.11032.jpg"),
]
results = []
for role, suffix in FILES:
    url = BASE + suffix
    row = {"role": role, "url": url, "verified": False, "decoded": False}
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "HistoryGoImageAudit/1.0 (https://github.com/Paradispartiet/History-Go)"})
        with urllib.request.urlopen(req, timeout=20) as response:
            row.update(http_status=response.status, content_type=response.headers.get_content_type(), final_url=response.geturl())
            raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError("Source exceeds bounded download limit")
        if row["http_status"] != 200 or row["content_type"] != "image/jpeg" or not raw.startswith(b"\xff\xd8") or not raw.endswith(b"\xff\xd9"):
            raise ValueError("Not a complete JPEG response")
        row.update(bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(), verified=True)
        if Image is not None:
            with Image.open(io.BytesIO(raw)) as im:
                im.load()
                row.update(width=im.width, height=im.height, decoded=True, format=im.format)
        else:
            row["decode_note"] = "Pillow unavailable; JPEG signature and HTTP response only"
    except Exception as exc:
        row["error"] = str(exc)
    results.append(row)
report = {"schema": 1, "scope": "HTTP and image byte evidence only; no change, publication, or rights approval.", "results": results}
target = os.environ.get("YOUNGSTORGET_PROBE_REPORT", "youngstorget-image-probe.json")
with open(target, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
    f.write("\n")
print(json.dumps(report, ensure_ascii=False, indent=2))
