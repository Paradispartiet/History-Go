#!/usr/bin/env python3
"""One bounded read-only/conditional-create original-image queue for 151 reviewed assets."""
import argparse
import html
import hashlib
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import unicodedata

ROOT=Path(__file__).resolve().parents[1]
MANIFEST='docs/R2_PEOPLE_COMMONS_ORIGINALS_20261227.json'
MANIFEST_SHA='cad4d2f1dbb8fb47fadff64936f680b59f228d634ad5e519593a109feaa66efc'
SOURCE='17dac246855c673037672ec9ad478f103b3abb83'
PEOPLE_MANIFEST='data/people/manifest.json'
ATTRIBUTION='data/people/people_image_attributions.json'
RENDERER='js/ui/person-popup-v2.js'
_spec=importlib.util.spec_from_file_location('criciuma_art',ROOT/'scripts/r2-criciuma-original-art-20261227.py')
cric=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(cric)
mirror=cric.mirror
require=mirror.require

def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',html.unescape(re.sub('<[^>]+>',' ',str(s))).casefold()) if c.isalnum())

def normalized_url(s):
    return s.replace('http://','https://').rstrip('/')

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact approved People manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-people-commons-originals-v1'
            and d['source_commit']==SOURCE and d['manual_dispatch_only'] is True
            and d['preserve_github_originals'] is True and d['production_enabled'] is False
            and d['approved_for_pages_exclusion'] is False,'Unexpected People manifest scope flags')
    return d

def sparse_paths(root):
    root=Path(root);d=parse_manifest((root/MANIFEST).read_bytes())
    paths=set(cric.sparse_paths(root))|{'/'+PEOPLE_MANIFEST,'/'+ATTRIBUTION,'/'+RENDERER}
    for r in d['rows']:
        for p,prefix in ((r['path'],'bilder/kort/people/'),(r['source_file'],'data/people/')):
            require(cric.path_safe(p,prefix),'Unsafe People sparse path')
            paths.add('/'+p)
    require(len(paths)==301,'Unexpected combined sparse inventory')
    return sorted(paths)

def current_json(root,path):
    f=root/path
    require(f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()),'Invalid current register')
    raw=f.read_bytes()
    blob=subprocess.check_output(['git','rev-parse',f'HEAD:{path}'],cwd=root,text=True).strip()
    require(mirror.git_blob(raw)==blob,'Current register differs from Git')
    return json.loads(raw)

def pinned_json(root,path):
    return json.loads(subprocess.check_output(['git','show',f'{SOURCE}:{path}'],cwd=root))

def find_matches(value,pid,path):
    if isinstance(value,dict):
        matches=[value] if value.get('id')==pid and value.get('image')==path else []
        for v in value.values():matches+=find_matches(v,pid,path)
        return matches
    if isinstance(value,list):
        return [m for v in value for m in find_matches(v,pid,path)]
    return []

def people_inventory(root):
    root=Path(root);d=parse_manifest((root/MANIFEST).read_bytes())
    active=[{'data/'+p for p in doc['files']} for doc in (current_json(root,PEOPLE_MANIFEST),pinned_json(root,PEOPLE_MANIFEST))]
    attributes=[{(r.get('personId'),r.get('file')):r for r in doc} for doc in (current_json(root,ATTRIBUTION),pinned_json(root,ATTRIBUTION))]
    cric.exact_local(root,RENDERER,d['renderer_blob'])
    rows=[];seen=set()
    for r in d['rows']:
        p=r['path'];pid=r['id'];m=r['meta'];at=r['attribution']
        require(p not in seen and r['field']=='image'
                and r['key']==f"media/v1/{r['sha256']}/{PurePosixPath(p).name}"
                and all(r['source_file'] in a for a in active)
                and all(a.get((pid,p))==at for a in attributes),'People active source or attribution changed')
        seen.add(p)
        raw=cric.exact_local(root,p,r['git_blob'],r['sha256'],r['bytes'])
        require((r['content_type']=='image/webp' and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP')
                or (r['content_type']=='image/jpeg' and raw[:3]==b'\xff\xd8\xff')
                or (r['content_type']=='image/png' and raw[:8]==b'\x89PNG\r\n\x1a\n'),'Invalid People image header')
        source=json.loads(cric.exact_local(root,r['source_file'],r['source_blob']))
        matches=find_matches(source,pid,p)
        require(len(matches)==1 and matches[0].get('imageMeta')==m,'Canonical People metadata differs')
        require(m['source']=='wikimedia_commons' and all(m.get(k) for k in ('credit','creator','license','licenseUrl','sourcePage'))
                and all(m.get(k)==at.get(k) for k in ('credit','creator','license','sourcePage'))
                and m['sourcePage'].startswith('https://commons.wikimedia.org/wiki/File:')
                and (m.get('transformation') or at.get('modification') or r.get('source_sha1_exact') is True)
                and isinstance(r['commons_pageid'],int) and re.fullmatch('[0-9a-f]{40}',r['remote_sha1'])
                and r['remote_original_url'].startswith('https://upload.wikimedia.org/')
                and norm(m['creator']) and norm(m['creator']) in norm(r['remote_artist']),'People provenance/creator mismatch')
        unchanged=r.get('source_sha1_exact') is True
        if unchanged:
            require(hashlib.sha1(raw).hexdigest()==r['remote_sha1'],'Unmodified Commons original SHA-1 differs')
        if m['license']=='Public domain':
            require(r['remote_license_label']=='Public domain','Commons public domain label differs')
        else:
            require(m['license'].startswith(('CC BY ','CC BY-SA '))
                    and norm(m['license'])==norm(r['remote_license_label'])
                    and normalized_url(m['licenseUrl'])==normalized_url(r['remote_license_url'])
                    and (unchanged or m.get('modification')) and norm(m['creator']) in norm(m['credit']),'Commons license or renderable creator/modification differs')
        recorded=m.get('assetSha256') or m.get('sha256')
        require(not recorded or recorded==r['sha256'],'Previously recorded asset hash differs')
        rows.append({k:r[k] for k in ('path','key','bytes','sha256','content_type')}|
                    {'personId':pid,'attribution':{k:m[k] for k in ('creator','credit','license','licenseUrl','sourcePage')}|
                     {'modification':m.get('modification') or m.get('transformation') or at.get('modification'),
                      'source_original_sha1_exact':unchanged}})
    require(len(rows)==d['object_count']==81 and sum(r['bytes'] for r in rows)==d['original_bytes']==32494784,'Unexpected exact People count or bytes')
    return rows

def inventory(root):
    root=Path(root);sparse_paths(root)
    groups={'criciuma_art':cric.inventory(root),'people_commons':people_inventory(root)}
    summary={k:{'objects':len(v),'bytes':sum(r['bytes'] for r in v)} for k,v in groups.items()}
    rows=[r|{'batch':k} for k,v in groups.items() for r in v]
    require(len(rows)==len({r['key'] for r in rows})==len({r['sha256'] for r in rows})==151
            and sum(r['bytes'] for r in rows)==59124228,'Unexpected combined unique image count or bytes')
    return rows,summary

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
    rows,summary=inventory(ROOT)
    if a.upload:
        _,_,public=mirror.config()
        rows=mirror.mirror_checked(ROOT,rows,public)
    report={'schema':'history-go-r2-combined-151-original-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
            'source_commit':SOURCE,'object_count':len(rows),'original_bytes':sum(r['bytes'] for r in rows),
            'batches':summary,'preserve_github_originals':True,'production_enabled':False,
            'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f"{report['mode']}: {len(rows)} exact original images, {report['original_bytes']} bytes")

if __name__=='__main__':main()
