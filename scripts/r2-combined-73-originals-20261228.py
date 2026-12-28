#!/usr/bin/env python3
"""Create-only mirror of 73 reviewed original media objects; five aliases remain in Git."""
import argparse
import hashlib
import html
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import unicodedata
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
SOURCE='d861e31006ac19bb8126936c7d4c5f3c1316d9ec'
MANIFEST='docs/R2_COLLECTION_MAP_ORIGINALS_20261228.json'
MANIFEST_SHA='36105097347a73b881c642ee44cd6148945e5d295fc931125d039379b111e2b9'
HELPER='scripts/r2-nature-originals-20261227.py'
REGISTRY='data/places/map-logos.json'
TIERS='data/places/map-icon-tiers.json'
_spec=importlib.util.spec_from_file_location('original_mirror',ROOT/HELPER)
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require

def safe_path(p):
    q=PurePosixPath(p)
    return p.startswith(('bilder/','data/','js/','dist/','scripts/')) and not q.is_absolute() and q.as_posix()==p and '..' not in q.parts and not any(c in p for c in '*?[]!\\\r\n')

def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',html.unescape(re.sub('<[^>]+>',' ',str(s))).casefold()) if c.isalnum())

def license_label(s):
    return norm(s).replace('norway','no').replace('cc01'+'0','cc0')

def license_url(s):
    u=urlsplit(s)
    require(u.scheme in ('http','https') and u.hostname=='creativecommons.org','Unrecognized CC license URL')
    return re.sub(r'/deed(?:\.[a-z-]+)?/?$','',u.path).rstrip('/')

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact approved manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-combined-73-originals-v1' and d['source_commit']==SOURCE
        and d['manual_dispatch_only'] is True and d['preserve_github_originals'] is True
        and d['production_enabled'] is False and d['pages_exclusion_authorized'] is False,
        'Unexpected scope flags')
    c=d['collection_source_manifest']
    require(c['source_commit']==SOURCE and c['manual_dispatch_only'] is True and c['preserve_github_originals'] is True
        and c['production_enabled'] is False and c['approved_for_pages_exclusion'] is False,'Collection scope flags differ')
    return d

def sparse_paths(root):
    d=parse_manifest((Path(root)/MANIFEST).read_bytes())
    paths=d['exact_git_inputs']
    require(len(paths)==172 and all(safe_path(p) and re.fullmatch('[0-9a-f]{40}',h) for p,h in paths.items()),'Invalid exact sparse inputs')
    return sorted('/'+p for p in paths)

def exact(root,p,blob):
    f=root/p
    require(safe_path(p) and f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()),'Unsafe exact source path')
    raw=f.read_bytes()
    require(mirror.git_blob(raw)==blob,'Git bytes differ: '+p)
    for ref in ('HEAD',SOURCE):
        actual=subprocess.check_output(['git','rev-parse',f'{ref}:{p}'],cwd=root,text=True).strip()
        require(actual==blob,'Git bytes differ: '+p)
    return raw

def find_nodes(v,r):
    if isinstance(v,dict):
        found=[v] if v.get('id')==r['id'] and v.get('image')==r['path'] and v.get('imageMeta')==r['meta'] else []
        return found+[n for a in v.values() for n in find_nodes(a,r)]
    if isinstance(v,list):
        return [n for a in v for n in find_nodes(a,r)]
    return []

