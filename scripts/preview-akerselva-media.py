"""Read-only PR preview: download exact Commons originals and report provenance.
No active asset paths, no publication, no source metadata promotion.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen, HTTPRedirectHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "docs/research/akerselva-nine-sites-20261210/place-media-candidates-v35.json"
MAX_BYTES = 30 * 1024 * 1024
HEADERS = {"User-Agent": "HistoryGoMediaReview/1.0 (https://github.com/Paradispartiet/History-Go; provenance verification)"}
ALLOWED = {"commons.wikimedia.org", "upload.wikimedia.org"}

def check_url(url):
    u = urlparse(url)
    if u.scheme != "https" or u.hostname not in ALLOWED or u.username or u.password or u.port not in (None, 443):
        raise ValueError("unapproved source host")

class RestrictedRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def get(url, limit):
    check_url(url)
    with build_opener(RestrictedRedirect()).open(Request(url, headers=HEADERS), timeout=35) as response:
        check_url(response.geturl())
        body = response.read(limit + 1)
        if not body or len(body) > limit:
            raise ValueError("unexpected response size")
        return body

def jpeg_size(data):
    if not data.startswith(b"\xff\xd8"):
        raise ValueError("not a JPEG")
    i = 2
    while i < len(data):
        if data[i] != 255:
            raise ValueError("invalid JPEG marker")
        while i < len(data) and data[i] == 255:
            i += 1
        if i >= len(data):
            break
        marker = data[i]
        i += 1
        if marker in (0xd8, 0xd9, 0xda):
            break
        length = int.from_bytes(data[i:i+2], "big")
        if length < 2 or i + length > len(data):
            raise ValueError("invalid JPEG segment")
        if marker in (0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf):
            return (int.from_bytes(data[i+5:i+7], "big"), int.from_bytes(data[i+3:i+5], "big"))
        i += length
    raise ValueError("JPEG dimensions absent")

def sha_matches(data, expected):
    actual = hashlib.sha1(data).hexdigest()
    # MediaWiki may return hexadecimal or base36 SHA-1.
    return actual == expected.lower() or int(actual,16) == int(expected,36)

def fetch_candidate(item, out):
    title = item["title"]
    query = urlencode({"action":"query","format":"json","formatversion":2,"titles":title,
                       "prop":"imageinfo","iiprop":"url|size|sha1|mime|timestamp|extmetadata",
                       "iiextmetadatafilter":"Artist|LicenseShortName|LicenseUrl|Credit|DateTimeOriginal"})
    payload = json.loads(get("https://commons.wikimedia.org/w/api.php?"+query, 2*1024*1024))
    page, = payload["query"]["pages"]
    if page.get("missing") or page["title"].replace("_"," ") != title.replace("_"," "):
        raise ValueError("file title mismatch")
    info, = page["imageinfo"]
    if info["mime"] != "image/jpeg" or not 0 < info["size"] <= MAX_BYTES:
        raise ValueError("unexpected MIME/size")
    meta = info["extmetadata"]
    license = meta.get("LicenseShortName",{}).get("value","")
    if license.casefold() != item["license"].casefold():
        raise ValueError("license mismatch: "+license)
    # Keep raw provider credit as evidence; author spelling/attribution is a visual-review gate.
    if not meta.get("Artist",{}).get("value"):
        raise ValueError("missing artist attribution")
    data = get(info["url"], MAX_BYTES)
    if len(data) != info["size"] or not sha_matches(data,info["sha1"]):
        raise ValueError("original byte checksum/size mismatch")
    dims = jpeg_size(data)
    if dims != (info["width"],info["height"]):
        raise ValueError("dimension mismatch")
    file = item["id"] + ".jpg"
    (out/file).write_bytes(data)
    return {**item,"status":"downloaded_pending_visual_review","file":file,"originalUrl":info["url"],
            "originalTimestamp":info["timestamp"],"originalSha1":hashlib.sha1(data).hexdigest(),
            "sha256":hashlib.sha256(data).hexdigest(),"bytes":len(data),"dimensions":dims,
            "providerMetadata":meta,"approved":False,"changes":"none; original bytes"}

def main():
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("AKERSELVA_MEDIA_PREVIEW") != "1":
        raise SystemExit("disposable CI only")
    out=Path(os.environ["RUNNER_TEMP"]).resolve()/"akerselva-media-preview"
    if ROOT == out or ROOT in out.parents:
        raise SystemExit("artifact must be outside checkout")
    out.mkdir(parents=True,exist_ok=True)
    plan=json.loads(PLAN.read_text())
    rows=[]
    seen=set()
    for item in plan["candidates"]:
        if not re.fullmatch(r"[a-z0-9_]+",item["id"]) or item["id"] in seen or item["approved"]:
            raise ValueError("invalid candidate identity")
        seen.add(item["id"])
        try:
            rows.append(fetch_candidate(item,out))
        except Exception as e:
            rows.append({**item,"status":"blocked","error":str(e),"approved":False})
        time.sleep(1)
    report={"status":"not_activated","head":os.environ.get("GITHUB_SHA"),"candidates":rows,
            "downloaded":sum(x["status"]=="downloaded_pending_visual_review" for x in rows),
            "approved":0,"limitations":plan["limits"]}
    (out/"result.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(report,ensure_ascii=False,indent=2))
    if report["downloaded"] != len(rows):
        sys.exit(1)

if __name__ == "__main__":
    main()
