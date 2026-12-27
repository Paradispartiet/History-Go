#!/usr/bin/env python3
"""Read-only inventory or protected create-only mirror of 91 licensed originals."""
import argparse
import importlib.util
import json
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parents[1]
MANIFEST="docs/R2_LICENSED_PLACE_ORIGINALS_20261227.json"
MANIFEST_SHA="751ed9258dc6294109b4ad17a430b69817bdbe1a36bdb81b625ac754a0f9c3e2"
SOURCE="565b5d2fd867c02e2676981c6650afcde5720bf1"
_spec=importlib.util.spec_from_file_location("original_mirror",ROOT/"scripts/r2-nature-originals-20261227.py")
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require
LICENSES={"CC BY-SA 4.0","CC BY-SA 3.0","Public domain","CC BY-SA 3.0 NO","CC BY-SA 2.0","CC BY 3.0","CC BY 2.0","CC BY 4.0","CC0","CC0 1.0"}

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,"Exact licensed-scope manifest digest differs")
    d=json.loads(raw)
    require(d["schema"]=="history-go-r2-licensed-place-original-mirror-v1"
        and d["source_commit"]==SOURCE and d["manual_dispatch_only"] is True
        and d["preserve_github_originals"] is True and d["production_enabled"] is False
        and d["approved_for_pages_exclusion"] is False,"Unexpected manifest scope flags")
    return d

def resolve(obj,pointer):
    for part in pointer.split("/")[1:]:
        key=part.replace("~1","/").replace("~0","~")
        obj=obj[int(key)] if isinstance(obj,list) else obj[key]
    return obj

def inventory(root):
    root=Path(root)
    d=parse_manifest((root/MANIFEST).read_bytes());rows=[];seen=set();keys=set()
    for r in d["rows"]:
        path=r["path"];e=r["evidence"];field=e["field"];source=e["source_file"]
        require(path.startswith(("bilder/places/","bilder/steder/","bilder/kort/")) and path not in seen
                and source.startswith("data/places/") and not source.endswith("places_index.json")
                and field in {"image","frontImage"} and r["key"] not in keys,"Invalid original/credit scope")
        seen.add(path);keys.add(r["key"])
        require(r["key"]==f"media/v1/{r['sha256']}/{PurePosixPath(path).name}","Unexpected content address")
        raw=mirror.exact_local(root,path,r["git_blob"],r["sha256"],r["bytes"])
        mime=r["content_type"]
        require((mime=="image/webp" and raw[:4]==b"RIFF" and raw[8:12]==b"WEBP") or
                (mime=="image/png" and raw[:8]==b"\x89PNG\r\n\x1a\n"),"Image format changed")
        record=resolve(json.loads(mirror.exact_local(root,source,r["evidence_git_blob"])),e["json_pointer"])
        meta=record[field+"Meta"]
        require(record[field]==path and meta==e["metadata"] and r["sha256"] in {meta.get("sha256"),meta.get("assetSha256")},
                "Canonical attribution or source asset changed")
        require(e["license"] in LICENSES and e["license"]==meta.get("license")
                and e["credit"]==meta.get("credit") and e["credit"] and e["creator"]
                and e["source"].startswith("https://") and (e["license"]=="Public domain" or e["license_url"].startswith("https://creativecommons.org/")),
                "Missing or unsupported attribution")
        rows.append({"path":path,"bytes":r["bytes"],"sha256":r["sha256"],"key":r["key"],"content_type":mime,
                     "attribution":{k:e[k] for k in ("creator","credit","source","license","license_url")}})
    require(len(rows)==d["count"]==91 and sum(x["bytes"] for x in rows)==d["bytes"]==42826224,"Exact batch differs")
    return d,rows

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--upload",action="store_true");p.add_argument("--report",type=Path,required=True);a=p.parse_args()
    if a.upload:mirror.require_upload_context()
    d,rows=inventory(ROOT)
    if a.upload:
        _,_,public=mirror.config();rows=mirror.mirror_checked(ROOT,rows,public)
    report={"schema":"history-go-r2-licensed-place-original-result-v1","mode":"verified-mirror" if a.upload else "inventory",
            "source_commit":SOURCE,"manifest_sha256":MANIFEST_SHA,"object_count":len(rows),"original_bytes":d["bytes"],
            "preserve_github_originals":True,"production_enabled":False,"pages_exclusion_authorized":False,"objects":rows}
    a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"{report['mode']}: {len(rows)} original objects, {d['bytes']} bytes")

if __name__=="__main__":main()
