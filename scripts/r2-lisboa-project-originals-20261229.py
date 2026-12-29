#!/usr/bin/env python3
"""Create-only mirror of byte-identical, already-public History Go project map art."""
import argparse
import importlib.util
import json
import re
import subprocess
from pathlib import Path,PurePosixPath
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
SOURCE='355fb0e2a0a2d864de2a62ad58d72d1c0b065ce3'
MANIFEST='docs/R2_LISBOA_PROJECT_ORIGINALS_20261229.json'
MANIFEST_SHA='11ea81cdb3a01391e5c353ee5f37a08764928fb544ca44148a88d8e48a2bab6f'
REGISTRY='data/places/map-logos.json'
TIERS='data/places/map-icon-tiers.json'
HELPER='scripts/r2-nature-originals-20261227.py'
_spec=importlib.util.spec_from_file_location('original_mirror',ROOT/HELPER)
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require

def safe(p):
    q=PurePosixPath(p)
    return (p.startswith(('bilder/kart/steder/lisbon_','data/places/','data/runtime/place-open/lisbon_','js/ui/','scripts/'))
            and q.as_posix()==p and not q.is_absolute() and '..' not in q.parts and not any(c in p for c in '*?[]!\\\r\n'))

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact reviewed manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-lisboa-project-originals-v1' and d['source_commit']==SOURCE
            and d['manual_dispatch_only'] is True and d['preserve_github_originals'] is True and d['no_compression'] is True
            and d['production_enabled'] is False and d['approved_for_pages_exclusion'] is False,'Unexpected scope flags')
    return d

def sparse_paths(root):
    d=parse_manifest((Path(root)/MANIFEST).read_bytes())
    paths=d['exact_git_inputs']
    require(len(paths)==256 and all(safe(p) and re.fullmatch('[a-f0-9]{40}',h) for p,h in paths.items()),'Exact sparse input scope differs')
    return sorted('/'+p for p in paths)

def validate_selection(r,approved,variants,tiers):
    pid,p=r['placeId'],r['path']
    a=[x for x in approved if x.get('placeId')==pid]
    v=[x for x in variants if x.get('placeId')==pid and x.get('src')==p]
    t=[x for x in tiers if x.get('placeId')==pid and x.get('src')==p]
    require(len(a)==len(v)==len(t)==1 and a[0].get('src')==p and v[0]==r['variant'] and t[0]==r['tier'],
            'Current selected artwork, exact review, or tier changed')
    v=v[0];t=t[0];review=v['visualReview']
    require(pid.startswith('lisbon_') and p.startswith('bilder/kart/steder/lisbon_') and p.endswith('.webp')
        and v['approved'] is True and v['creator']==r['creator']=='History Go'
        and v['license']==r['license']=='project_asset' and v.get('licenseUrl') is None
        and review['approved'] is True and review['reviewedGitBlob']==r['gitBlob']==v['gitBlob']
        and v['sha256']==r['sha256'] and v['bytes']==r['bytes']
        and re.fullmatch('[a-f0-9]{64}',r['originalSha256']) and v['originalSha256']==r['originalSha256']
        and 'Illustrasjon – ikke fotografi' in review['note'] and r['references']==list(dict.fromkeys(x.strip() for x in review['reference'].split(';')))
        and all(urlsplit(x).scheme=='https' and urlsplit(x).hostname and not urlsplit(x).username and not urlsplit(x).password for x in r['references'])
        and t['tier']=='gold' and t['gitBlob']==r['gitBlob'] and t['sha256']==r['sha256'],
        'Original project authorship, visual review, or byte identity missing')
    return True

def git(root,*args):
    return subprocess.check_output(['git',*args],cwd=root)

def exact_current(root,p,expected=None):
    f=root/p
    require(safe(p) and f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()),'Invalid source path')
    b=f.read_bytes();h=git(root,'rev-parse','HEAD:'+p).decode().strip()
    require(mirror.git_blob(b)==h and (expected is None or expected==h),'Current file bytes changed: '+p)
    return b

def inventory(root):
    root=Path(root);d=parse_manifest((root/MANIFEST).read_bytes());sparse_paths(root)
    require(git(root,'rev-parse',SOURCE+'^{tree}').decode().strip()==d['source_tree'],'Pinned source tree changed')
    pins=d['exact_git_inputs']
    for p,h in pins.items():
        require(git(root,'rev-parse',SOURCE+':'+p).decode().strip()==h,'Pinned historical blob changed: '+p)
    # Metadata may grow as more places are approved. Validate the exact selected rows against
    # BOTH immutable source and current registration; new unrelated approvals are not a blocker.
    historical=json.loads(git(root,'show',SOURCE+':'+REGISTRY));historical_tiers=json.loads(git(root,'show',SOURCE+':'+TIERS))
    current=json.loads(exact_current(root,REGISTRY));current_tiers=json.loads(exact_current(root,TIERS))
    exact_current(root,HELPER,pins[HELPER]);exact_current(root,'js/ui/place-map-logos.js',pins['js/ui/place-map-logos.js'])
    rows=[];seen=set();digests=set()
    for r in d['rows']:
        pid,p=r['placeId'],r['path'];require(p not in seen and r['sha256'] not in digests
            and r['runtime']==f'data/runtime/place-open/{pid}.json'
            and r['owner']==r['variant']['placeFile']
            and PurePosixPath(r['owner']).name==f'{pid}.json'
            and r['key']==f"media/v1/{r['sha256']}/{PurePosixPath(p).name}",'Unexpected path, alias or key')
        seen.add(p);digests.add(r['sha256'])
        validate_selection(r,historical['approved'],historical['intakeVariants'],historical_tiers['variants'])
        validate_selection(r,current['approved'],current['intakeVariants'],current_tiers['variants'])
        raw=exact_current(root,p,pins[p]);require(len(raw)==r['bytes'] and mirror.sha(raw)==r['sha256']
            and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP','Original WebP bytes differ')
        require(json.loads(exact_current(root,r['owner']))['id']==json.loads(exact_current(root,r['runtime']))['place']['id']==pid,'Place owner identity changed')
        rows.append({k:r[k] for k in ('path','key','bytes','sha256','placeId','content_type')}|
            {'attribution':{'creator':'History Go','license':'project_asset','licenseUrl':None,
             'references':r['references'],'reviewNote':r['variant']['visualReview']['note'],'originalSha256':r['originalSha256']}})
    require(len(rows)==len({r['key'] for r in rows})==len(digests)==d['object_count']==84
            and sum(r['bytes'] for r in rows)==d['original_bytes']==15342408,'Unexpected exact reviewed scope')
    return rows

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--sparse-paths',action='store_true');p.add_argument('--upload',action='store_true');p.add_argument('--report',type=Path);a=p.parse_args()
    if a.sparse_paths:
        require(not a.upload and a.report is None,'Sparse paths read-only');print('\n'.join(sparse_paths(ROOT)));return
    require(a.report is not None,'Report required')
    if a.upload:mirror.require_upload_context()
    rows=inventory(ROOT)
    if a.upload:
        _,_,public=mirror.config();rows=mirror.mirror_checked(ROOT,rows,public)
    result={'schema':'history-go-r2-lisboa-project-original-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
            'manifest_sha256':MANIFEST_SHA,'source_commit':SOURCE,'object_count':len(rows),'original_bytes':sum(r['bytes'] for r in rows),
            'preserve_github_originals':True,'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f"{result['mode']}: {len(rows)} exact map originals / {result['original_bytes']} bytes")

if __name__=='__main__':main()