def exact_image(r,inputs,blob_field):
    p=r['path'];raw=inputs[p]
    require(p.startswith('bilder/') and mirror.git_blob(raw)==r[blob_field] and mirror.sha(raw)==r['sha256']
        and len(raw)==r['bytes'],'Original image bytes differ: '+p)
    require((r['content_type']=='image/webp' and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP')
        or (r['content_type']=='image/png' and raw[:8]==b'\x89PNG\r\n\x1a\n'),'Original image MIME differs: '+p)

def collection_row(r,inputs,group):
    exact_image(r,inputs,'git_blob')
    m=r['meta']
    require(r['runtime']==f"data/runtime/place-open/{r['placeId']}.json" and r['source_file'].startswith('data/places/'),'Collection owner differs')
    for p,k in ((r['source_file'],'source_file_blob'),(r['runtime'],'runtime_blob')):
        raw=inputs[p]; require(mirror.git_blob(raw)==r[k] and len(find_nodes(json.loads(raw),r))==1,'Collection source/runtime row differs')
    require(m.get('credit') and m.get('sourcePage','').startswith('https://'),'Incomplete credit')
    require(not m.get('assetSha256') or m['assetSha256']==r['sha256'],'Asset SHA differs')
    if group=='commons':
        require(urlsplit(m['sourcePage']).hostname=='commons.wikimedia.org' and isinstance(r['commons_pageid'],int)
            and re.fullmatch('[0-9a-f]{40}',r['remote_sha1']) and r['remote_original_url'].startswith('https://upload.wikimedia.org/'),'Commons evidence missing')
        artist=norm(r['remote_artist'])
        require((m.get('creator') and norm(m['creator']) in artist) or (not m.get('creator') and artist and artist in norm(m['credit'])),'Commons creator differs')
        require(license_label(m['license'])==license_label(r['remote_license_label']),'Commons license label differs')
        if m['license']!='Public domain':
            require(m['license'].startswith(('CC BY ','CC BY-SA ','CC0')) and m['licenseUrl'].startswith('https://')
                and license_url(m['licenseUrl'])==license_url(r['remote_license_url']),'Commons license URL differs')
            if not m['license'].startswith('CC0'):require(m.get('transformation'),'Modification disclosure missing')
        if r.get('source_sha1_exact'):require(hashlib.sha1(inputs[r['path']]).hexdigest()==r['remote_sha1'],'Exact Commons source SHA1 differs')
    else:
        require(m.get('license')=='project_asset' or re.search('History Go|OpenAI',' '.join(str(m.get(k,'')) for k in ('creator','credit','source')),re.I),'Project provenance missing')
        require(m.get('representationScope') or m.get('disclosure') or m.get('source')=='history_go_editorial_illustration','Illustration disclosure missing')
    return {k:r[k] for k in ('path','bytes','key','sha256','content_type','placeId','collection')}|{'itemId':r['id'],'attribution':m,'batch':group}

def map_row(r,inputs,reg,tiers):
    exact_image(r,inputs,'gitBlob');pid,p=r['placeId'],r['path']
    require(p.startswith('bilder/kart/steder/') and pid.startswith('criciuma_') and r['runtime']==f'data/runtime/place-open/{pid}.json','Map scope differs')
    a=[x for x in reg['approved'] if x.get('placeId')==pid and x.get('src')==p]
    v=[x for x in reg['intakeVariants'] if x.get('placeId')==pid and x.get('src')==p]
    require(len(a)==len(v)==1,'Approved map absent or ambiguous')
    v=v[0];vr=v['visualReview'];c=r['credit']
    require(v['approved'] and v['gitBlob']==r['gitBlob'] and v['sha256']==r['sha256'] and v['bytes']==r['bytes']
        and v['creator']=='History Go' and v['license']=='project_asset' and not v['licenseUrl']
        and re.fullmatch('[0-9a-f]{64}',v['originalSha256']),'Approved project artwork differs')
    require(vr['approved'] and vr['reviewedGitBlob']==r['gitBlob'] and vr['note']==c['reviewNote']
        and 'CC BY 4.0' in vr['note'] and 'Illustrasjon' in vr['note'],'Map review differs')
    require(c['sourceReferences']==[x.strip() for x in vr['reference'].split(';')]
        and all(x.startswith('https://') for x in c['sourceReferences']),'Map source references differ')
    t=[x for x in tiers['variants'] if x.get('placeId')==pid and x.get('src')==p]
    require(len(t)==1 and t[0]['tier']=='gold' and t[0]['gitBlob']==r['gitBlob'] and t[0]['sha256']==r['sha256'],'Map tier differs')
    require(v['placeFile']==r['owner'] and mirror.git_blob(inputs[r['owner']])==r['ownerBlob']
        and mirror.git_blob(inputs[r['runtime']])==r['runtimeBlob'],'Map owner evidence differs')
    owner=json.loads(inputs[r['owner']]);runtime=json.loads(inputs[r['runtime']])['place']
    require(owner['id']==runtime['id']==pid and owner['physicalVisitDisabled'] is True and runtime['physicalVisitDisabled'] is True
        and owner.get('coordStatus')==runtime.get('coordStatus'),'Map physical lock differs')
    return {k:r[k] for k in ('path','bytes','key','sha256','content_type','placeId')}|{'attribution':c,'batch':'map_project_art'}

def inventory(root):
    root=Path(root);d=parse_manifest((root/MANIFEST).read_bytes());sparse_paths(root)
    require(subprocess.check_output(['git','rev-parse',SOURCE+'^{tree}'],cwd=root,text=True).strip()==d['source_tree'],'Pinned source tree differs')
    exact(root,HELPER,d['mirror_helper_blob'])
    inputs={p:exact(root,p,h) for p,h in d['exact_git_inputs'].items()}
    c=d['collection_source_manifest'];groups=c['groups']
    require(set(groups)=={'commons','project_illustrations'} and len(groups['commons'])==39 and len(groups['project_illustrations'])==22
        and len(c['aliases'])==5,'Unexpected collection scope')
    rows=[]
    for group,entries in groups.items():
        for r in entries:rows.append(collection_row(r,inputs,group))
    reg=json.loads(inputs[REGISTRY]);tiers=json.loads(inputs[TIERS])
    rows.extend(map_row(r,inputs,reg,tiers) for r in d['map_rows'])
    originals={r['path']:r for r in rows}
    require(len(originals)==len(rows)==73 and len({r['sha256'] for r in rows})==73 and len({r['key'] for r in rows})==73,'Duplicate original')
    for r in rows:
        require(r['key']==f"media/v1/{r['sha256']}/{PurePosixPath(r['path']).name}",'Content-address mismatch')
        r['aliases']=[r['path']];r['alias_attributions']=[]
    seen=set(originals)
    for a in c['aliases']:
        r=originals.get(a['representative'])
        require(r and a['path'] not in seen and r['batch']=='commons' and all(r[k]==a[k] for k in ('sha256','key','bytes','content_type')),'Alias representative differs')
        ar=collection_row(a,inputs,'commons');r['aliases'].append(a['path'])
        r['alias_attributions'].append({k:ar[k] for k in ('path','placeId','itemId','collection','attribution')})
        seen.add(a['path'])
    require(len(seen)==d['source_path_count']==78 and sum(r['bytes'] for r in rows)==d['original_bytes']==12845133
        and sum(r['bytes']*len(r['aliases']) for r in rows)==d['source_path_bytes']==13618313,'Batch byte or alias totals differ')
    stats={g:{'objects':sum(r['batch']==g for r in rows),'bytes':sum(r['bytes'] for r in rows if r['batch']==g)} for g in ('commons','project_illustrations','map_project_art')}
    require(stats['map_project_art']['objects']==12,'Map count differs')
    return rows,stats

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--sparse-paths',action='store_true');p.add_argument('--upload',action='store_true');p.add_argument('--report',type=Path);a=p.parse_args()
    if a.sparse_paths:
        require(not a.upload and a.report is None,'Sparse paths read-only')
        print('\n'.join(sparse_paths(ROOT)));return
    require(a.report is not None,'Report required')
    if a.upload:mirror.require_upload_context()
    rows,stats=inventory(ROOT)
    if a.upload:
        _,_,public=mirror.config();rows=mirror.mirror_checked(ROOT,rows,public)
    result={'schema':'history-go-r2-combined-73-original-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
        'manifest_sha256':MANIFEST_SHA,'source_commit':SOURCE,'object_count':len(rows),'original_bytes':sum(r['bytes'] for r in rows),
        'source_path_count':sum(len(r['aliases']) for r in rows),'source_path_bytes':sum(r['bytes']*len(r['aliases']) for r in rows),
        'batches':stats,'preserve_github_originals':True,'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f"{result['mode']}: {len(rows)} exact originals / {result['original_bytes']} bytes, {result['source_path_count']} source paths")
if __name__=='__main__':main()
