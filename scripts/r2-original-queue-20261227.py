#!/usr/bin/env python3
"""One bounded manual queue for 402 previously reviewed uncompressed originals."""
import argparse
from collections import Counter
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re

ROOT=Path(__file__).resolve().parents[1]
COMMONS_MANIFEST="docs/R2_COMMONS_PLACE_ORIGINALS_20261227.json"
COMMONS_SHA="ff2a9b04eb3d1401754901245a119d21c31a53417e719d0c82a01d9055a20d8a"
SOURCE="565b5d2fd867c02e2676981c6650afcde5720bf1"
PUBLIC_ORIGINAL_COMMIT="6580b891fdeb06062aae074747d977ad48bd73a3"
_spec=importlib.util.spec_from_file_location("licensed_place",ROOT/"scripts/r2-licensed-place-originals-20261227.py")
licensed=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(licensed)
mirror=licensed.mirror
require=mirror.require

def parse_commons(raw):
    require(mirror.sha(raw)==COMMONS_SHA,"Exact Commons manifest digest differs")
    d=json.loads(raw)
    require(d["schema"]=="history-go-r2-commons-reviewed-place-originals-v1"
            and d["source_commit"]==SOURCE and d["public_original_verified_commit"]==PUBLIC_ORIGINAL_COMMIT
            and d["manual_dispatch_only"] is True and d["preserve_github_originals"] is True
            and d["production_enabled"] is False and d["approved_for_pages_exclusion"] is False
            and d["commons_license_verified_on"]=="2026-12-27","Unreviewed Commons scope")
    return d

def sparse_paths(root):
    root=Path(root)
    nature=mirror.parse_manifest((root/mirror.MANIFEST).read_bytes())
    place=licensed.parse_manifest((root/licensed.MANIFEST).read_bytes())
    commons=parse_commons((root/COMMONS_MANIFEST).read_bytes())
    paths=set()
    for obj in nature["objects"]:
        for r in obj["paths"]:
            paths.update((r["path"],r["source_evidence"]))
    for r in place["rows"]:
        paths.update((r["path"],r["evidence"]["source_file"]))
    for r in commons["rows"]:
        paths.update((r["path"],r["source_file"]))
    for path in paths:
        p=PurePosixPath(path)
        require(path.startswith(("bilder/","data/")) and not p.is_absolute() and ".." not in p.parts
                and path==p.as_posix() and not any(c in path for c in "*?[]!\\\r\n"),"Unsafe sparse path")
    return ["/"+p for p in sorted(paths)]

def norm(value):
    return re.sub(r"[^a-z0-9]+","",str(value).lower())

