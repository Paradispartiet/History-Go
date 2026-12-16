"""Exact archive catalogue lookup. Never downloads or approves image bytes."""
import json
import os
import sys
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "docs/research/akerselva-nine-sites-20261210/archive-metadata-preview-v102.json"
API = "https://store-search.dimu.org/api/solr/select"
FIELDS = (
    "identifier.id", "identifier.owner", "artifact.uniqueId", "artifact.type",
    "artifact.defaultMediaIdentifier", "artifact.ingress.title",
    "artifact.ingress.producer", "artifact.ingress.production.fromYear",
    "artifact.ingress.production.toYear", "artifact.ingress.license",
    "artifact.hasPictures"
)

def exact_match(response, owner, identifier):
    docs = response.get("response", {}).get("docs", [])
    matches = [d for d in docs if d.get("identifier.owner") == owner
               and d.get("identifier.id") == identifier]
    if len(matches) != 1:
        return {"status": "held", "reason": "exact archive ID not unique",
                "exactMatches": len(matches), "returnedRows": len(docs)}
    record = {k: matches[0][k] for k in FIELDS if k in matches[0]}
    return {"status": "metadata_retrieved_pending_review",
            "record": record, "approved": False,
            "licenseScope": "object_not_picture",
            "pictureLicenseVerified": False,
            "imageDownloaded": False}

def query(owner, identifier):
    # Inputs come only from the finite, reviewed archive-ID plan.
    params = {"q": 'identifier.id:"' + identifier + '"',
              "fq": "identifier.owner:" + owner,
              "fl": ",".join(FIELDS), "wt": "json", "rows": 10,
              "api.key": "demo"}
    req = Request(API + "?" + urlencode(params),
                  headers={"User-Agent": "HistoryGo-ArchiveMetadata/1.0",
                           "Accept": "application/json"})
    with urlopen(req, timeout=20) as response:
        raw = response.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        raise ValueError("metadata response exceeds bound")
    return exact_match(json.loads(raw), owner, identifier)

def self_test():
    doc = {"identifier.owner": "OMU", "identifier.id": "OB.K0233",
           "artifact.ingress.license": "CC BY-SA 3.0",
           "artifact.defaultMediaIdentifier": "fixture"}
    def payload(*docs):
        return {"response": {"docs": list(docs)}}
    result = exact_match(payload(doc), "OMU", "OB.K0233")
    assert result["status"] == "metadata_retrieved_pending_review"
    assert result["approved"] is False and result["imageDownloaded"] is False
    assert result["licenseScope"] == "object_not_picture" and result["pictureLicenseVerified"] is False
    assert exact_match(payload(doc), "NF", "OB.K0233")["status"] == "held"
    assert exact_match(payload(doc), "OMU", "OB.K0234")["status"] == "held"
    assert exact_match(payload(doc, doc), "OMU", "OB.K0233")["status"] == "held"
    assert exact_match(payload(), "OMU", "OB.K0233")["status"] == "held"
    missing = {k: v for k, v in doc.items() if k != "artifact.ingress.license"}
    assert exact_match(payload(missing), "OMU", "OB.K0233")["approved"] is False
    print("6 archive metadata controls passed")

def main():
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("Live catalogue lookup is CI preview only")
    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    out = Path(os.environ["RUNNER_TEMP"]).resolve() / "akerselva-archive-metadata-v102.json"
    if out == ROOT or ROOT in out.parents:
        raise SystemExit("Report must be outside checkout")
    candidates = []
    for row in plan["candidates"]:
        try:
            evidence = query(row["owner"], row["identifier"])
        except Exception as exc:
            evidence = {"status": "held", "reason": type(exc).__name__ + ": " + str(exc)[:300]}
        candidates.append({**row, **evidence, "approved": False, "imageDownloaded": False})
        time.sleep(1)
    report = {"status": "archive_metadata_review_only", "candidates": candidates,
              "retrieved": sum(c["status"] == "metadata_retrieved_pending_review" for c in candidates),
              "approved": 0, "downloadedImages": 0}
    output = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    out.write_text(output, encoding="utf-8")
    print(output)

if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        main()
