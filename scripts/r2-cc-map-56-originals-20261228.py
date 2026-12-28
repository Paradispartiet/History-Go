#!/usr/bin/env python3
"""Protected create-only mirror of existing openly licensed map illustrations."""
import argparse
import importlib.util
import json
from pathlib import Path,PurePosixPath
import re
import subprocess
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
SOURCE='7edd27f7cf69e1f8007cc1227594199ba6659f2f'
MANIFEST='docs/R2_CC_MAP_56_ORIGINALS_20261228.json'
MANIFEST_SHA='2bc0afbc98abf36510fc81ee809aa6de72307ab880b72aeb021f8c2fbe199d1d'
HELPER='scripts/r2-nature-originals-20261227.py'
REGISTRY='data/places/map-logos.json'
TIERS='data/places/map-icon-tiers.json'
_spec=importlib.util.spec_from_file_location('original_mirror',ROOT/HELPER)
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require

def safe(p):
    q=PurePosixPath(p)
    return p.startswith(('bilder/kart/steder/','data/places/','data/runtime/place-open/','js/ui/','scripts/')) and not q.is_absolute() and q.as_posix()==p and '..' not in q.parts and not any(c in p for c in '*?[]!\\\r\n')
def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-cc-map-56-originals-v1' and d['source_commit']==SOURCE and d['manual_dispatch_only'] is True
        and d['preserve_github_originals'] is True and d['production_enabled'] is False and d['approved_for_pages_exclusion'] is False,'Unexpected scope flags')
    return d
def sparse_paths(root):
    d=parse_manifest((Path(root)/MANIFEST).read_bytes())
    paths=d['exact_git_inputs']
    require(len(paths)==172 and all(safe(p) and re.fullmatch('[a-f0-9]{40}',h) for p,h in paths.items()),'Exact sparse input scope differs')
    return sorted('/'+p for p in paths)
def exact(root,p,h):
    f=root/p
    require(safe(p) and f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()),'Unsafe path')
    b=f.read_bytes()
    require(mirror.git_blob(b)==h,'Git bytes differ: '+p)
    for ref in ('HEAD',SOURCE):
        require(subprocess.check_output(['git','rev-parse',f'{ref}:{p}'],cwd=root,text=True).strip()==h,'Git bytes differ: '+p)
    return b
def map_license(r):
    cc=re.fullmatch(r'CC (BY(?:-SA)?) (2\.0|2\.5|3\.0|4\.0)(?: (NO))?',r['license'])
    require(cc is not None and (not cc[3] or cc[2]=='3.0'),'Map license not supported by canonical credit resolver')
    url=f"https://creativecommons.org/licenses/{cc[1].lower()}/{cc[2]}/"+('no/' if cc[3] else '')
    require(r['licenseUrl']==url,'Map license URL differs')
    return cc
def source_proof(r,target):
    receipts=r['sourceProof']
    require(receipts and len({x['title'] for x in receipts})==len(receipts),'Source evidence missing or duplicated')
    for x in receipts:
        require(isinstance(x['pageId'],int) and re.fullmatch('[a-f0-9]{40}',x['sha1']) and x['artist'].strip() and x['title'],'Source credit evidence missing')
        u=urlsplit(x['url']);pg=urlsplit(x['descriptionurl']);require(u.scheme=='https' and pg.scheme=='https','Insecure source receipt')
        require((u.hostname=='upload.wikimedia.org' and pg.hostname=='commons.wikimedia.org') or
                (u.hostname=='lokalhistoriewiki.no' and pg.hostname=='lokalhistoriewiki.no' and x.get('source')=='lokalhistoriewiki_file_wikitext'),'Unexpected source repository')
        lic=x['license'];require(re.match(r'^(CC BY(?:-SA)?\b|CC0\b|Public domain\b)',lic,re.I),'Source license not cleared')
        if lic!='Public domain':
            url=urlsplit(x['licenseUrl']);require(url.scheme in ('http','https') and url.hostname=='creativecommons.org','Source license URL differs')
        if lic.startswith('CC BY-SA'):
            ver=re.search(r'([1-4]\.\d)',lic)
            require(ver and target[1]=='BY-SA' and float(ver[1])<=float(target[2]),'Source license share-alike mismatch')
    return receipts
