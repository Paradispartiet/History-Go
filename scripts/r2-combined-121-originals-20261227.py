#!/usr/bin/env python3
"""Create-only mirror of exact reviewed existing People, collection and project art.

The inventory is read-only. No URL, source, production runtime, Pages inclusion,
or bucket setting is changed. The existing protected manual-main helper is the
only path that can create objects, and verifies unchanged bytes before/after.
"""
import argparse
import hashlib
import html
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import unicodedata

ROOT=Path(__file__).resolve().parents[1]
SOURCE='6df1e23be7dd46f5a87c8e06706ba3a0d8bb83df'
MANIFEST='docs/R2_COMBINED_121_ORIGINALS_20261227.json'
MANIFEST_SHA='8699bd81b7639a7c94ebc188a1ce84ea01b4e2bf2ec95f887741f251134bd2aa'
EXPECTED={'people_commons':{'objects':74,'bytes':61785060},'people_editorial':{'objects':17,'bytes':11633300},
          'collections_commons':{'objects':23,'bytes':2500560},'place_project_art':{'objects':7,'bytes':880060}}
RENDERERS={'js/ui/person-popup-v2.js','js/ui/place-rounds-visual-collections.js','dist/web/place-unified-surface.js'}
ATTRIBUTIONS={'data/people/people_image_attributions.json','data/cities/criciuma/people-image-attributions.json'}
_spec=importlib.util.spec_from_file_location('original_mirror',ROOT/'scripts/r2-nature-originals-20261227.py')
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require

def safe_path(path,prefix):
    p=PurePosixPath(path)
    return path.startswith(prefix) and not p.is_absolute() and p.as_posix()==path and '..' not in p.parts and not any(c in path for c in '*?[]!\\\r\n')

def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',html.unescape(re.sub('<[^>]+>',' ',str(s))).casefold()) if c.isalnum())

def url(s):
    return (s or '').replace('http://','https://').rstrip('/')

def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact approved manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-combined-121-originals-v1' and d['source_commit']==SOURCE
            and d['manual_dispatch_only'] is True and d['preserve_github_originals'] is True
            and d['production_enabled'] is False and d['approved_for_pages_exclusion'] is False,'Unexpected scope flags')
    require(set(d['groups'])==set(EXPECTED) and set(d['renderers'])==RENDERERS
            and set(d['attribution_files']).issubset(ATTRIBUTIONS) and d['attribution_files'],'Unexpected manifest groups')
    return d

def sparse_paths(root):
    d=parse_manifest((Path(root)/MANIFEST).read_bytes())
    paths={'/'+x for x in set(d['renderers'])|set(d['attribution_files'])}
    for group,rows in d['groups'].items():
        people=group.startswith('people_')
        for r in rows:
            for p,prefix in ((r['path'],'bilder/'),(r['source_file'],'data/people/' if people else 'data/places/'),
                             (r['runtime'],'data/runtime/people-all/' if people else 'data/runtime/place-open/')):
                require(safe_path(p,prefix),'Unsafe source path')
                paths.add('/'+p)
            if people:require(r['attribution_file'] in d['attribution_files'],'Unknown attribution file')
    require(len(paths)==248,'Unexpected pinned sparse scope')
    return sorted(paths)

def git_tree(root,ref):
    values=subprocess.check_output(['git','ls-tree','-r','-z',ref],cwd=root)
    result={}
    for value in values.split(b'\0'):
        if not value:continue
        meta,name=value.split(b'\t',1);mode,kind,blob=meta.decode().split()
        result[name.decode()]=(mode,kind,blob)
    return result

class Exact:
    def __init__(self,root):
        self.root=root;self.trees=[git_tree(root,r) for r in ('HEAD',SOURCE)]
        self.json_cache={}
    def raw(self,path,blob):
        f=self.root/path
        require(safe_path(path,path.split('/')[0]+'/') and f.is_file() and not f.is_symlink()
                and f.resolve().is_relative_to(self.root.resolve()),'Invalid source path')
        raw=f.read_bytes()
        require(mirror.git_blob(raw)==blob and all(t.get(path) in (('100644','blob',blob),('100755','blob',blob)) for t in self.trees),
                f'Git blob mismatch: {path}')
        return raw
    def data(self,path,blob):
        key=(path,blob)
        if key not in self.json_cache:self.json_cache[key]=json.loads(self.raw(path,blob))
        return self.json_cache[key]

