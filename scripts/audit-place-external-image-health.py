#!/usr/bin/env python3
"""Read-only, bounded verification of external Place image references."""
import argparse
import collections
import hashlib
import io
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import warnings
import xml.etree.ElementTree as ET
from PIL import Image, ImageFile

FIELDS = ("image", "cardImage", "frontImage")
HOSTS = frozenset({
    "commons.wikimedia.org", "upload.wikimedia.org", "thumb.wikimedia.org",
    "media.snl.no", "mnd-assets.mynewsdesk.com", "res.cloudinary.com",
    "bitraf.no", "lokalhistoriewiki.no", "www.sintef.no",
})
MAX_BODY = 12 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 32_000_000
ImageFile.LOAD_TRUNCATED_IMAGES = False

def allowed(url):
    try:
        p = urllib.parse.urlsplit(url)
        return (p.scheme == "https" and p.hostname in HOSTS and
                p.port in (None, 443) and p.username is None and p.password is None)
    except ValueError:
        return False

def request_url(url):
    """Encode non-ASCII path/query bytes without changing existing escapes or delimiters."""
    if not allowed(url):
        raise ValueError("Unapproved HTTPS endpoint")
    p = urllib.parse.urlsplit(url)
    path = urllib.parse.quote(p.path, safe="/:@!$&'()*+,;=-._~%")
    query = urllib.parse.quote(p.query, safe="/?:@!$&'()*+,;=-._~%")
    return urllib.parse.urlunsplit((p.scheme, p.netloc, path, query, ""))

def group(url):
    try:
        host = urllib.parse.urlsplit(url).hostname
    except ValueError:
        return None
    return "wikimedia" if host and host.endswith(".wikimedia.org") else host

class RestrictedRedirect(urllib.request.HTTPRedirectHandler):
    max_redirections = 4
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed(newurl):
            raise ValueError("Redirect destination is not on the public-source allowlist")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def references(rows, place_ids=None):
    urls = {}
    filter_ids = set(place_ids) if place_ids else None
    for row in rows:
        if filter_ids is not None and row["id"] not in filter_ids:
            continue
        for field in FIELDS:
            url = row.get(field)
            if isinstance(url, str) and url.startswith(("https://", "http://")):
                urls.setdefault(url, []).append({"id":row["id"], "field":field})
    return urls

def decode(raw, mime):
    if not raw:
        raise ValueError("Empty image body")
    if mime == "image/svg+xml":
        if re.search(br"<!\s*(DOCTYPE|ENTITY)\b", raw, re.I):
            raise ValueError("SVG contains a document type or entity declaration")
        root = ET.fromstring(raw)
        if root.tag not in ("svg", "{http://www.w3.org/2000/svg}svg"):
            raise ValueError("Response is not SVG")
        return {"status":"svg_xml_valid", "format":"SVG", "decode_scope":"XML structure only, not rendered"}
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(raw)) as img:
            fmt, size = img.format, img.size
            img.verify()
        with Image.open(io.BytesIO(raw)) as img:
            img.load()
        return {"status":"ok" if mime.startswith("image/") else "ok_mime_review",
                "format":fmt, "width":size[0], "height":size[1],
                "decode_scope":"first frame fully decoded"}

