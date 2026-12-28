#!/usr/bin/env python3
"""Exact original collection and project-map artwork mirror inventory."""
import argparse
import html
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import unicodedata

ROOT=Path(__file__).resolve().parents[1]
SOURCE='06f138dae0df9f85764f213456551aa4f83e2113'
MANIFEST='docs/R2_COLLECTION_MAP_ORIGINALS_20261227.json'
MANIFEST_SHA='9bc21b7ed3b6b7107f49581868e9dd8c997869219266c7fb7d3fdeb820926bb5'
REGISTRY='data/places/map-logos.json'
_spec=importlib.util.spec_from_file_location('original_mirror',ROOT/'scripts/r2-nature-originals-20261227.py')
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require

def safe_path(path,prefix):
    p=PurePosixPath(path)
    return path.startswith(prefix) and not p.is_absolute() and p.as_posix()==path and '..' not in p.parts and not any(c in path for c in '*?[]!\\\r\n')

def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',html.unescape(re.sub('<[^>]+>',' ',str(s))).casefold()) if c.isalnum())

def normalize_url(s):
    return s.replace('http://','https://').rstrip('/')

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact approved manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-collection-map-originals-v1' and d['source_commit']==SOURCE
            and d['manual_dispatch_only'] is True and d['preserve_github_originals'] is True
            and d['production_enabled'] is False and d['approved_for_pages_exclusion'] is False,'Unexpected scope flags')
    return d

def sparse_paths(root):
    root=Path(root);d=parse_manifest((root/MANIFEST).read_bytes())
    paths={'/'+REGISTRY}|{'/'+p for p in d['renderers']}
    require(set(d['renderers'])=={'js/ui/place-rounds-visual-collections.js','js/ui/place-map-logos.js','dist/web/place-unified-surface.js'},'Unexpected renderer scope')
    for r in d['collections']:
        for p,prefix in ((r['path'],'bilder/'),(r['source_file'],'data/places/'),(r['runtime'],'data/runtime/place-open/')):
            require(safe_path(p,prefix),'Unsafe collection path')
            paths.add('/'+p)
    for r in d['maps']:
        for p,prefix in ((r['path'],'bilder/kart/steder/'),(r['runtime'],'data/runtime/place-open/')):
            require(safe_path(p,prefix),'Unsafe map path')
            paths.add('/'+p)
    require(len(paths)==197,'Unexpected exact sparse scope')
    return sorted(paths)

def current_exact(root,path,blob=None):
    f=root/path
    require(safe_path(path,path.split('/')[0]+'/') and f.is_file() and not f.is_symlink()
            and f.resolve().is_relative_to(root.resolve()),'Unsafe current path')
    raw=f.read_bytes()
    actual=subprocess.check_output(['git','rev-parse',f'HEAD:{path}'],cwd=root,text=True).strip()
    require(mirror.git_blob(raw)==actual and (blob is None or actual==blob),'Renderer or current Git bytes differ')
    return raw

def pinned_raw(root,path,blob):
    raw=subprocess.check_output(['git','show',f'{SOURCE}:{path}'],cwd=root)
    require(mirror.git_blob(raw)==blob,'Pinned source bytes differ')
    return raw

