"""Stage a bounded Commons gallery batch, with original bytes and attribution. Never activate runtime."""
import hashlib
import html
import io
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from PIL import Image, ImageOps

CATEGORY = os.environ["PARK_CATEGORY"]
SHARDS = int(os.environ["PARK_SHARDS"])
SHARD = int(os.environ["PARK_SHARD"])
assert CATEGORY in {"Parkteatret, Oslo", "Crap åppå park 2016", "Crap åppå park 2017"}
assert 1 <= SHARDS <= 8 and 0 <= SHARD < SHARDS
ROOT = Path("parkteatret-gallery-full")
ROOT.mkdir(exist_ok=True)
for sub in ("originals", "webp"):
    (ROOT / sub).mkdir(exist_ok=True)
API = "https://commons.wikimedia.org/w/api.php"
UA = "HistoryGoImageIntake/1.1 (https://github.com/Paradispartiet/History-Go)"
LIMIT = 500
MAX_BYTES = 24 * 1024 * 1024
SKIP = set()
PRIORITY = ["File:Parkteatret-oslo.jpg", "File:Parkteatret.jpg", "File:Oslo, Grünerløkka - no-nb digifoto 20151113 00220 NB MIT FNR 12824.jpg"]
LICENSE = {
    "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
    "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
    "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
    "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
    "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
    "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
}
def get(url, limit):
    host = urlparse(url).hostname
    if host not in {"commons.wikimedia.org", "upload.wikimedia.org"}:
        raise ValueError("Unexpected source host")
    req = Request(url, headers={"User-Agent": UA})
    with urlopen(req, timeout=35) as resp:
        if urlparse(resp.geturl()).hostname not in {"commons.wikimedia.org", "upload.wikimedia.org"}:
            raise ValueError("Unexpected redirect")
        data = resp.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Byte limit exceeded")
    return data

def api(**kw):
    return json.loads(get(API+"?"+urlencode({"format":"json","formatversion":2,"action":"query",**kw}), 12*1024*1024))

def value(meta, key):
    return meta.get(key, {}).get("value", "")
def plain(s):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", " ", s)).split())

def collect():
    members = []
    cont = {}
    while True:
        doc = api(list="categorymembers", cmtitle="Category:"+CATEGORY, cmtype="file", cmlimit="500", **cont)
        members += doc["query"]["categorymembers"]
        cont = doc.get("continue", {})
        if not cont:
            break
    return sorted(members, key=lambda m: (PRIORITY.index(m["title"]) if m["title"] in PRIORITY else len(PRIORITY), m["title"]))

rows = []
seen = set()
all_members = collect()
members = [m for m in all_members if m["pageid"] % SHARDS == SHARD]
for m in members:
    if sum(r["status"] == "staged" for r in rows) >= LIMIT:
        break
    title = m["title"]
    if title in SKIP:
        continue
    row = {"title": title, "pageId": m["pageid"], "category": CATEGORY, "runtimeRegistered": False}
    try:
        page = api(pageids=m["pageid"], prop="imageinfo", iiprop="url|size|sha1|mime|extmetadata")["query"]["pages"][0]
        ii = page["imageinfo"][0]
        meta = ii.get("extmetadata", {})
        short = plain(value(meta, "LicenseShortName"))
        lic = value(meta, "LicenseUrl")
        author = plain(value(meta, "Artist"))
        row.update(sourcePage=ii["descriptionurl"], downloadUrl=ii["url"], license=short,
                   licenseUrl=lic, creator=author, credit=plain(value(meta,"Credit")),
                   attribution=plain(value(meta,"Attribution")), description=plain(value(meta,"ImageDescription")),
                   date=plain(value(meta,"DateTimeOriginal")), originalDimensions=[ii["width"],ii["height"]],
                   sourceSha1=ii.get("sha1"))
        if plain(value(meta, "Restrictions")):
            raise ValueError("Additional usage restrictions need manual review")
        if short not in LICENSE or lic.replace("http://","https://").rstrip("/") != LICENSE[short].rstrip("/") or not author:
            raise ValueError("License or attribution needs manual review")
        if ii["mime"] not in {"image/jpeg","image/png","image/webp"} or ii["size"] > MAX_BYTES:
            raise ValueError("Unsupported media or exceeds batch size limit")
        raw = get(ii["url"], MAX_BYTES)
        sha1 = hashlib.sha1(raw).hexdigest()
        expected = ii.get("sha1", "")
        if not expected or int(expected,16 if len(expected)==40 and re.fullmatch("[0-9a-fA-F]{40}",expected) else 36)!=int(sha1,16):
            raise ValueError("Source SHA-1 mismatch")
        digest = hashlib.sha256(raw).hexdigest()
        if digest in seen:
            raise ValueError("Duplicate bytes within batch")
        with Image.open(io.BytesIO(raw)) as im:
            im.load()
            if list(im.size) != row["originalDimensions"]:
                raise ValueError("Source dimensions mismatch")
            app = ImageOps.exif_transpose(im).convert("RGB")
        app.thumbnail((1600,1600),Image.Resampling.LANCZOS)
        stem = str(m["pageid"])
        ext = {"image/jpeg":".jpg","image/png":".png","image/webp":".webp"}[ii["mime"]]
        orig = ROOT/"originals"/(stem+ext)
        out = ROOT/"webp"/(stem+".webp")
        orig.write_bytes(raw)
        app.save(out, "WEBP", quality=88, method=4)
        with Image.open(out) as check:
            check.load()
            assert check.size == app.size
        seen.add(digest)
        row.update(status="staged", originalPath=str(orig.relative_to(ROOT)), appPath=str(out.relative_to(ROOT)),
                   originalSha256=digest, appSha256=hashlib.sha256(out.read_bytes()).hexdigest(),
                   appDimensions=list(app.size), transformation="EXIF orientation, RGB, proportional downscale, WebP 88; no crop",
                   visualApproved=False)
    except Exception as e:
        row.update(status="held",error=str(e))
    rows.append(row)
    print(title, row["status"], row.get("error",""), flush=True)
    time.sleep(0.75)
manifest = {"schema":"history_go_parkteatret_gallery_intake_v1","category":CATEGORY,"categoryCount":len(all_members),"shard":SHARD,"shardCount":SHARDS,"assignedCount":len(members),
            "limit":LIMIT,"attempted":len(rows),"staged":sum(r["status"]=="staged" for r in rows),"rows":rows,
            "runtimeRegistered":False,"note":"Review subject, attribution, contextual use, and licenses before publication; no claim of current inventory."}
(ROOT/"provenance.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
if len(rows) != len(members):
    raise SystemExit("Incomplete shard; inspect provenance")
if not manifest["staged"]:
    raise SystemExit("No images staged; inspect provenance")
