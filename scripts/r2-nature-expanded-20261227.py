#!/usr/bin/env python3
"""Protected create-only mirror of 58 additional reviewed original nature artworks."""
import argparse
import importlib.util
import json
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parents[1]
MANIFEST='docs/R2_NATURE_EXPANDED_20261227.json'
MANIFEST_SHA='2e518e2c6d3ef3f7c29574fda2afb9285d0a037d8016443c3bd49bb7a4ec97c1'
_spec=importlib.util.spec_from_file_location('approved_original_mirror',ROOT/'scripts/r2-nature-originals-20261227.py')
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact approved manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-nature-expanded-originals-v1'
            and d['source_commit']==mirror.SOURCE
            and d['manual_dispatch_only'] is True and d['preserve_github_originals'] is True
            and d['production_enabled'] is False and d['approved_for_pages_exclusion'] is False,
            'Unexpected manifest scope flags')
    return d

def sparse_paths(root):
    d=parse_manifest((root/MANIFEST).read_bytes())
    paths=set()
    for r in d['rows']:
        for p,prefix in ((r['path'],'bilder/natur/'),(r['source_evidence'],'data/natur/')):
            require(p.startswith(prefix) and p==PurePosixPath(p).as_posix()
                    and '..' not in PurePosixPath(p).parts and not any(c in p for c in '*?[]!\\\r\n'),
                    'Unsafe sparse path')
            paths.add('/'+p)
    require(len(paths)==116,'Unexpected sparse inventory')
    return sorted(paths)

def inventory(root):
    root=Path(root)
    sparse_paths(root)
    d=parse_manifest((root/MANIFEST).read_bytes())
    rows=[];paths=set();keys=set();hashes=set()
    for r in d['rows']:
        p=r['path'];k=r['key']
        require(p not in paths and k not in keys and r['sha256'] not in hashes
                and p==r['source_src'] and p.endswith('.webp')
                and r['content_type']=='image/webp'
                and k==f"media/v1/{r['sha256']}/{PurePosixPath(p).name}",'Unexpected source scope or content address')
        paths.add(p);keys.add(k);hashes.add(r['sha256'])
        raw=mirror.exact_local(root,p,r['git_blob'],r['sha256'],r['bytes'])
        require(raw[:4]==b'RIFF' and raw[8:12]==b'WEBP','Invalid WebP original')
        ev=json.loads(mirror.exact_local(root,r['source_evidence'],r['source_evidence_git_blob']))
        matches=[e for e in ev.get('items',[]) if e.get('sha256')==r['sha256']
                 and e.get('gitBlobSha')==r['git_blob'] and e.get('sizeBytes')==r['bytes']
                 and e.get('src')==p and e.get('dimensions')==r['dimensions']
                 and e.get('reviewStatus')=='approved' and e.get('approvedForPublication') is True]
        require(len(matches)==1,'Exact approved artwork evidence missing')
        item=matches[0]
        original=any('original' in str(v).lower() for v in (ev.get('kind'),ev.get('status'),ev.get('scope'),item.get('name'),item.get('observations'))) or 'AI' in str(item.get('limitations',''))
        require(original and item.get('sourceReferences') and all(str(x).startswith('https://') for x in item['sourceReferences']),
                'Original artwork provenance missing')
        rows.append({k:r[k] for k in ('path','key','bytes','sha256','content_type')}|{'aliases':[p]})
    require(len(rows)==d['count']==58 and sum(r['bytes'] for r in rows)==d['bytes']==27888124,'Unexpected exact batch count or bytes')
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
    report={'schema':'history-go-r2-nature-expanded-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
            'manifest_sha256':MANIFEST_SHA,'source_commit':mirror.SOURCE,'object_count':len(rows),
            'original_bytes':sum(r['bytes'] for r in rows),'preserve_github_originals':True,
            'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f"{report['mode']}: {len(rows)} exact original objects, {report['original_bytes']} bytes")

if __name__=='__main__':main()
