#!/usr/bin/env python3
"""Protected create-only copy of 45 reviewed existing people/place images."""
import argparse,hashlib,importlib.util,json,re,subprocess
from pathlib import Path,PurePosixPath
from urllib.parse import urlsplit,unquote
ROOT=Path(__file__).resolve().parents[1]
SOURCE='cbbd830a315875fabe174da9d6eaf755e25b0574'
MANIFEST='docs/R2_PEOPLE_PLACE_45_ORIGINALS_20261228.json'
MANIFEST_SHA='9e99c482165d2fefaf70966d4b096c17e32dddc1fbc0a02e16d46731ddc0e384'
HELPER='scripts/r2-nature-originals-20261227.py'
ATTR='data/people/people_image_attributions.json'
_spec=importlib.util.spec_from_file_location('original_mirror',ROOT/HELPER)
mirror=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(mirror)
require=mirror.require
def safe(p):
    q=PurePosixPath(p)
    return p.startswith(('bilder/kort/people/','bilder/places/','data/people/','data/places/','data/runtime/','docs/research/','js/ui/','js/fagverk-sted.js',HELPER)) and not q.is_absolute() and q.as_posix()==p and '..' not in q.parts and not any(c in p for c in '*?[]!\\\r\n')
def parse_manifest(raw):
    require(mirror.sha(raw)==MANIFEST_SHA,'Exact manifest digest differs')
    d=json.loads(raw)
    require(d['schema']=='history-go-r2-people-place-45-originals-v1' and d['source_commit']==SOURCE and d['manual_dispatch_only'] is True and d['preserve_github_originals'] is True and d['production_enabled'] is False and d['approved_for_pages_exclusion'] is False,'Unexpected scope flags')
    return d
def sparse_paths(root):
    d=parse_manifest((Path(root)/MANIFEST).read_bytes())
    pins=d['exact_git_inputs']
    require(len(pins)==100 and all(safe(p) and re.fullmatch('[0-9a-f]{40}',h) for p,h in pins.items()),'Exact sparse input scope differs')
    return sorted('/'+p for p in pins)
def exact(root,p,h):
    f=root/p
    require(safe(p) and f.is_file() and not f.is_symlink() and f.resolve().is_relative_to(root.resolve()),'Unsafe path')
    b=f.read_bytes()
    require(mirror.git_blob(b)==h,'Git bytes differ: '+p)
    for ref in ('HEAD',SOURCE):
        require(subprocess.check_output(['git','rev-parse',f'{ref}:{p}'],cwd=root,text=True).strip()==h,'Git bytes differ: '+p)
    return b
def find(x,id,path):
    if isinstance(x,dict):
        if x.get('id')==id and x.get('image')==path:return [x]
        seq=x.values()
    elif isinstance(x,list):seq=x
    else:return []
    return [f for y in seq for f in find(y,id,path)]
def url_ok(u,host):
    q=urlsplit(u);return q.scheme=='https' and q.hostname==host and not q.username and not q.password and q.port is None
def source(r):
    m=r['meta'];lic=m['license']
    require(lic in ['CC BY-SA 3.0','CC BY-SA 4.0','CC BY-SA 3.0 at','CC BY 4.0'] and r['remote_license_label']==lic,'Source license differs')
    expected='https://creativecommons.org/licenses/'+{'CC BY-SA 3.0':'by-sa/3.0','CC BY-SA 4.0':'by-sa/4.0','CC BY-SA 3.0 at':'by-sa/3.0/at/deed.en','CC BY 4.0':'by/4.0'}[lic]
    require(r['remote_license_url'].replace('http://','https://').rstrip('/')==expected and (not m.get('licenseUrl') or m['licenseUrl'].replace('http://','https://').rstrip('/')==expected),'Source license URL differs')
    p=m['sourcePage'];require(url_ok(p,'commons.wikimedia.org') and unquote(urlsplit(p).path.removeprefix('/wiki/')).replace('_',' ')==r['source_title'] and url_ok(r['remote_original_url'],'upload.wikimedia.org') and isinstance(r['commons_pageid'],int) and r['commons_pageid']>0,'Source link differs')
    aliases={('victoria_terrasse','Leif Knutsen / Leifern','Leifern/Leif Knutsen')}
    require(m['source']=='wikimedia_commons' and m['credit'].strip() and (m['creator']==r['remote_artist'] or (r['id'],m['creator'],r['remote_artist']) in aliases),'Source creator or credit differs')
    require(re.fullmatch('[0-9a-f]{40}',r['remote_sha1']) and re.fullmatch('[0-9a-f]{64}',r['remote_source_sha256']) and r['source_review'].strip(),'Source proof missing')