def exact_image(ex,r):
    raw=ex.raw(r['path'],r['git_blob'])
    require(len(raw)==r['bytes'] and mirror.sha(raw)==r['sha256'] and r['key']==f"media/v1/{r['sha256']}/{PurePosixPath(r['path']).name}",'Original bytes or content address differ')
    require((r['content_type']=='image/webp' and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP')
            or (r['content_type']=='image/jpeg' and raw[:3]==b'\xff\xd8\xff')
            or (r['content_type']=='image/png' and raw[:8]==b'\x89PNG\r\n\x1a\n'),'Original format differs')
    return raw

def found(value,id,field,path,meta):
    if isinstance(value,dict):
        matches=[value] if value.get('id')==id and value.get(field)==path and (meta is None or value.get(field+'Meta')==meta) else []
        return matches+[m for v in value.values() for m in found(v,id,field,path,meta)]
    if isinstance(value,list):return [m for v in value for m in found(v,id,field,path,meta)]
    return []

def commons_license(r):
    m=r['meta']
    require(all(m.get(k) for k in ('sourcePage','creator','credit','license','licenseUrl'))
            and m['sourcePage'].startswith('https://commons.wikimedia.org/wiki/File:')
            and m['licenseUrl'].startswith('https://')
            and isinstance(r['commons_pageid'],int) and r['commons_pageid']>0
            and re.fullmatch('[a-f0-9]{40}',r['remote_sha1']) and r['remote_original_url'].startswith('https://upload.wikimedia.org/'),'Commons source evidence incomplete')
    require(norm(m['creator']) and norm(m['creator']) in norm(r['remote_artist']),'Commons artist differs')
    if m['license']=='Public domain':
        require(r['remote_license_label']=='Public domain','Public domain label differs')
    elif m['license'] in ('CC0','CC0 1.0'):
        require(norm(r['remote_license_label']) in ('cc0','cc01') and url(m['licenseUrl'])==url(r['remote_license_url']),'CC0 differs')
    else:
        require(m['license'].startswith(('CC BY ','CC BY-SA ')) and norm(m['license'])==norm(r['remote_license_label'])
                and url(m['licenseUrl'])==url(r['remote_license_url']),'CC license differs')

def validate_people_rights(r,is_commons):
    m=r['meta']
    if is_commons:
        require(m['source']=='wikimedia_commons','Commons source class differs')
        commons_license(r)
        require(r['source_sha1_exact'] is True or bool(m.get('modification')),'Modification missing on derivative')
    else:
        require(m.get('source')=='history_go_editorial_illustration' and m.get('reviewStatus')=='identity_and_editorial_review_passed'
                and m.get('mediaType')=='editorial_illustration' and all(m.get(k) for k in ('identityReference','disclosure','generatedAt','creator','credit','sourcePage'))
                and 'openai' in norm(m['creator']),'Editorial ownership or review missing')
        require((m['license'],m['licenseUrl']) in (('CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/'),
                    ('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/')),'Editorial license differs')
        require(not m.get('originalSha256') or m['originalSha256']==r['sha256'],'Registered original SHA differs')

def people_inventory(ex,d,r,is_commons):
    validate_people_rights(r,is_commons);raw=exact_image(ex,r)
    if is_commons:
        require(r['source_sha1_exact'] is (hashlib.sha1(raw).hexdigest()==r['remote_sha1']),'Original Commons SHA1 status differs')
    require(r['field']=='image' and r['id'] and r['runtime'].startswith('data/runtime/people-all/part-'),'Unexpected People scope')
    for field,blob in (('source_file','source_file_blob'),('runtime','runtime_blob')):
        source=ex.data(r[field],r[blob])
        require(len(found(source,r['id'],r['field'],r['path'],r['meta']))==1,'Canonical/runtime People record missing or ambiguous')
    reg=ex.data(r['attribution_file'],d['attribution_files'][r['attribution_file']])
    if isinstance(reg,dict):reg=reg['rows']
    matches=[x for x in reg if x.get('personId')==r['id'] and x.get('file')==r['path']]
    require(len(matches)==1 and matches[0]==r['attribution'],'Exact attribution record differs')
    require(all(str(r['meta'].get(k,''))==str(r['attribution'].get(k,'')) for k in ('source','sourcePage','creator','credit','license','licenseUrl','modification')),'Runtime/registry attribution differs')
    return {'personId':r['id'],'attribution':{k:r['meta'][k] for k in ('source','sourcePage','creator','credit','license','licenseUrl','modification','disclosure') if k in r['meta']}}

def collections_inventory(ex,r):
    require(r['field']=='image' and r['id'] and r['placeId'] and r['runtime']==f"data/runtime/place-open/{r['placeId']}.json"
            and r['collection'] in ('objects','structures','historical_events','productions'),'Unexpected active collection')
    exact_image(ex,r);m=r['meta'];commons_license(r)
    require(m.get('source') in (None,'oslo_museum_via_wikimedia_commons','norsk_folkemuseum_via_wikimedia_commons') and m.get('transformation'),'Collection source transformation missing')
    for field,blob in (('source_file','source_file_blob'),('runtime','runtime_blob')):
        source=ex.data(r[field],r[blob]); matches=found(source,r['id'],r['field'],r['path'],None)
        # An existing Ekeberg nested historical record has two identical aliases.
        # Never accept an alias with divergent metadata.
        require(bool(matches) and all(x.get(r['field']+'Meta')==m for x in matches),'Collection canonical/runtime row differs')
    return {'placeId':r['placeId'],'collection':r['collection'],'itemId':r['id'],'attribution':{k:m[k] for k in ('creator','credit','license','licenseUrl','sourcePage','transformation')}}

def place_art_inventory(ex,r):
    m=r['meta'];require(r['field'] in ('image','frontImage') and r['runtime']==f"data/runtime/place-open/{r['placeId']}.json",'Unexpected place art')
    exact_image(ex,r)
    require(m.get('creator') and m.get('credit') and 'openai' in norm(m['creator']) and m.get('source') in ('history_go_ai_generated','openai_imagegen'),'Project original artist/source missing')
    if m.get('license')=='Original AI-generert illustrasjon':
        require(m.get('source')=='history_go_ai_generated' and m.get('outputSha256')==r['sha256'] and m.get('outputBytes')==r['bytes']
                and m.get('sourcePage','').startswith('https://github.com/Paradispartiet/History-Go/blob/main/'),'Project original file hash/credit differs')
    else:
        require(m.get('license')=='project_asset' and m.get('source')=='openai_imagegen' and m.get('assetType')=='editorial_illustration'
                and m.get('generationMethod')=='openai_imagegen' and m.get('representationScope') and m.get('architecturalReferenceUrls')
                and all(x.startswith('https://') for x in m['architecturalReferenceUrls']),'Project artwork license or provenance differs')
    for field,blob in (('source_file','source_file_blob'),('runtime','runtime_blob')):
        require(len(found(ex.data(r[field],r[blob]),r['placeId'],r['field'],r['path'],m))==1,'Place canonical/runtime artwork differs')
    return {'placeId':r['placeId'],'field':r['field'],'attribution':{k:m[k] for k in ('source','sourcePage','creator','credit','license','representationScope') if k in m}}

def inventory(root):
    root=Path(root);sparse_paths(root);d=parse_manifest((root/MANIFEST).read_bytes());ex=Exact(root)
    for p,blob in d['renderers'].items():ex.raw(p,blob)
    stats={};rows=[]
    for group,group_rows in d['groups'].items():
        stats[group]={'objects':len(group_rows),'bytes':sum(r['bytes'] for r in group_rows)}
        for r in group_rows:
            if group.startswith('people_'):extra=people_inventory(ex,d,r,group=='people_commons')
            elif group=='collections_commons':extra=collections_inventory(ex,r)
            else:extra=place_art_inventory(ex,r)
            rows.append({k:r[k] for k in ('path','key','bytes','sha256','content_type')}|extra|{'batch':group})
    require(stats==EXPECTED and len(rows)==len({r['path'] for r in rows})==len({r['key'] for r in rows})==len({r['sha256'] for r in rows})==d['object_count']==121
            and sum(r['bytes'] for r in rows)==d['original_bytes']==76798980,'Combined count or bytes differ')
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
        _,_,public=mirror.config();rows=mirror.mirror_checked(ROOT,rows,public)
    result={'schema':'history-go-r2-combined-121-original-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
            'manifest_sha256':MANIFEST_SHA,'source_commit':SOURCE,'object_count':len(rows),'original_bytes':sum(r['bytes'] for r in rows),
            'batches':stats,'preserve_github_originals':True,'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f"{result['mode']}: {len(rows)} originals / {result['original_bytes']} unchanged bytes")
if __name__=='__main__':main()
