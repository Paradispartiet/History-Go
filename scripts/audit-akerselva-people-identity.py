"""Read-only People manifest identity audit."""
import json, os, re, unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def norm(x):
    s=unicodedata.normalize("NFKD",str(x or "").casefold())
    return re.sub(r"[^a-z0-9]+"," ","".join(c for c in s if not unicodedata.combining(c))).strip()
def rows(data):
    if isinstance(data,list):return data
    if isinstance(data,dict) and isinstance(data.get("people"),list):return data["people"]
    if isinstance(data,dict) and data.get("id"):return [data]
    raise ValueError("unrecognized people file")
def main():
    targets=json.loads((ROOT/"docs/research/akerselva-nine-sites-20261210/people-portrait-materialization-v42.json").read_text())["identityTargets"]
    names={t["id"]:{norm(x) for x in [t["id"],*t["aliases"]]} for t in targets}
    manifest=json.loads((ROOT/"data/people/manifest.json").read_text())
    seen=set();count=0;errors=[];matches={x:[] for x in names}
    base=(ROOT/"data/people").resolve()
    for raw in manifest["files"]:
        if raw in seen:continue
        seen.add(raw)
        try:
            f=(ROOT/"data"/raw).resolve()
            if not raw.startswith("people/") or base not in f.parents:raise ValueError("unsafe path")
            for row in rows(json.loads(f.read_text())):
                if not isinstance(row,dict) or not row.get("id"):raise ValueError("invalid People row")
                count+=1
                labels=[row.get(k) for k in ("id","name","fullName","full_name")]
                for k in ("aliases","alternateNames","alternative_names","aka"):
                    x=row.get(k,[])
                    if isinstance(x,str):labels.append(x)
                    elif isinstance(x,list):labels.extend(v for v in x if isinstance(v,str))
                actual={norm(x) for x in labels if x}
                for id,aliases in names.items():
                    if actual&aliases:matches[id].append({"path":"data/"+raw,"id":row["id"],"name":row.get("name"),"primaryPlace":row.get("placeId"),"image":row.get("image"),"cardImage":row.get("cardImage"),"matched":sorted(actual&aliases)})
        except Exception as exc:errors.append({"path":raw,"error":str(exc)})
    out={"status":"identity_audit_only","manifestFiles":len(seen),"personRows":count,"errors":errors,"matches":matches,"limits":["Exact normalized name/ID and explicit aliases; current main and ambiguous matches still require review. No automatic approvals."]}
    print(json.dumps(out,ensure_ascii=False,indent=2))
    (Path(os.environ["RUNNER_TEMP"])/"akerselva-people-identity-v42.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
    if errors:raise SystemExit("People audit incomplete")
if __name__=="__main__":main()