def exact_image(root,r):
    raw=current_exact(root,r['path'],r['git_blob'])
    pinned=subprocess.check_output(['git','rev-parse',f"{SOURCE}:{r['path']}"],cwd=root,text=True).strip()
    require(pinned==r['git_blob'] and len(raw)==r['bytes'] and mirror.sha(raw)==r['sha256']
            and r['key']==f"media/v1/{r['sha256']}/{PurePosixPath(r['path']).name}",'Pinned original bytes or content address differ')
    require((r['content_type']=='image/webp' and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP')
            or (r['content_type']=='image/jpeg' and raw[:3]==b'\xff\xd8\xff')
            or (r['content_type']=='image/png' and raw[:8]==b'\x89PNG\r\n\x1a\n'),'Invalid original format')
    return raw

def matching_items(value,r):
    if isinstance(value,dict):
        matches=[value] if value.get('id')==r['id'] and value.get(r['field'])==r['path'] and value.get(r['field']+'Meta')==r['meta'] else []
        for v in value.values():matches+=matching_items(v,r)
        return matches
    if isinstance(value,list):return [m for v in value for m in matching_items(v,r)]
    return []

def collection_inventory(root,d):
    rows=[]
    for r in d['collections']:
        m=r['meta'];p=r['path'];pid=r['placeId']
        require(r['runtime']==f'data/runtime/place-open/{pid}.json' and pid and r['id']
                and r['field'] in ('image','frontImage') and r['collection'] in ('objects','structures','historical_events','productions'),'Unexpected selected collection')
        exact_image(root,r)
        for key,field in (('source_file','source_file_blob'),('runtime','runtime_blob')):
            pinned=json.loads(pinned_raw(root,r[key],r[field]));cur=json.loads(current_exact(root,r[key]))
            require(len(matching_items(pinned,r))==1 and len(matching_items(cur,r))==1,'Collection source/runtime row differs')
        require(m['source']=='wikimedia_commons' and all(m.get(k) for k in ('creator','credit','license','licenseUrl','sourcePage','transformation'))
                and m['sourcePage'].startswith('https://commons.wikimedia.org/wiki/File:')
                and isinstance(r['commons_pageid'],int) and re.fullmatch('[0-9a-f]{40}',r['remote_sha1'])
                and r['remote_original_url'].startswith('https://upload.wikimedia.org/')
                and norm(m['creator']) and norm(m['creator']) in norm(r['remote_artist']),'Commons author/source evidence missing')
        if m['license']=='Public domain':
            require(r['remote_license_label']=='Public domain','Public domain label differs')
        else:
            require(m['license'].startswith(('CC BY ','CC BY-SA ')) and norm(m['license'])==norm(r['remote_license_label'])
                    and normalize_url(m['licenseUrl'])==normalize_url(r['remote_license_url'])
                    and m['licenseUrl'].startswith('https://'),'CC license metadata differs')
        recorded=m.get('assetSha256') or m.get('sha256')
        require(not recorded or recorded==r['sha256'],'Existing source hash differs')
        rows.append({k:r[k] for k in ('path','bytes','key','sha256','content_type','placeId','collection')}|
                    {'itemId':r['id'],'attribution':{k:m[k] for k in ('creator','credit','license','licenseUrl','sourcePage','transformation')}})
    return rows

def map_inventory(root,d):
    registries=[json.loads(pinned_raw(root,REGISTRY,d['registry_blob'])),json.loads(current_exact(root,REGISTRY))]
    rows=[]
    for r in d['maps']:
        exact_image(root,r)
        pid=r['placeId'];p=r['path'];rv=r['visualReview']
        require(r['src']==p and r['runtime']==f'data/runtime/place-open/{pid}.json'
                and r['license']=='project_asset' and r['creator']=='History Go' and r.get('licenseUrl') is None
                and r['approved'] is True and r['gitBlob']==r['git_blob']==rv['reviewedGitBlob'] and rv['approved'] is True
                and re.fullmatch('[0-9a-f]{64}',r['originalSha256']) and rv.get('note') and rv.get('reference'),'Unapproved project-owned map scope')
        for register in registries:
            matches=[x for x in register['approved'] if x.get('placeId')==pid and x.get('src')==p]
            variants=[x for x in register['intakeVariants'] if x.get('placeId')==pid and x.get('src')==p and x.get('variantId')==r['variantId']]
            require(len(matches)==len(variants)==1,'Active map variant missing or ambiguous')
            require(all(r.get(k)==v for k,v in variants[0].items()),'Exact active map artwork metadata changed')
        for data in (json.loads(pinned_raw(root,r['runtime'],r['runtime_blob'])),json.loads(current_exact(root,r['runtime']))):
            place=data['place'];require(place['id']==pid,'Place-open owner differs')
            if pid.startswith('criciuma_'):require(place.get('physicalVisitDisabled') is True,'Physical access scope differs')
        refs=[x.strip() for x in rv['reference'].split(';')]
        require(refs and all(re.fullmatch(r'https://[^\s]+',x) for x in refs),'Unexpected map source reference')
        rows.append({k:r[k] for k in ('path','bytes','key','sha256','content_type','placeId')}|
                    {'attribution':{'creator':'History Go','license':'project_asset','licenseUrl':None,'references':refs,'reviewNote':rv['note']}})
    return rows

def inventory(root):
    root=Path(root);sparse_paths(root);d=parse_manifest((root/MANIFEST).read_bytes())
    for p,blob in d['renderers'].items():current_exact(root,p,blob)
    groups={'collections_commons':collection_inventory(root,d),'map_project_art':map_inventory(root,d)}
    stats={k:{'objects':len(v),'bytes':sum(r['bytes'] for r in v)} for k,v in groups.items()}
    rows=[r|{'batch':k} for k,v in groups.items() for r in v]
    require(stats=={'collections_commons':{'objects':68,'bytes':12013143},'map_project_art':{'objects':28,'bytes':3360084}}
            and len(rows)==len({r['sha256'] for r in rows})==len({r['key'] for r in rows})==d['object_count']==96
            and sum(r['bytes'] for r in rows)==d['original_bytes']==15373227,'Unexpected combined object count or bytes')
    return rows,stats

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sparse-paths',action='store_true')
    parser.add_argument('--upload',action='store_true')
    parser.add_argument('--report',type=Path);a=parser.parse_args()
    if a.sparse_paths:
        require(not a.upload and a.report is None,'Sparse paths read-only')
        print('\n'.join(sparse_paths(ROOT)));return
    require(a.report is not None,'Report required')
    if a.upload:mirror.require_upload_context()
    rows,stats=inventory(ROOT)
    if a.upload:
        _,_,public=mirror.config()
        rows=mirror.mirror_checked(ROOT,rows,public)
    result={'schema':'history-go-r2-combined-96-original-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
            'manifest_sha256':MANIFEST_SHA,'source_commit':SOURCE,'object_count':len(rows),'original_bytes':sum(r['bytes'] for r in rows),
            'batches':stats,'preserve_github_originals':True,'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f"{result['mode']}: {len(rows)} originals / {result['original_bytes']} unchanged bytes")

if __name__=='__main__':main()