def commons_inventory(root):
    root=Path(root);d=parse_commons((root/COMMONS_MANIFEST).read_bytes())
    rows=[];seen=set()
    for r in d["rows"]:
        path=r["path"];src=r["source_file"];field=r["field"]
        require((path.startswith(("bilder/places/","bilder/steder/","bilder/kort/")) or path=="bilder/objects/criciuma/source-photos/catedral_sao_jose_latinov_2013.webp") and path not in seen
                and src.startswith("data/places/") and not src.endswith("places_index.json")
                and field in ("image","frontImage"),"Unexpected source path")
        seen.add(path)
        require(r["key"]==f"media/v1/{r['sha256']}/{PurePosixPath(path).name}","Content address differs")
        raw=mirror.exact_local(root,path,r["git_blob"],r["sha256"],r["bytes"])
        mime=r["content_type"]
        require((mime=="image/webp" and raw[:4]==b"RIFF" and raw[8:12]==b"WEBP")
                or (mime=="image/jpeg" and raw[:3]==b"\xff\xd8\xff"),"Original image format mismatch")
        record=json.loads(mirror.exact_local(root,src,r["source_evidence_blob"]))
        candidates=record if isinstance(record,list) else [record]
        matches=[p for p in candidates if p.get("id")==r["place_id"]]
        require(len(matches)==1,"Canonical place missing")
        p=matches[0];meta=p[field+"Meta"]
        require(p[field]==path and meta==r["meta"] and meta.get("transformation"),"Canonical asset/credit changed")
        recorded=meta.get("sha256") or meta.get("assetSha256")
        require((r["source_recorded_sha"] is True and recorded==r["sha256"])
                or (r["source_recorded_sha"] is False and not recorded),"Recorded source hash differs")
        require(meta["license"]==r["license"] in licensed.LICENSES and meta["credit"]==r["credit"] and r["credit"]
                and (meta.get("creator") or meta.get("author") or meta.get("photographer"))==r["creator"]
                and (meta.get("sourcePage") or meta.get("sourceUrl") or meta.get("source"))==r["source"]
                and r["source"].startswith("https://commons.wikimedia.org/wiki/File:"),
                "Canonical license/author/source differs")
        # Preserve the independent, already captured Commons API license evidence.
        require(isinstance(r["commons_pageid"],int) and re.fullmatch("[0-9a-f]{40}",r["remote_sha1"])
                and r["remote_original_url"].startswith("https://upload.wikimedia.org/")
                and norm(r["creator"]) and norm(r["creator"]) in norm(r["remote_artist"]),"Commons original/author evidence missing")
        if r["license"]=="Public domain":
            require(r["remote_license_label"]=="Public domain","Commons public-domain label differs")
        elif r["license"].startswith("CC0"):
            require(r["remote_license_label"]=="CC0" and "publicdomain/zero" in r["remote_license_url"],"Commons CC0 differs")
        else:
            require(r["license_url"].replace("http://","https://").rstrip("/")==
                    r["remote_license_url"].replace("http://","https://").rstrip("/"),"Commons license URL differs")
        rows.append({"path":path,"bytes":r["bytes"],"sha256":r["sha256"],"key":r["key"],"content_type":mime,
                     "attribution":{k:r[k] for k in ["creator","credit","source","license","license_url"]}})
    require(len(rows)==d["count"]==220 and sum(x["bytes"] for x in rows)==d["bytes"]==56383636,
            "Exact Commons batch count/bytes differ")
    return d,rows

def inventory(root):
    d,nature=mirror.inventory(root);p,places=licensed.inventory(root);c,commons=commons_inventory(root)
    groups={"nature":nature,"licensed_place":places,"commons_reviewed":commons}
    summary={k:{"objects":len(v),"bytes":sum(r["bytes"] for r in v)} for k,v in groups.items()}
    rows=[r|{"batch":k} for k,v in groups.items() for r in v]
    require(len(rows)==len({r["key"] for r in rows})==402 and sum(r["bytes"] for r in rows)==148872792,
            "Unexpected queue count, bytes or duplicate content address")
    return rows,summary

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--sparse-paths",action="store_true")
    p.add_argument("--upload",action="store_true");p.add_argument("--report",type=Path);a=p.parse_args()
    if a.sparse_paths:
        require(not a.upload and a.report is None,"Sparse paths is read-only")
        for path in sparse_paths(ROOT):print(path)
        return
    require(a.report is not None,"Report path required")
    if a.upload:mirror.require_upload_context()
    rows,summary=inventory(ROOT)
    if a.upload:
        _,_,public=mirror.config()
        rows=mirror.mirror_checked(ROOT,rows,public)
    report={"schema":"history-go-r2-original-queue-result-v1","mode":"verified-mirror" if a.upload else "inventory",
            "source_commit":SOURCE,"object_count":len(rows),"original_bytes":sum(r["bytes"] for r in rows),
            "batches":summary,"preserve_github_originals":True,"production_enabled":False,
            "pages_exclusion_authorized":False,"objects":rows}
    a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"{report['mode']}: {len(rows)} exact original objects, {report['original_bytes']} bytes")
if __name__=="__main__":main()
