#!/usr/bin/env python3
"""Verify and create-only mirror 70 already-published Criciúma editorial artworks."""
import argparse
import importlib.util
import json
from pathlib import Path, PurePosixPath
import subprocess

ROOT=Path(__file__).resolve().parents[1]
MANIFEST='docs/R2_CRICIUMA_ORIGINAL_ART_20261227.json'
MANIFEST_SHA='9251cfadcb3fd62f770b902e90143a4be3e42d12878a7549f88de23b0c9db856'
SOURCE='17dac246855c673037672ec9ad478f103b3abb83'
RIGHTS='original_editorial_ai_assisted_art_no_third_party_photo'
_spec=importlib.util.spec_from_file_location('approved_original_mirror',ROOT/'scripts/r2-nature-originals-20261227.py')
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact approved manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-criciuma-current-art-originals-v1'
            and d['source_commit']==SOURCE and d['manual_dispatch_only'] is True
            and d['preserve_github_originals'] is True and d['production_enabled'] is False
            and d['approved_for_pages_exclusion'] is False,'Unexpected manifest scope flags')
    return d

def path_safe(path,prefix):
    p=PurePosixPath(path)
    return (path.startswith(prefix) and p.as_posix()==path and not p.is_absolute()
            and '..' not in p.parts and not any(c in path for c in '*?[]!\\\r\n'))

def sparse_paths(root):
    d=parse_manifest((root/MANIFEST).read_bytes())
    paths=set()
    for r in d['rows']:
        for p,prefix in ((r['path'],'bilder/steder/criciuma/'),(r['source'],'data/places/by/america/brazil/criciuma/'),(r['runtime'],'data/runtime/place-open/criciuma_')):
            require(path_safe(p,prefix),'Unsafe sparse path')
            paths.add('/'+p)
    require(len(paths)==142,'Unexpected sparse inventory')
    return sorted(paths)

def exact_local(root,path,blob,digest=None,size=None):
    p=PurePosixPath(path);f=root/path
    require(not p.is_absolute() and '..' not in p.parts and p.as_posix()==path
            and f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()),'Invalid source path')
    raw=f.read_bytes()
    require(mirror.git_blob(raw)==blob and (digest is None or mirror.sha(raw)==digest)
            and (size is None or len(raw)==size),'Source bytes changed')
    for ref in ('HEAD',SOURCE):
        actual=subprocess.check_output(['git','rev-parse',f'{ref}:{path}'],cwd=root,text=True).strip()
        require(actual==blob,'Git blob mismatch')
    return raw

def inventory(root):
    root=Path(root);sparse_paths(root)
    d=parse_manifest((root/MANIFEST).read_bytes())
    rows=[];paths=set();keys=set();hashes=set();places=set();fields=set()
    for r in d['rows']:
        p=r['path'];k=r['key'];pid=r['placeId'];f=r['field'];m=r['meta']
        require(p not in paths and k not in keys and r['sha256'] not in hashes
                and (pid,f) not in fields and pid.startswith('criciuma_')
                and p.endswith('.webp') and r['content_type']=='image/webp'
                and r['runtime']==f'data/runtime/place-open/{pid}.json'
                and PurePosixPath(r['source']).name==f'{pid}.json'
                and f in ('image','frontImage')
                and k==f"media/v1/{r['sha256']}/{PurePosixPath(p).name}",'Unexpected original artwork scope')
        paths.add(p);keys.add(k);hashes.add(r['sha256']);places.add(pid);fields.add((pid,f))
        raw=exact_local(root,p,r['git_blob'],r['sha256'],r['bytes'])
        require(raw[:4]==b'RIFF' and raw[8:12]==b'WEBP','Invalid WebP original')
        source=json.loads(exact_local(root,r['source'],r['source_blob']))
        runtime=json.loads(exact_local(root,r['runtime'],r['runtime_blob']))['place']
        require(source['id']==runtime['id']==pid and source[f]==runtime[f]==p
                and source[f+'Meta']==runtime[f+'Meta']==m,'Current public runtime metadata differs')
        require(source.get('physicalVisitDisabled') is True and runtime.get('physicalVisitDisabled') is True,
                'Physical access scope differs')
        require(m.get('rightsBasis')==RIGHTS and m.get('creator')=='History Go'
                and m.get('source')=='history_go_original_editorial_illustration'
                and m.get('assetSha256')==r['sha256'] and m.get('credit')
                and m.get('disclosure','').startswith('Illustrasjon – ikke fotografi')
                and m.get('sourcePage','').startswith('https://'),'Original authorship/disclosure not established')
        rows.append({k:r[k] for k in ('path','key','bytes','sha256','content_type','placeId','field')}|
                    {'rightsBasis':RIGHTS,'credit':m['credit'],'sourcePage':m['sourcePage'],'disclosure':m['disclosure']})
    require(len(rows)==d['object_count']==70 and len(places)==d['place_count']==36
            and sum(r['bytes'] for r in rows)==d['original_bytes']==26629444,'Unexpected exact scope')
    return rows

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sparse-paths',action='store_true')
    parser.add_argument('--upload',action='store_true')
    parser.add_argument('--report',type=Path)
    a=parser.parse_args()
    if a.sparse_paths:
        require(not a.upload and a.report is None,'Sparse paths read-only')
        print('\n'.join(sparse_paths(ROOT)));return
    require(a.report is not None,'Report required')
    if a.upload:mirror.require_upload_context()
    rows=inventory(ROOT)
    if a.upload:
        _,_,public=mirror.config()
        rows=mirror.mirror_checked(ROOT,rows,public)
    report={'schema':'history-go-r2-criciuma-current-art-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
            'manifest_sha256':MANIFEST_SHA,'source_commit':SOURCE,'object_count':len(rows),
            'place_count':len({r['placeId'] for r in rows}),'original_bytes':sum(r['bytes'] for r in rows),
            'preserve_github_originals':True,'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f"{report['mode']}: {len(rows)} exact artwork objects, {report['original_bytes']} bytes")

if __name__=='__main__':main()
