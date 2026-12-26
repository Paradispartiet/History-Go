#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const fields = ['image','cardImage','frontImage'];
const index = 'data/places/places_index.json';
const historical = 'fbda1eec05e8a9fc9567b6bb12c3c608edff1db4';
const git = (...args) => execFileSync('git',args,{encoding:'utf8',maxBuffer:128*1024*1024});
const value = (p,k) => typeof p?.[k]==='string' && p[k].trim() ? p[k].trim() : null;
const has = p => fields.some(k=>value(p,k));
function inspectWikimedia(url) {
  const m = url.match(/^https?:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/(?:commons|no|en)\/(?:thumb\/)?([0-9a-f])\/([0-9a-f]{2})\/([^/?#]+)/i);
  if (!m) return null;
  let name;
  try { name=decodeURIComponent(m[3]).replace(/ /g,'_'); }
  catch { return {malformedEncoding:true}; }
  const hash=createHash('md5').update(name,'utf8').digest('hex');
  const expected=hash[0]+'/'+hash.slice(0,2);
  const actual=m[1]+'/'+m[2];
  return actual===expected ? null : {actual,expected,candidate:url.replace('/'+actual+'/','/'+expected+'/')};
}

const standardWidths=new Set([20,40,60,120,250,330,500,960,1280,1920,3840]);
function inspectWikimediaWidth(url){
  const m=url.match(/^https?:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/(?:commons|no|en)\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/?#]+\/(\d+)px-/i);
  if(!m||standardWidths.has(Number(m[1])))return null;
  const requested=Number(m[1]);
  const suggested=[...standardWidths].find(n=>n>=requested)||3840;
  return {requested,suggested,reason:'Direct thumbnail width is not in the documented Wikimedia production size list',candidate:url.replace('/'+m[1]+'px-','/'+suggested+'px-')};
}

function compare(old,now,paths) {
  const current=new Map(now.map(p=>[p.id,p]));
  const previous=new Map(old.map(p=>[p.id,p]));
  assert.equal(current.size,now.length,'Duplicate current place ID');
  assert.equal(previous.size,old.length,'Duplicate historical place ID');
  const report={historicalPlaces:old.length,currentPlaces:now.length,historicalWithImages:old.filter(has).length,currentWithImages:now.filter(has).length,removedPlacesWithImages:[],lostFields:[],changedFields:[],missingLocalPaths:[],invalidWikimediaPaths:[],nonstandardWikimediaWidths:[],unclassifiedPaths:[],externalReferenceCount:0,localReferenceCount:0};
  for(const p of old){
    const q=current.get(p.id);
    if(!q){if(has(p))report.removedPlacesWithImages.push({id:p.id,name:p.name,previous:Object.fromEntries(fields.map(k=>[k,value(p,k)]))});continue;}
    for(const k of fields){
      const a=value(p,k),b=value(q,k);
      if(a&&!b)report.lostFields.push({id:p.id,name:p.name,field:k,previous:a,allImagesLost:!has(q)});
      else if(a&&b&&a!==b)report.changedFields.push({id:p.id,name:p.name,field:k,previous:a,current:b});
    }
  }
  for(const p of now)for(const k of fields){
    const url=value(p,k);if(!url)continue;
    const row={id:p.id,name:p.name,field:k,url};
    if(/^https?:\/\//i.test(url)){
      report.externalReferenceCount++;
      const issue=inspectWikimedia(url);
      if(issue)report.invalidWikimediaPaths.push({...row,...issue});
      const width=inspectWikimediaWidth(url);
      if(width)report.nonstandardWikimediaWidths.push({...row,...width});
    }else if(/^(?:\.\/|\/)?(?:bilder|assets|data|images)\//.test(url)){
      report.localReferenceCount++;
      let path;
      try{path=decodeURIComponent(url.split(/[?#]/)[0].replace(/^\.?\//,''));}
      catch{report.unclassifiedPaths.push({...row,reason:'malformed URI'});continue;}
      if(!paths.has(path))report.missingLocalPaths.push({...row,path});
    }else{report.unclassifiedPaths.push(row);}
  }
  return report;
}

function inspectLayers(now,readJson) {
  const result={canonicalChecked:0,runtimeChecked:0,canonicalMissing:[],runtimeMissing:[],differences:[],sameOriginalCandidates:[]};
  const cached=new Map();
  const get=file=>{
    if(!cached.has(file))cached.set(file,readJson(file));
    return cached.get(file);
  };
  for(const indexed of now){
    const id=indexed.id;
    const source=typeof indexed.sourceFile==='string' ? indexed.sourceFile.replace(/^data\//,'') : '';
    const validSource=source.startsWith('places/')&&!source.split('/').includes('..');
    const raw=validSource?get('data/'+source):null;
    const rows=Array.isArray(raw)?raw:Array.isArray(raw?.places)?raw.places:raw?[raw]:[];
    const canonical=rows.find(row=>row?.id===id);
    if(canonical)result.canonicalChecked++;
    else result.canonicalMissing.push({id,source:source||null});
    const runtimeFile=typeof id==='string'&&!/[\/\\]/.test(id)&&id!=='.'&&id!=='..'?'data/runtime/place-open/'+id+'.json':null;
    const runtime=runtimeFile?get(runtimeFile)?.place:null;
    if(runtime?.id===id)result.runtimeChecked++;
    else result.runtimeMissing.push({id,path:runtimeFile});
    for(const field of fields) {
      const i=value(indexed,field),c=value(canonical,field),r=value(runtime,field);
      if(canonical&&c!==i)result.differences.push({id,field,layer:'canonical_to_index',canonical:c,index:i});
      const expected=canonical&&Object.hasOwn(canonical,field)?c:i;
      if(runtime?.id===id&&expected!==r)result.differences.push({id,field,layer:'expected_to_runtime',expected,runtime:r});
    }
    if(value(indexed,'image')&&value(indexed,'image')===value(indexed,'frontImage'))result.sameOriginalCandidates.push({id,url:indexed.image});
  }
  return result;
}
function historicalLoss(old,now){
  const byId=new Map(now.map(p=>[p.id,p]));
  return {
    places:old.length,withImages:old.filter(has).length,
    activeWithAllImagesLost:old.filter(p=>has(p)&&byId.has(p.id)&&!has(byId.get(p.id))).map(p=>({id:p.id,name:p.name,previous:Object.fromEntries(fields.map(k=>[k,value(p,k)]))})),
    activeLostFields:old.flatMap(p=>byId.has(p.id)?fields.filter(k=>value(p,k)&&!value(byId.get(p.id),k)).map(k=>({id:p.id,name:p.name,field:k,previous:value(p,k)})):[]),
  };
}


const imageAssetRoots=['bilder/places/','bilder/steder/','bilder/illustrasjoner/places/','bilder/kort/places/','bilder/QuizCards/','assets/places/'];
const imageExtension=/\.(?:jpg|jpeg|png|webp|svg|avif|gif)$/i;
const nameKey=s=>s.normalize('NFC').toLowerCase().replace(/[\s-]+/g,'_');
const roleSuffixes=[
  ['front_portrait','front'],['frontimage','front'],['front_image','front'],['portrait','front'],
  ['front','front'],['cardimage','card'],['card_image','card'],['quizcard','card'],['card','card'],
  ['hero','hero'],['landscape','hero'],['image','hero'],['photo','hero'],['img','hero'],['scene','illustration']
];
function localPath(value){
  if(!value||/^https?:\/\//i.test(value))return null;
  try{return decodeURIComponent(value.split(/[?#]/)[0].replace(/^\.?\//,''));}
  catch{return null;}
}
function inspectUnlinkedAssetCandidates(now,paths,readJson=()=>null){
  // cardImage is an obsolete legacy field. QuizCards are flip support only,
  // never Place hero/front images. Preserve and classify other references.
  const canonicalFields=['image','frontImage'];
  const allAssetFields=[...fields,'imageCard','quizCardImage'];
  const hasCanonical=p=>canonicalFields.some(k=>value(p,k));
  const ids=new Map(),indexed=new Set(),references=new Map(),unfilled=[];
  function register(p,id,layer){
    if(!p||p.id!==id)return;
    for(const k of allAssetFields){
      const path=localPath(value(p,k));
      if(!path)continue;
      if(layer==='index')indexed.add(path);
      if(!references.has(path))references.set(path,[]);
      references.get(path).push({id,layer,field:k});
    }
  }
  for(const p of now){
    const key=nameKey(p.id);
    if(!ids.has(key))ids.set(key,[]);
    ids.get(key).push(p);
    register(p,p.id,'index');
    const source=typeof p.sourceFile==='string'?p.sourceFile.replace(/^data\//,''):'';
    if(source.startsWith('places/')&&!source.split('/').includes('..')){
      const raw=readJson('data/'+source);
      const rows=Array.isArray(raw)?raw:Array.isArray(raw?.places)?raw.places:raw?[raw]:[];
      register(rows.find(row=>row?.id===p.id),p.id,'canonical');
    }
    if(typeof p.id==='string'&&!/[\/\\]/.test(p.id)&&p.id!=='.'&&p.id!=='..'){
      register(readJson('data/runtime/place-open/'+p.id+'.json')?.place,p.id,'runtime');
    }
    if(!hasCanonical(p))unfilled.push(p.id);
  }
  const candidates=[],existingRoleReferences=[],legacyOrQuizReview=[];
  let considered=0,ambiguous=0;
  for(const path of [...paths].sort()){
    if(!imageAssetRoots.some(root=>path.startsWith(root))||!imageExtension.test(path))continue;
    considered++;
    if(indexed.has(path))continue;
    const parts=path.split('/');
    const stem=nameKey(parts.at(-1).replace(imageExtension,''));
    const parent=nameKey(parts.at(-2));
    const matches=new Map();
    const pathRole=path.startsWith('bilder/QuizCards/')?'quiz_card':path.startsWith('bilder/kort/places/')?'legacy_card':path.startsWith('bilder/illustrasjoner/places/')?'illustration':'unspecified';
    function add(key,role,match){
      for(const p of ids.get(key)||[]){
        if(!matches.has(p.id))matches.set(p.id,{p,role:pathRole==='quiz_card'||pathRole==='legacy_card'?pathRole:role,match});
      }
    }
    add(stem,pathRole,'exact_filename_place_id');
    for(const [suffix,role] of roleSuffixes){
      if(stem.endsWith('_'+suffix))add(stem.slice(0,-suffix.length-1),role,'filename_place_id_plus_role');
      if(stem===suffix)add(parent,role,'exact_parent_place_id_and_role_filename');
    }
    if(matches.size>1){ambiguous++;continue;}
    if(matches.size===0)continue;
    const {p,role,match}=[...matches.values()][0];
    const refs=references.get(path)||[];
    const missing=canonicalFields.filter(k=>!value(p,k));
    const reviewFlags=[];
    if(parts.some(part=>/^(?:candidates?|drafts?|archive[d]?|previews?|rejected|inactive)$/i.test(part)))reviewFlags.push('candidate_or_archive_folder');
    if(role==='illustration'||/\.svg$/i.test(path))reviewFlags.push('illustration_or_svg_requires_review');
    const record={id:p.id,name:p.name,path,role,match,missingFields:missing,allFieldsEmpty:!hasCanonical(p),reviewFlags};
    if(refs.length){existingRoleReferences.push({...record,references:refs});continue;}
    if(['quiz_card','legacy_card','card'].includes(role)){
      legacyOrQuizReview.push({...record,reason:'Not a canonical hero/front image; check separate QuizCard binding or legacy archive if needed'});continue;
    }
    if(missing.length===0)continue;
    if(hasCanonical(p)&&!((role==='front'&&missing.includes('frontImage'))||(role==='hero'&&missing.includes('image'))))continue;
    candidates.push(record);
  }
  const order=(a,b)=>a.id.localeCompare(b.id)||a.path.localeCompare(b.path);
  candidates.sort(order);existingRoleReferences.sort(order);legacyOrQuizReview.sort(order);
  return {
    scope:'Tracked image paths and role-aware exact matches. Canonical image/frontImage only; legacy cardImage is not a missing field. Canonical/Runtime imageCard and quizCardImage references are not unlinked. QuizCards and legacy card assets never become hero/front candidates. No automatic activation, image decoding, visual identity, license or non-Place reference proof.',
    trackedImagePathsConsidered:considered,
    placesWithoutCanonicalIndexImageFields:unfilled.length,
    ambiguousPathMatchesExcluded:ambiguous,
    existingNonIndexRoleReferencePaths:existingRoleReferences.length,
    existingRoleReferences,
    legacyOrQuizPathsForSeparateReview:legacyOrQuizReview.length,
    legacyOrQuizReview,
    candidatePaths:candidates.length,
    candidatePlaces:new Set(candidates.map(c=>c.id)).size,
    candidatePlacesWithAllFieldsEmpty:new Set(candidates.filter(c=>c.allFieldsEmpty).map(c=>c.id)).size,
    candidates
  };
}

function selfTest(){
  const old=[{id:'a',image:'bilder/a.webp',cardImage:'bilder/old.webp'},{id:'b',image:'bilder/b.webp'},{id:'gone',image:'bilder/gone.webp'}];
  const now=[{id:'a',image:'bilder/new.webp'},{id:'b'},{id:'c',image:'https://upload.wikimedia.org/wikipedia/commons/7/70/2019-08-23_Oslo_09_-_Youngstorget.jpg'}];
  const r=compare(old,now,new Set(['bilder/new.webp']));
  assert.equal(r.lostFields.length,2);assert.equal(r.lostFields.filter(x=>x.allImagesLost).length,1);
  assert.equal(r.changedFields.length,1);assert.equal(r.removedPlacesWithImages.length,1);
  assert.equal(r.missingLocalPaths.length,0);assert.equal(r.invalidWikimediaPaths[0].expected,'2/28');
  assert.equal(inspectWikimedia('https://upload.wikimedia.org/wikipedia/commons/2/28/2019-08-23_Oslo_09_-_Youngstorget.jpg'),null);
  assert.equal(compare([], [{id:'d',image:'bilder/missing.webp'}],new Set()).missingLocalPaths.length,1);
  const invalidThumb='https://upload.wikimedia.org/wikipedia/commons/thumb/2/28/2019-08-23_Oslo_09_-_Youngstorget.jpg/1024px-2019-08-23_Oslo_09_-_Youngstorget.jpg';
  assert.equal(inspectWikimediaWidth(invalidThumb).suggested,1280);
  assert.equal(inspectWikimediaWidth(invalidThumb.replace('1024px-','1280px-')),null);
  assert.equal(inspectWikimediaWidth('https://other.example/thumb/1024px-example.jpg'),null);
  const layer=inspectLayers([{id:'a',sourceFile:'places/a.json',image:'x',frontImage:'x'}],p=>p==='data/places/a.json'?{id:'a',image:'y'}:p==='data/runtime/place-open/a.json'?{place:{id:'a',image:'y',frontImage:'x'}}:null);
  assert.equal(layer.canonicalChecked,1);
  assert.equal(layer.runtimeChecked,1);
  assert.equal(layer.differences.filter(x=>x.layer==='canonical_to_index').length,2);
  assert.equal(layer.differences.filter(x=>x.layer==='expected_to_runtime').length,0);
  assert.equal(layer.sameOriginalCandidates.length,1);
  assert.equal(historicalLoss(old,now).activeWithAllImagesLost.length,1);
  const unlinked=inspectUnlinkedAssetCandidates(
    [{id:'test_site',name:'Site'},{id:'occupied',image:'bilder/places/occupied.webp'},{id:'shared',image:'bilder/places/test_site.webp'},{id:'town',image:'bilder/places/town.webp'},{id:'spare',image:'bilder/places/spare.webp'},{id:'collision'},{id:'collision_hero'}],
    new Set(['bilder/places/test_site.webp','bilder/places/draft/test-site_hero.JPG','bilder/places/test_site/front_portrait.webp','bilder/kort/places/test_site.PNG','bilder/badges/test_site.webp','bilder/places/test_site_nearby.webp','bilder/places/occupied.webp','bilder/places/town_front_portrait.webp','bilder/places/spare_unrelated.webp','bilder/places/collision_hero.webp'])
  );
  assert.equal(unlinked.candidates.filter(x=>x.id==='test_site').length,2);
  assert.equal(unlinked.candidates.filter(x=>x.id==='town'&&x.role==='front').length,1);
  assert.equal(unlinked.candidates.find(x=>x.path.includes('/draft/')).reviewFlags[0],'candidate_or_archive_folder');
  assert.equal(unlinked.ambiguousPathMatchesExcluded,1);
  assert.equal(unlinked.candidatePaths,3);
  assert.equal(unlinked.legacyOrQuizPathsForSeparateReview,1);
  assert.equal(unlinked.candidatePlacesWithAllFieldsEmpty,1);
  const roleAware=inspectUnlinkedAssetCandidates([
    {id:'a',sourceFile:'places/a.json',image:'bilder/places/a.webp'},
    {id:'b',sourceFile:'places/b.json',image:'bilder/places/b.webp'},
    {id:'c',image:'bilder/places/c.webp'}
  ],new Set(['bilder/kort/places/a.webp','bilder/QuizCards/b.webp','bilder/QuizCards/c.webp','bilder/places/c_front_portrait.webp']),
  p=>p==='data/places/a.json'?{id:'a',imageCard:'bilder/kort/places/a.webp'}:p==='data/runtime/place-open/b.json'?{place:{id:'b',quizCardImage:'bilder/QuizCards/b.webp'}}:null);
  assert.equal(roleAware.existingNonIndexRoleReferencePaths,2);
  assert.equal(roleAware.legacyOrQuizPathsForSeparateReview,1);
  assert.equal(roleAware.candidatePaths,1);
  assert.equal(roleAware.candidates[0].role,'front');
}
selfTest();
if(process.argv.includes('--self-test')){console.log('Image recovery audit self-test passed');process.exit(0);}
const args=process.argv.slice(2);
const opt=(key,fallback)=>{const i=args.indexOf(key);return i<0?fallback:args[i+1];};
const base=git('rev-parse','--verify',opt('--base',historical)+'^{commit}').trim();
const head=git('rev-parse','--verify',opt('--head','HEAD')+'^{commit}').trim();
const old=JSON.parse(git('show',base+':'+index));
const now=JSON.parse(git('show',head+':'+index));
const paths=new Set(git('ls-tree','-r','--name-only','-z',head).split('\0'));
const jsonCache=new Map();
const readHeadJson=file=>{
  if(!jsonCache.has(file))jsonCache.set(file,paths.has(file)?JSON.parse(git('show',head+':'+file)):null);
  return jsonCache.get(file);
};
const snapshots=[];
for(const until of ['2026-06-30T23:59:59Z','2026-07-31T23:59:59Z','2026-08-31T23:59:59Z','2026-09-30T23:59:59Z']){
  const sha=git('log','-1','--format=%H','--before='+until,head,'--',index).trim();
  if(!sha){snapshots.push({until,status:'no historical index commit'});continue;}
  snapshots.push({until,sha,...historicalLoss(JSON.parse(git('show',sha+':'+index)),now)});
}
const report={schema:5,base,head,scope:'Static place index, canonical and runtime field parity, Git tree existence and historical index snapshots. Differences may be intentional fallback or editorial changes, not proof of missing images or automatic restoration candidates. No HTTP or browser rendering in this report.',...compare(old,now,paths),layers:inspectLayers(now,readHeadJson),snapshots,unlinkedAssetCandidates:inspectUnlinkedAssetCandidates(now,paths,readHeadJson)};
const json=JSON.stringify(report,null,2)+'\n';
const output=opt('--output',null);
if(output)writeFileSync(output,json);
console.log(json);