def self_test():
    a = "https://upload.wikimedia.org/wikipedia/commons/2/28/x.jpg"
    assert allowed(a) and group(a) == "wikimedia"
    for bad in ("http://upload.wikimedia.org/x", "https://upload.wikimedia.org.evil.test/x",
                "https://user@upload.wikimedia.org/x", "https://upload.wikimedia.org:444/x",
                "https://127.0.0.1/x"):
        assert not allowed(bad), bad
    assert len(references([{"id":"a","image":a,"cardImage":a}])[a]) == 2
    assert references([{"id":"a","image":a}], ["b"]) == {}
    assert references([{"id":"a","image":a}], ["a"]) == {a:[{"id":"a","field":"image"}]}
    unicode_url = "https://commons.wikimedia.org/wiki/Special:Redirect/file/Østbanehallen_med_tiger_foran,_Oslo.jpg?width=1280"
    encoded = "https://commons.wikimedia.org/wiki/Special:Redirect/file/%C3%98stbanehallen_med_tiger_foran,_Oslo.jpg?width=1280"
    assert request_url(unicode_url) == encoded
    assert request_url(encoded) == encoded
    assert request_url("https://lokalhistoriewiki.no/thumb.php?f=%C3%B8%20å.jpg&width=400") == "https://lokalhistoriewiki.no/thumb.php?f=%C3%B8%20%C3%A5.jpg&width=400"
    try:
        request_url("https://example.org/Ø.png")
    except ValueError:
        pass
    else:
        raise AssertionError("Unapproved URL accepted")
    jpg = io.BytesIO()
    Image.new("RGB", (24,16), (20,80,140)).save(jpg, "JPEG")
    result = decode(jpg.getvalue(), "image/jpeg")
    assert result["status"] == "ok" and result["width"] == 24
    assert decode(jpg.getvalue(), "application/octet-stream")["status"] == "ok_mime_review"
    assert decode(b'<svg xmlns="http://www.w3.org/2000/svg"/>', "image/svg+xml")["status"] == "svg_xml_valid"
    for raw,mime in [(b"<html>not an image</html>","text/html"),
                     (b'<!DOCTYPE svg [<!ENTITY e "x">]><svg>&e;</svg>',"image/svg+xml"),
                     (jpg.getvalue()[:30],"image/jpeg")]:
        try:
            decode(raw,mime)
        except Exception:
            continue
        raise AssertionError("Invalid image accepted")
    print("External image URL, deduplication and decoding self-tests passed")

