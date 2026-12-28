#!/usr/bin/env python3
"""Exact, create-only R2 mirror of the 2026-12-27 original nature-art batch.

Inventory is read-only. External writes require the protected manual main
workflow; this script never edits images, runtime routes, or Git/Pages paths.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT=Path(__file__).resolve().parents[1]
MANIFEST="docs/R2_NATURE_ORIGINALS_20261227.json"
MANIFEST_SHA="0d3c1bd75ccdbfce5ea59a45e885edd0cd27c8603d62603355a2b410425728e0"
ORIGIN="https://pub-abe2a64010c3432ca0c0f4bb0e8fa547.r2.dev"
SOURCE="565b5d2fd867c02e2676981c6650afcde5720bf1"

def require(ok,message):
    if not ok: raise ValueError(message)

def git_blob(raw):
    return hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest()

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def parse_manifest(raw):
    require(sha(raw)==MANIFEST_SHA,"Exact approved-scope manifest digest differs")
    d=json.loads(raw)
    require(d["schema"]=="history-go-r2-nature-original-batch-v1" and d["source_commit"]==SOURCE
            and d["manual_dispatch_only"] is True and d["preserve_github_originals"] is True
            and d["production_enabled"] is False and d["approved_for_pages_exclusion"] is False,
            "Unexpected manifest scope flags")
    return d

def exact_local(root,path,blob,digest=None,size=None):
    p=PurePosixPath(path)
    f=root/path
    require(not p.is_absolute() and ".." not in p.parts and p.as_posix()==path
            and f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()),
            f"Invalid source path: {path}")
    raw=f.read_bytes()
    require(git_blob(raw)==blob and (digest is None or sha(raw)==digest)
            and (size is None or len(raw)==size), f"Source bytes changed: {path}")
    # Compare to the current Git tree and the pinned source tree. A matching
    # file written outside Git or an unreviewed replacement cannot be mirrored.
    for ref in ("HEAD",SOURCE):
        actual=subprocess.check_output(["git","rev-parse",f"{ref}:{path}"],cwd=root,text=True).strip()
        require(actual==blob, f"Git blob mismatch: {path}")
    return raw

def inventory(root):
    root=Path(root)
    d=parse_manifest((root/MANIFEST).read_bytes())
    rows=[];paths=set();keys=set();source_bytes=0
    for obj in d["objects"]:
        samples=obj["paths"]
        require(samples and obj["key"] not in keys and obj["content_type"]=="image/webp", "Invalid object group")
        keys.add(obj["key"])
        sample_paths={x["path"] for x in samples}
        for row in samples:
            path=row["path"]
            require(path.startswith("bilder/natur/") and path.endswith(".webp") and path not in paths
                    and row["source_evidence"].startswith("data/natur/")
                    and row["source_evidence"].endswith(".json") and row["source_src"] in sample_paths,
                    f"Invalid original art scope: {path}")
            paths.add(path);source_bytes+=row["bytes"]
            require(row["key"]==obj["key"]==f"media/v1/{row['sha256']}/{PurePosixPath(path).name}"
                    and row["sha256"]==obj["sha256"] and row["bytes"]==obj["bytes"]
                    and row["content_type"]==obj["content_type"],f"Content-address mismatch: {path}")
            raw=exact_local(root,path,row["git_blob"],row["sha256"],row["bytes"])
            require(raw[:4]==b"RIFF" and raw[8:12]==b"WEBP",f"Invalid WebP header: {path}")
            evidence=json.loads(exact_local(root,row["source_evidence"],row["source_evidence_git_blob"]))
            found=[e for e in evidence.get("items",[]) if e.get("sha256")==row["sha256"]
                   and e.get("gitBlobSha")==row["git_blob"] and e.get("sizeBytes")==row["bytes"]
                   and e.get("src")==row["source_src"] and e.get("dimensions")==row["dimensions"]
                   and e.get("reviewStatus")=="approved" and e.get("approvedForPublication") is True]
            require(len(found)==1,f"Exact approved original evidence missing: {path}")
            item=found[0]
            original=any("original" in str(v).lower() for v in (evidence.get("kind"),evidence.get("status"),
                          evidence.get("scope"),item.get("name"),item.get("observations"))) or "AI" in str(item.get("limitations",""))
            require(original and item.get("sourceReferences") and all(str(x).startswith("https://") for x in item["sourceReferences"]),
                    f"Original artwork provenance missing: {path}")
        # Upload once; all identical aliases remain in the report and Git.
        representative=next(x for x in samples if x["path"]==x["source_src"])
        rows.append({"path":representative["path"],"key":obj["key"],"bytes":obj["bytes"],
                     "sha256":obj["sha256"],"content_type":obj["content_type"],"aliases":sorted(sample_paths)})
    require(len(paths)==d["path_count"]==100 and len(rows)==d["object_count"]==91
            and source_bytes==d["source_path_bytes"]==59643442
            and sum(x["bytes"] for x in rows)==d["unique_object_bytes"]==49662932, "Batch count or bytes differ")
    return d,rows

def require_upload_context():
    require(os.environ.get("GITHUB_EVENT_NAME")=="workflow_dispatch"
            and os.environ.get("GITHUB_REF")=="refs/heads/main"
            and os.environ.get("GITHUB_REPOSITORY")=="Paradispartiet/History-Go",
            "R2 upload requires the protected main workflow_dispatch")

def config():
    endpoint=os.environ["R2_ENDPOINT"].rstrip("/")
    require(re.fullmatch(r"https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com",endpoint) is not None,
            "Unexpected R2 S3 endpoint")
    require(os.environ["R2_BUCKET"]=="history-go-media" and os.environ["R2_PUBLIC_BASE"].rstrip("/")==ORIGIN,
            "Unexpected bucket or development origin")
    require(all(os.environ.get(k) for k in ("AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY")),"R2 credentials unavailable")
    return endpoint, "history-go-media", ORIGIN

def public_probe(public,row):
    url=public+"/"+quote(row["key"],safe="/")
    req=Request(url,headers={"Accept-Encoding":"identity","User-Agent":"HistoryGo-R2-Original-Mirror/1.0"})
    try:
        with urlopen(req,timeout=60) as res:
            require(res.status==200 and res.geturl()==url and res.headers.get_content_type()==row["content_type"],
                    f"Unexpected public response: {row['path']}")
            raw=res.read(row["bytes"]+1)
    except HTTPError as exc:
        if exc.code==404 and exc.geturl()==url: return None
        raise ValueError(f"Unexpected public response: {row['path']} HTTP {exc.code}") from exc
    require(len(raw)==row["bytes"] and sha(raw)==row["sha256"],f"Existing R2 bytes differ: {row['path']}")
    return url

def upload_rows(root,rows):
    endpoint,bucket,_=config()
    for row in rows:
        file=root/row["path"]
        require(sha(file.read_bytes())==row["sha256"],"Source changed before upload")
        # Atomic create-only: never overwrite an existing R2 object, even
        # if the public endpoint gave a stale 404 or a concurrent writer won.
        cmd=["aws","s3api","put-object","--endpoint-url",endpoint,"--region","auto",
             "--bucket",bucket,"--key",row["key"],"--body",str(file),
             "--content-type",row["content_type"],"--cache-control","public,max-age=31536000,immutable",
             "--if-none-match","*","--no-cli-pager"]
        subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL)

def mirror_checked(root,rows,public):
    verified={};missing=[]
    # Probe every object before any write. An unexpected response is fatal.
    for row in rows:
        url=public_probe(public,row)
        if url is None:missing.append(row)
        else:verified[row["key"]]=url
    if missing:upload_rows(root,missing)
    for row in missing:
        url=public_probe(public,row)
        require(url is not None,f"Mirror not publicly verified: {row['path']}")
        verified[row["key"]]=url
    return [row|{"verified_url":verified[row["key"]],"already_present":row not in missing} for row in rows]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--upload",action="store_true")
    parser.add_argument("--report",required=True,type=Path)
    a=parser.parse_args()
    if a.upload:require_upload_context()
    d,rows=inventory(ROOT)
    if a.upload:
        _,_,public=config()
        rows=mirror_checked(ROOT,rows,public)
    report={"schema":"history-go-r2-original-nature-mirror-result-v1","mode":"verified-mirror" if a.upload else "inventory",
            "manifest_sha256":MANIFEST_SHA,"source_commit":SOURCE,"path_count":d["path_count"],"object_count":len(rows),
            "source_path_bytes":d["source_path_bytes"],"unique_object_bytes":d["unique_object_bytes"],
            "preserve_github_originals":True,"production_enabled":False,"pages_exclusion_authorized":False,"objects":rows}
    a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"{report['mode']}: {len(rows)} unique objects, {report['unique_object_bytes']} bytes; {report['path_count']} aliases preserved")

if __name__=="__main__":
    main()
