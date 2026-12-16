"""Read-only official brand source acquisition; never approves a logo."""
import hashlib
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, HTTPRedirectHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
HOSTS = {"oslobadstuforening.no", "bsmk.skolemusikk.no"}
MAX = 25 * 1024 * 1024
PLAN = ROOT / "docs/research/akerselva-nine-sites-20261210/brand-members-v79.json"
EXPECTED = {
    "oslo_badstuforening": ("sourcePage", "application/pdf", ".pdf"),
    "bjoelsen_skoles_musikkorps": ("sourceAsset", "image/jpeg", ".jpg"),
}

def check_url(url):
    u = urlsplit(url)
    if (u.scheme != "https" or u.hostname not in HOSTS
            or u.username or u.password or u.port not in (None, 443)):
        raise ValueError("unapproved official source URL")

class RestrictedRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(newurl)
        if urlsplit(newurl).hostname != urlsplit(req.full_url).hostname:
            raise ValueError("cross-host redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def acquire(url, expected_mime):
    check_url(url)
    req = Request(url, headers={"User-Agent": "HistoryGoMediaReview/1.0 (official source provenance)"})
    with build_opener(RestrictedRedirect()).open(req, timeout=30) as response:
        final = response.geturl()
        check_url(final)
        mime = response.headers.get_content_type()
        data = response.read(MAX + 1)
    if not data or len(data) > MAX or mime != expected_mime:
        raise ValueError("unexpected size or MIME: " + mime)
    if mime == "application/pdf" and not data.startswith(b"%PDF-"):
        raise ValueError("not a PDF")
    if mime == "image/jpeg" and not (data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9")):
        raise ValueError("not a complete JPEG")
    return data, final, mime

def main():
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("AKERSELVA_MEDIA_PREVIEW") != "1":
        raise SystemExit("disposable CI only")
    out = Path(os.environ["RUNNER_TEMP"]).resolve() / "akerselva-brand-source-preview"
    if out == ROOT or ROOT in out.parents:
        raise SystemExit("artifact must be outside checkout")
    out.mkdir(parents=True, exist_ok=True)
    rows = json.loads(PLAN.read_text())["newCandidates"]
    if len(rows) != len(EXPECTED) or {r["id"] for r in rows} != set(EXPECTED):
        raise ValueError("unexpected candidate population")
    results = []
    for row in rows:
        key, expected_mime, suffix = EXPECTED[row["id"]]
        url = row["logoCandidate"][key]
        result = {"id": row["id"], "sourceUrl": url, "approved": False}
        try:
            data, final, mime = acquire(url, expected_mime)
            file = row["id"] + suffix
            (out / file).write_bytes(data)
            result.update(status="downloaded_pending_visual_and_rights_review",
                          file=file, finalUrl=final, mime=mime,
                          bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
        except Exception as exc:
            result.update(status="held", error=str(exc))
        results.append(result)
    report = {"status": "candidate_originals_only", "head": os.environ.get("GITHUB_SHA"),
              "downloaded": sum(r["status"].startswith("downloaded") for r in results),
              "approved": 0, "candidates": results,
              "limits": ["No logo crop, visual identity or reuse rights verified.",
                         "No registry changes; inaccessible originals remain held."]}
    (out / "result.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
