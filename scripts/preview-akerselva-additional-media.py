"""Second-pass exact photo candidates, no writes in checkout."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
from urllib.parse import urlencode, quote
import time
import sys
from html import unescape
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("media",ROOT/"scripts/preview-akerselva-media.py")
media=importlib.util.module_from_spec(spec)
spec.loader.exec_module(media)
R=ROOT/"docs/research/akerselva-nine-sites-20261210"
def api(params):
    return json.loads(media.get("https://commons.wikimedia.org/w/api.php?"+urlencode({"action":"query","format":"json","formatversion":2,**params}),2*1024*1024))
def metadata(title):
    page,=api({"titles":title,"prop":"imageinfo","iiprop":"url|size|sha1|mime|timestamp|extmetadata","iiextmetadatafilter":"Artist|LicenseShortName|LicenseUrl|Credit|DateTimeOriginal"})["query"]["pages"]
    if page.get("missing") or page["title"].replace("_"," ")!=title.replace("_"," "):
        raise ValueError("missing exact title")
    info,=page["imageinfo"]
    return info,info["extmetadata"]
def plain(value):
    return unescape(re.sub(r"<[^>]*>","",value)).strip()
def discover(row):
    j=api({"list":"categorymembers","cmtitle":row["category"],"cmtype":"file","cmlimit":50})
    files=j["query"]["categorymembers"]
    candidates=[]
    for entry in files:
        title=entry["title"]
        if title in row["excludeTitles"] or not title.lower().endswith((".jpg",".jpeg")):continue
        if len(candidates)>=row["maxCandidates"]:break
        candidates.append({"id":row["placeId"]+"_v38_category_"+str(len(candidates)+1),"placeId":row["placeId"],"role":row["role"],"title":title,"sourcePage":"https://commons.wikimedia.org/wiki/"+quote(title.replace(" ","_"),safe=":"),"approved":False,"categoryIdentityUnverified":True})
    return candidates
def download(row,out,old_hashes):
    info,meta=metadata(row["title"])
    license=plain(meta.get("LicenseShortName",{}).get("value",""))
    creator=plain(meta.get("Artist",{}).get("value",""))
    deed=meta.get("LicenseUrl",{}).get("value","")
    allowed=re.fullmatch(r"CC BY(?:-SA)? [1-4]\.[05](?: [a-zA-Z]{2})?",license,re.I) or license.casefold() in {"public domain","cc0","cc-zero","cc0 1.0"}
    if not allowed or not creator:
        raise ValueError("rights or creator unresolved: "+license)
    if license.lower().startswith("cc by") and not deed.startswith("https://creativecommons.org/licenses/"):
        raise ValueError("missing exact CC deed")
    if info["mime"]!="image/jpeg" or not 0<info["size"]<=media.MAX_BYTES:
        raise ValueError("unsupported original MIME/size")
    data=media.get(info["url"],media.MAX_BYTES)
    sha=hashlib.sha256(data).hexdigest()
    if sha in old_hashes:
        raise ValueError("not independent of existing place image")
    if len(data)!=info["size"] or not media.sha_matches(data,info["sha1"]):
        raise ValueError("original bytes differ from provider")
    w,h=media.jpeg_size(data)
    if (w,h)!=(info["width"],info["height"]):raise ValueError("dimensions differ")
    (out/(row["id"]+".jpg")).write_bytes(data)
    return {**row,"status":"downloaded_pending_review","originalUrl":info["url"],"originalSha256":sha,"bytes":len(data),"width":w,"height":h,"nativePortrait":h>w,"creator":creator,"license":license,"licenseUrl":deed,"providerMetadata":meta,"approved":False}
def main():
    if os.environ.get("GITHUB_ACTIONS")!="true" or os.environ.get("AKERSELVA_MEDIA_PREVIEW")!="1":raise SystemExit("CI preview only")
    phase=sys.argv[1] if len(sys.argv)>1 else "v38"
    if phase not in {"v38","v40"}:raise ValueError("unsupported phase")
    out=Path(os.environ["RUNNER_TEMP"]).resolve()/("akerselva-additional-media-preview" if phase=="v38" else "akerselva-v40-media-preview")
    if ROOT==out or ROOT in out.parents:raise SystemExit("outside checkout required")
    out.mkdir(parents=True,exist_ok=True)
    plan=json.loads((R/("place-media-candidates-"+phase+".json")).read_text())
    old=json.loads((R/"place-media-review-v36.json").read_text())
    hashes={x["sha256"] for x in old["candidates"]}
    if phase=="v40":
        prior=json.loads((R/"place-media-materialization-v39.json").read_text())
        hashes.update(x["originalSha256"] for x in prior["entries"])
    items=plan["candidates"][:]
    discoveries=[]
    for row in plan["categoryDiscovery"]:
        try:
            found=discover(row)
            items+=found
            discoveries.append({"category":row["category"],"found":[x["title"] for x in found]})
        except Exception as exc:discoveries.append({"category":row["category"],"error":str(exc)})
    results=[]
    seen=set()
    for row in items:
        if row["approved"] or not re.fullmatch("[a-z0-9_]+",row["id"]) or row["id"] in seen:raise ValueError("invalid candidate")
        seen.add(row["id"])
        try:results.append(download(row,out,hashes))
        except Exception as exc:results.append({**row,"status":"held","error":str(exc)})
        time.sleep(1)
    report={"status":"candidate_review_only","head":os.environ.get("GITHUB_SHA"),"discoveries":discoveries,"candidates":results,"downloaded":sum(x["status"]=="downloaded_pending_review" for x in results),"approved":0,"limits":plan["limits"]}
    (out/"result.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(report,ensure_ascii=False,indent=2))
    # Individual held candidates are expected research outcomes, not approvals.
    if not report["downloaded"]:raise SystemExit("no reusable originals fetched")
if __name__=="__main__":main()
