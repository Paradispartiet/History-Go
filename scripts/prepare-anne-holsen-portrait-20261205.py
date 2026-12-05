"""Prepare Anne Holsen's documented portrait without modifying live app data.

Run from repository root with a network-enabled Python environment and Pillow.
The output must receive visual review and canonical People duplicate/claims review
before it is added to any live manifest. No generated or substitute portrait.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

TITLE = "File:Anne Bolette Holsen.jpg"
SOURCE = "https://commons.wikimedia.org/wiki/File:Anne_Bolette_Holsen.jpg"
ORIGINAL = "https://upload.wikimedia.org/wikipedia/commons/9/94/Anne_Bolette_Holsen.jpg"
EXPECTED_SIZE = (3249, 4900)
PERSON_ID = "anne_bolette_holsen"
USER_AGENT = "HistoryGoArchiveResearch/1.0 (Wikimedia historical portrait provenance)"

def fetch(url, maximum):
    request = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(request, timeout=90) as response:
        if not response.geturl().startswith("https://"):
            raise RuntimeError("Insecure redirect")
        content = response.read(maximum + 1)
    if len(content) > maximum:
        raise RuntimeError("Unexpected download size")
    return content

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    out = args.output_dir
    out.mkdir(parents=True, exist_ok=True)
    asset = out / (PERSON_ID + ".webp")
    meta = out / (PERSON_ID + ".provenance.json")
    if asset.exists() or meta.exists():
        raise RuntimeError("Refusing to overwrite an existing asset or provenance")
    api = "https://commons.wikimedia.org/w/api.php?" + urlencode({
        "action": "query", "titles": TITLE, "prop": "imageinfo",
        "iiprop": "url|size|sha1|mime|timestamp|extmetadata",
        "format": "json", "formatversion": 2,
    })
    pages = json.loads(fetch(api, 2_000_000))["query"]["pages"]
    if len(pages) != 1 or pages[0].get("title") != TITLE:
        raise RuntimeError("Unexpected Commons identity")
    info = pages[0]["imageinfo"][0]
    if (info["width"], info["height"]) != EXPECTED_SIZE or info["url"] != ORIGINAL:
        raise RuntimeError("Commons original changed; new review needed")
    if info["mime"] != "image/jpeg" or not (1_000_000 < info["size"] < 20_000_000):
        raise RuntimeError("Unexpected original MIME or size")
    original = fetch(ORIGINAL, 20_000_000)
    if len(original) != info["size"]:
        raise RuntimeError("Original byte size mismatch")
    sha1 = hashlib.sha1(original).hexdigest()
    # MediaWiki imageinfo may return base-36 SHA-1 rather than hexadecimal.
    expected_sha1 = info["sha1"].lower()
    if len(expected_sha1) == 40:
        matched = sha1 == expected_sha1
    else:
        matched = int(sha1, 16) == int(expected_sha1, 36)
    if not matched:
        raise RuntimeError("Commons original SHA-1 mismatch")
    with Image.open(io.BytesIO(original)) as source:
        if source.size != EXPECTED_SIZE or source.format != "JPEG":
            raise RuntimeError("Decoded original does not match catalog")
        portrait = ImageOps.exif_transpose(source).convert("RGB")
        portrait.thumbnail((900, 1350), Image.Resampling.LANCZOS)
        portrait.save(asset, format="WEBP", quality=87, method=6)
    with Image.open(asset) as check:
        if check.format != "WEBP" or check.width >= check.height:
            raise RuntimeError("Invalid portrait derivative")
        width, height = check.size
        check.verify()
    metadata = {
        "personId": PERSON_ID,
        "name": "Anne Bolette Holsen",
        "status": "prepared_pending_visual_and_canonical_profile_review",
        "source": "wikimedia_commons",
        "sourcePage": SOURCE,
        "originalUrl": ORIGINAL,
        "creator": "Ukjent fotograf",
        "credit": "Nasjonalbiblioteket / Wikimedia Commons",
        "license": "No known copyright restrictions",
        "licenseUrl": "https://www.flickr.com/commons/usage/",
        "rightsNote": "Commons reviewed Flickr rights 2015-06-13; original CC BY-SA 2.0 label uncertain. Not CC0.",
        "photographDate": None,
        "sourceRevisionTimestamp": info["timestamp"],
        "originalWidth": EXPECTED_SIZE[0],
        "originalHeight": EXPECTED_SIZE[1],
        "sourceSha1": sha1,
        "sourceSha256": hashlib.sha256(original).hexdigest(),
        "outputWidth": width,
        "outputHeight": height,
        "outputSha256": hashlib.sha256(asset.read_bytes()).hexdigest(),
        "transformation": "Nedskalert uten beskjæring, WebP",
        "reviewRequired": ["visual review", "canonical person identity", "relationship scope", "manifest and runtime integration"]
    }
    meta.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metadata, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