def inventory(root):
    root=Path(root);d=parse_manifest((root/MANIFEST).read_bytes());sparse_paths(root)
    require(subprocess.check_output(['git','rev-parse',SOURCE+'^{tree}'],cwd=root,text=True).strip()==d['source_tree'],'Pinned source tree differs')
    inputs={p:exact(root,p,h) for p,h in d['exact_git_inputs'].items()}
    registry=json.loads(inputs[REGISTRY]);tiers=json.loads(inputs[TIERS]);rows=[];seen=set();sources=0
    for r in d['rows']:
        target=map_license(r);receipts=source_proof(r,target);sources+=len(receipts)
        pid,p=r['placeId'],r['path'];v=r['variant']
        require(pid and p.startswith('bilder/kart/steder/') and p not in seen and r['runtime']==f'data/runtime/place-open/{pid}.json','Unexpected map owner/path')
        seen.add(p);b=inputs[p]
        require(len(b)==r['bytes'] and mirror.sha(b)==r['sha256'] and mirror.git_blob(b)==r['gitBlob']
            and b[:4]==b'RIFF' and b[8:12]==b'WEBP' and r['key']==f"media/v1/{r['sha256']}/{PurePosixPath(p).name}",'Map original bytes or key differs')
        a=[x for x in registry['approved'] if x.get('placeId')==pid and x.get('src')==p]
        vs=[x for x in registry['intakeVariants'] if x.get('placeId')==pid and x.get('src')==p]
        require(len(a)==len(vs)==1 and vs[0]==v and v['approved'] and v['gitBlob']==r['gitBlob'] and v['sha256']==r['sha256'] and v['bytes']==r['bytes']
            and v['creator']==r['creator'] and v['license']==r['license'] and v['licenseUrl']==r['licenseUrl'],'Exact active approved variant differs')
        review=v['visualReview']
        require(review['approved'] and review['reviewedGitBlob']==r['gitBlob'] and re.fullmatch('[a-f0-9]{64}',v['originalSha256'])
            and review['note'].strip() and r['references']==[x.strip() for x in review['reference'].split(';')]
            and all(urlsplit(x).scheme=='https' and not urlsplit(x).username and not urlsplit(x).password for x in r['references']),'Map right/review evidence differs')
        t=[x for x in tiers['variants'] if x.get('placeId')==pid and x.get('src')==p]
        require(len(t)==1 and t[0]['tier']=='gold' and t[0]['gitBlob']==r['gitBlob'] and t[0]['sha256']==r['sha256'],'Map tier differs')
        require(v['placeFile']==r['owner'] and mirror.git_blob(inputs[r['owner']])==r['ownerBlob'] and mirror.git_blob(inputs[r['runtime']])==r['runtimeBlob']
            and json.loads(inputs[r['owner']])['id']==json.loads(inputs[r['runtime']])['place']['id']==pid,'Map owner evidence differs')
        rows.append({k:r[k] for k in ('path','key','bytes','sha256','placeId')}|
            {'content_type':'image/webp','attribution':{'creator':r['creator'],'license':r['license'],'licenseUrl':r['licenseUrl'],'references':r['references'],'reviewNote':review['note'],'sourceProof':receipts}})
    require(len(rows)==len({r['key'] for r in rows})==len({r['sha256'] for r in rows})==d['object_count']==56
        and sum(r['bytes'] for r in rows)==d['original_bytes']==3109904 and sources==d['source_receipt_count']==119,'Batch count/bytes/source scope differs')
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
    result={'schema':'history-go-r2-cc-map-56-original-result-v1','mode':'verified-mirror' if a.upload else 'inventory',
        'manifest_sha256':MANIFEST_SHA,'source_commit':SOURCE,'object_count':len(rows),'original_bytes':sum(r['bytes'] for r in rows),
        'preserve_github_originals':True,'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f"{result['mode']}: {len(rows)} exact map originals / {result['original_bytes']} bytes")
if __name__=='__main__':main()