def run(args):
    with open(args.index, encoding="utf-8") as f:
        rows = json.load(f)
    if not isinstance(rows, list):
        raise TypeError("Expected array place index")
    if args.place_id:
        known = {row["id"] for row in rows}
        unknown = set(args.place_id) - known
        if unknown:
            raise ValueError("Unknown target place ID(s): " + ", ".join(sorted(unknown)))
    urls = references(rows, args.place_id)
    if args.place_id and not urls:
        raise ValueError("No external image URLs in requested places")
    # Sequential requests, with a shared Wikimedia cooldown even when the host changes.
    # A 429 or repeated upstream failure stops the respective provider for this run.
    opener = urllib.request.build_opener(RestrictedRedirect())
    start = time.monotonic()
    last = {}
    stopped = {}
    upstream_errors = collections.Counter()
    received = 0
    requested = 0
    results = []
    for url, refs in urls.items():
        row = {"url":url, "references":refs}
        provider = group(url)
        if not allowed(url):
            row.update(status="skipped_allowlist", reason="Unapproved HTTPS endpoint")
        elif provider in stopped:
            row.update(status="skipped_provider_backoff", reason=stopped[provider])
        elif (requested >= args.max_urls or received >= args.max_total_bytes or
              time.monotonic() - start >= args.max_seconds):
            row.update(status="skipped_budget", reason="Request, byte or wall-time cap")
        else:
            time.sleep(max(0, 1.0 - (time.monotonic() - last.get(provider, 0))))
            if time.monotonic() - start >= args.max_seconds:
                row.update(status="skipped_budget",reason="Wall-time cap")
                results.append(row)
                continue
            requested += 1
            last[provider] = time.monotonic()
            try:
                normalized = request_url(url)
                if normalized != url:
                    row["request_url"] = normalized
                req = urllib.request.Request(normalized, headers={
                    "User-Agent":"HistoryGoImageAudit/1.0 (https://github.com/Paradispartiet/History-Go)",
                    "Accept":"image/*,*/*;q=0.1", "Accept-Encoding":"identity"})
                with opener.open(req, timeout=10) as response:
                    mime = response.headers.get_content_type()
                    raw_length = response.headers.get("Content-Length")
                    length = int(raw_length) if raw_length is not None else None
                    row.update(http_status=response.status, final_url=response.geturl(),
                               content_type=mime, content_length=length)
                    cap = min(MAX_BODY, args.max_total_bytes-received)
                    if length is not None and length > cap:
                        row.update(status="skipped_large_body", reason="Declared response exceeds byte cap")
                    else:
                        chunks = []
                        size = 0
                        while size <= cap:
                            if time.monotonic() - start >= args.max_seconds:
                                break
                            chunk = response.read(min(65536, cap+1-size))
                            if not chunk:
                                break
                            chunks.append(chunk)
                            size += len(chunk)
                        received += size
                        row["received_bytes"] = size
                        if not row["http_status"] == 200:
                            row.update(status="http_error", reason="Expected HTTP 200")
                        elif size > cap or time.monotonic() - start >= args.max_seconds:
                            row.update(status="skipped_budget", reason="Response exceeded byte or wall-time cap")
                        elif length is not None and size != length:
                            row.update(status="incomplete_body", reason="Content-Length mismatch")
                        else:
                            raw = b"".join(chunks)
                            row["sha256"] = hashlib.sha256(raw).hexdigest()
                            try:
                                row.update(decode(raw, mime))
                            except Exception as exc:
                                row.update(status="invalid_or_unsupported_image",reason=str(exc)[:250])
            except urllib.error.HTTPError as exc:
                row.update(status="http_error", http_status=exc.code, reason=str(exc)[:250])
                if exc.code == 429:
                    stopped[provider] = "Provider rate limit; retry in a separate later run"
                    row["retry_after"] = exc.headers.get("Retry-After")
                elif exc.code >= 500:
                    upstream_errors[provider] += 1
                    if upstream_errors[provider] >= 3:
                        stopped[provider] = "Repeated server errors; retry later"
            except Exception as exc:
                row.update(status="network_or_redirect_error", reason=str(exc)[:250])
                upstream_errors[provider] += 1
                if upstream_errors[provider] >= 3:
                    stopped[provider] = "Repeated network/redirect errors; retry later"
        results.append(row)
    summary = dict(collections.Counter(r["status"] for r in results))
    report = {
        "schema":1, "scope":"Unique external image/cardImage/frontImage URLs from generated place index; diagnostic only. HTTP failures can be transient. No edits or deletion.",
        "commit":os.environ.get("GITHUB_SHA"), "places":len(rows),
        "target_place_ids":sorted(set(args.place_id or [])),
        "scope_mode":"selected_places" if args.place_id else "all_places",
        "targets_without_external_refs":sorted(set(args.place_id or []) - {ref["id"] for group in urls.values() for ref in group}),
        "references":sum(len(x) for x in urls.values()), "unique_urls":len(urls),
        "requests":requested, "received_bytes":received, "elapsed_seconds":round(time.monotonic()-start,1),
        "status_counts":summary, "results":results
    }
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(report,f,ensure_ascii=False,indent=2)
        f.write("\n")
    print(json.dumps({k:v for k,v in report.items() if k!="results"},ensure_ascii=False,indent=2))
    for r in results:
        if args.place_id:
            print(json.dumps(r,ensure_ascii=False))
        elif r["status"] not in ("ok","svg_xml_valid"):
            print(json.dumps({k:v for k,v in r.items() if k in ("url","request_url","references","status","http_status","reason")},ensure_ascii=False))

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--index", default="data/places/places_index.json")
    parser.add_argument("--output", default="place-external-image-health.json")
    parser.add_argument("--place-id", action="append", help="Restrict to a place ID; repeat for multiple places")
    parser.add_argument("--max-urls", type=int, default=180)
    parser.add_argument("--max-total-bytes", type=int, default=180*1024*1024)
    parser.add_argument("--max-seconds", type=int, default=480)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    self_test()
    if not args.self_test:
        if min(args.max_urls,args.max_total_bytes,args.max_seconds) <= 0:
            parser.error("Budgets must be positive")
        run(args)