def inventory(root):
    root=Path(root);d=parse_manifest((root/MANIFEST).read_bytes());sparse_paths(root)
    require(subprocess.check_output(['git','rev-parse',SOURCE+'^{tree}'],cwd=root,text=True).strip()==d['source_tree'],'Pinned source tree differs')
    inputs={p:exact(root,p,h) for p,h in d['exact_git_inputs'].items()}
    ledger=json.loads(inputs[ATTR]);rows=[];people=photos=0
    for r in d['rows']:
        m=r['meta'];p=r['path'];pid=r['id'];field=r['field'];b=inputs[p]
        require(len(b)==r['bytes'] and mirror.sha(b)==r['sha256'] and mirror.git_blob(b)==r['git_blob'] and r['key']==f"media/v1/{r['sha256']}/{PurePosixPath(p).name}",'Image bytes or key differs')
        source(r)
        owner=json.loads(inputs[r['source_file']]);runtime=json.loads(inputs[r['runtime']])
        if r['kind']=='place_photo':
            require(m.get('transformation','').strip(),'Transformation missing')
            require(m['license'] in ['CC BY-SA 3.0','CC BY-SA 4.0'],'Source license not permitted for crop')
            require(field in ['image','frontImage'] and p.startswith('bilder/places/') and r['runtime']==f'data/runtime/place-open/{pid}.json' and owner['id']==runtime['place']['id']==pid and owner[field]==runtime['place'][field]==p and owner[field+'Meta']==runtime['place'][field+'Meta']==m,'Place owner metadata differs')
            require((not m.get('sourceSha256') or m['sourceSha256']==r['remote_source_sha256']) and (not m.get('assetSha256') or m['assetSha256']==r['sha256']),'Transformation source/output digest differs')
            require(b[:4]==b'RIFF' and b[8:12]==b'WEBP' and r['content_type']=='image/webp','Place image MIME differs');photos+=1
        else:
            require(r['kind']=='person' and field=='image' and p.startswith('bilder/kort/people/') and r['content_type']=='image/jpeg' and b[:3]==b'\xff\xd8\xff' and hashlib.sha1(b).hexdigest()==r['remote_sha1'] and r['remote_source_sha256']==r['sha256'],'Portrait original bytes differ')
            for obj in [owner,runtime,json.loads(inputs[r['global_runtime']])]:
                records=find(obj,pid,p);require(len(records)==1 and records[0]['imageMeta']==m,'Portrait owner metadata differs')
            at=[x for x in ledger if x.get('personId')==pid and x.get('file')==p];require(at==[r['attribution']] and all(at[0][k]==m[k] for k in ['source','sourcePage','creator','credit','license','licenseUrl']),'Portrait attribution differs')
            rev=r['review'];require(rev in json.loads(inputs[r['review_file']])['selected'] and rev['personId']==pid and rev['sha1']==r['remote_sha1'] and rev['sha256']==r['sha256'] and rev['visualReview']==r['source_review'] and (rev['identity']['status']=='strong' or (rev['identity']['status']=='review' and rev['identity']['source']=='commons_name_search' and rev['identity']['evidence'] and 'Explicit manual selection' in rev['identity']['evidence'][0] and 'P18' in rev['identity']['evidence'][0])) and m['reviewStatus']=='manually_approved' and all(rev[k]==m[k] for k in ['creator','credit','license','licenseUrl','sourcePage']),'Portrait review differs');people+=1
        rows.append({k:r[k] for k in ['path','key','bytes','sha256','content_type','kind','id','field']}|{'attribution':m,'source_proof':{k:r[k] for k in ['remote_artist','remote_license_label','remote_license_url','remote_sha1','remote_source_sha256','remote_original_url','commons_pageid','source_title','source_review']}})
    require(len(rows)==len({r['key'] for r in rows})==len({r['sha256'] for r in rows})==len({r['path'] for r in rows})==d['object_count']==45 and sum(r['bytes'] for r in rows)==d['original_bytes']==29054462 and people==8 and photos==37,'Batch count or bytes differ')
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
    result={'schema':'history-go-r2-people-place-45-original-result-v1','mode':'verified-mirror' if a.upload else 'inventory','manifest_sha256':MANIFEST_SHA,'source_commit':SOURCE,'object_count':len(rows),'original_bytes':sum(r['bytes'] for r in rows),'preserve_github_originals':True,'production_enabled':False,'pages_exclusion_authorized':False,'objects':rows}
    a.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f"{result['mode']}: {len(rows)} exact originals / {result['original_bytes']} bytes")
if __name__=='__main__':main()
