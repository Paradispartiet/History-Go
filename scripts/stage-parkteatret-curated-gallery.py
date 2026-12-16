"""Prepare reviewed gallery candidates from already downloaded Actions artifacts; no external downloads."""
import hashlib
import json
import shutil
from pathlib import Path
from PIL import Image
MAIN = set(map(int, "3265016,126009846,48237844,48238090,48237842,48237852,48237856,53772974,58170300,48250778,48250796,64729262,64729270,51902962,131912913,64729043,48237845,48237853,48237855,48237847,48238093,58170279,58170281,53772617,58170297,64729253,48650019,64729266".split(",")))
STANDUP = set(map(int, "46655942,46526013,46655941,46600595,46700812,46513093,46700843,46700778,46700797,46526007,46700873,46655940,46655944,46700788,46638650,46526008,46655938,46553060,46526006,46655934,46638824,46526002,46655924,46700786,55621234,55731462,55675468,55673575,55717946,55715271,55716679,55818970,55675075,55819026,55674059,55731521,55731434,55729878,55717952,55731507,55715342,55731452,55731467,55729883,55731563,55715363,55729887,55715370,55717973,55715355,55718004,55715361,55715372,55819056,55717964,55715367,55715379,55819196,55676147,55717988,55818978".split(",")))
EXPECTED = MAIN | STANDUP
assert len(EXPECTED) == 89
TARGET = Path("bilder/places/galleries/parkteatret/candidates")
REPORT = Path("reports/place-production/parkteatret-gallery-candidates-20261216.json")
found = {}
for manifest in sorted(Path("parkteatret-gallery-input").rglob("provenance.json")):
    data = json.loads(manifest.read_text(encoding="utf-8"))
    for row in data["rows"]:
        ident = int(row["pageId"])
        if ident not in EXPECTED or row["status"] != "staged":
            continue
        category = row["category"]
        if ident in MAIN and category != "Parkteatret, Oslo":
            raise ValueError("Unexpected main category")
        if ident in STANDUP and category not in {"Crap åppå park 2016","Crap åppå park 2017"}:
            raise ValueError("Unexpected standup category")
        for field in ("creator","license","licenseUrl","sourcePage","originalSha256","appSha256"):
            if not row.get(field):
                raise ValueError(f"Missing {field}: {ident}")
        root = manifest.parent.resolve()
        src = (root / row["appPath"]).resolve()
        original = (root / row["originalPath"]).resolve()
        if not src.is_relative_to(root) or not original.is_relative_to(root):
            raise ValueError("Invalid artifact path")
        raw = src.read_bytes()
        if hashlib.sha256(raw).hexdigest() != row["appSha256"]:
            raise ValueError(f"App checksum mismatch: {ident}")
        if hashlib.sha256(original.read_bytes()).hexdigest() != row["originalSha256"]:
            raise ValueError(f"Original checksum mismatch: {ident}")
        with Image.open(src) as im:
            im.load()
            if im.format != "WEBP" or list(im.size) != row["appDimensions"]:
                raise ValueError(f"Media mismatch: {ident}")
        if ident in found:
            if found[ident]["metadata"]["originalSha256"] != row["originalSha256"]:
                raise ValueError(f"Conflicting original: {ident}")
            continue
        found[ident] = {"metadata":row,"source":src}
if set(found) != EXPECTED:
    raise ValueError(f"Missing IDs: {sorted(EXPECTED-set(found))}")
seen = set()
rows = []
for ident, entry in sorted(found.items()):
    row = entry["metadata"]
    if row["originalSha256"] in seen:
        raise ValueError(f"Duplicate bytes across selected photos: {ident}")
    seen.add(row["originalSha256"])
    target = TARGET / f"commons-{ident}.webp"
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists() and target.read_bytes() != entry["source"].read_bytes():
        raise ValueError(f"Existing candidate conflicts: {target}")
    shutil.copyfile(entry["source"],target)
    rows.append({"sourceId":f"commons-{ident}","pageId":ident,"image":str(target),"section":"main" if ident in MAIN else ("standup2016" if row["category"].endswith("2016") else "standup2017"),"title":row["title"],"imageMeta":{"creator":row["creator"],"credit":row.get("attribution") or row["creator"],"license":row["license"],"licenseUrl":row["licenseUrl"],"sourcePage":row["sourcePage"],"description":row.get("description"),"date":row.get("date"),"transformation":row["transformation"],"originalSha256":row["originalSha256"],"sha256":row["appSha256"],"dimensions":row["appDimensions"]},"contactSheetReviewed":True,"fullResolutionEditorialReview":False,"runtimeRegistered":False})
REPORT.write_text(json.dumps({"schema":"history_go_gallery_candidate_handoff_v1","placeId":"parkteatret","status":"staged_not_registered","sourceRuns":[49730880816,49731246616],"count":len(rows),"originalsInDriveArchive":True,"mediaOwnerRule":"data/places/README_place_rounds.md section 15: media surface, not collections","rows":rows},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(f"Verified {len(rows)} images; staged only")
