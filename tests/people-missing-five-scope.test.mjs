import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { verifyPeople, verifyCivication } from '../scripts/people-image-apply-scope.mjs';
const manifest=JSON.parse(fs.readFileSync('data/people/missing_portraits_20270102.json','utf8'));
const repair=new Map(manifest.repairs.map(r=>[r.personId,r]));
const selected=new Map(manifest.repairs.map(r=>[r.personId,{personId:r.personId,candidateId:r.candidateId,commonsPage:r.commonsPage}]));
function beforeRows() {return [...manifest.repairs.map(r=>({id:r.personId,name:r.personName,category:'musikk',desc:'same',image:r.oldImage,cardImage:r.oldCardImage})),{id:'unrelated',name:'Existing',image:'bilder/kort/people/unrelated.jpg'}]}
function repairedRows() {return beforeRows().map(p=>{const r=repair.get(p.id);if(!r)return p;return {...p,image:r.imagePath,cardImage:r.cardImagePath,wikidataId:r.wikidataId,imageMeta:{source:'wikimedia_commons',sourcePage:r.commonsPage,creator:r.creator,credit:r.credit,license:r.license,licenseUrl:r.licenseUrl,originalImageUrl:r.originalImageUrl,originalSha256:r.originalSha256,reviewStatus:'manually_approved',candidateId:r.candidateId,approvalMode:'normal',retrievedAt:'2027-01-02',...(r.adjacentCredit?{adjacentCredit:true}:{}),...(r.preserveFullImage?{preserveFullImage:true}:{}),...(r.paddedCard?{modification:'Separate lossless transparent padding for circular card; original and watermark preserved',cardSha256:r.paddedCard.generatedCardSha256}:{})}}})}
function civicationBefore() {return {categories:{musikk:beforeRows().map(({id,name,image,cardImage})=>({id,name,image,...(cardImage?{cardImage}:{})}))}}}
function civicationAfter() {let a=civicationBefore();for(const row of a.categories.musikk){const r=repair.get(row.id);if(!r)continue;if(r.adjacentCredit||r.preserveFullImage){delete row.image;delete row.cardImage;}else{row.image=r.imagePath;row.cardImage=r.cardImagePath;}}return a;}
test('exact approved repair can replace only the five broken preimages in global and linked runtime',()=>{
 const b=beforeRows(),a=repairedRows();
 assert.doesNotThrow(()=>verifyPeople(b,a,selected,'global',repair));
 assert.doesNotThrow(()=>verifyPeople([b[0]],[a[0]],selected,'blaa',repair));
 assert.throws(()=>verifyPeople(b,a,selected,'ordinary'),/Existing portrait/);
});
test('exact scope rejects stale preimage and wrong new portrait, credit, flags or unrelated change',()=>{
 let b=beforeRows(),a=repairedRows();b[0].image='other.PNG';assert.throws(()=>verifyPeople(b,a,selected,'global',repair),/preimage/i);
 for(const mutate of [
  x=>{x[0].image='bilder/kort/people/other.jpg'},
  x=>{x[0].imageMeta.credit='not reviewed'},
  x=>{delete x[0].imageMeta.adjacentCredit},
  x=>{x.find(p=>p.id==='joachim_nielsen').cardImage=x.find(p=>p.id==='joachim_nielsen').image},
  x=>{x.find(p=>p.id==='joachim_nielsen').imageMeta.cardSha256='wrong'},
  x=>{x.at(-1).image='other'},
  x=>{x[0].desc='changed'}
 ]){a=repairedRows();mutate(a);assert.throws(()=>verifyPeople(beforeRows(),a,selected,'global',repair))}
});
test('Civication preserves full compact index except exact three repaired links and two protected neutral fallbacks',()=>{
 const g=new Map(repairedRows().map(p=>[p.id,p]));
 assert.equal(verifyCivication(civicationBefore(),civicationAfter(),selected,g,repair),3);
 let a=civicationAfter();a.categories.musikk[0].image=manifest.repairs[0].imagePath;
 assert.throws(()=>verifyCivication(civicationBefore(),a,selected,g,repair),/Civication index/);
 a=civicationAfter();a.categories.musikk.at(-1).name='changed';
 assert.throws(()=>verifyCivication(civicationBefore(),a,selected,g,repair),/Civication index/);
});

import path from 'node:path';
import os from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';
const sourceRoot=process.cwd(), scopeScript=path.join(sourceRoot,'scripts/people-image-apply-scope.mjs');
const candidateRows=manifest.repairs.map(r=>({
  sourceProvider:'wikimedia_commons',candidateId:r.candidateId,personId:r.personId,personName:r.personName,sourceFile:manifest.sourceFile,personIndex:r.personIndex,pointer:'/'+r.personIndex,wikidataId:r.wikidataId,commonsFileName:r.commonsFileName,originalImageUrl:r.originalImageUrl,commonsPage:r.commonsPage,creator:r.creator,credit:r.credit,license:r.license,licenseUrl:r.licenseUrl,width:r.width,height:r.height,approved:false,reason:'exact owner-reviewed missing reference',score:r.quality.score,identity:{status:r.identityEvidence.includes('matching')?'strong':'review',source:r.commonsPage,wikidataId:r.wikidataId,evidence:[r.identityEvidence]},quality:r.quality,faceDetection:r.faceDetection,rank:1,recommendedForReview:true,bestAvailable:false
}));
function prepareFixture(fn){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hg-five-scope-'));
 const put=(f,v)=>{const p=path.join(temp,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,Buffer.isBuffer(v)?v:JSON.stringify(v));};
 try{
  put('data/people/missing_portraits_20270102.json',fs.readFileSync(path.join(sourceRoot,'data/people/missing_portraits_20270102.json')));
  put(manifest.sourceFile,fs.readFileSync(path.join(sourceRoot,'tests/fixtures/people-missing-five-preimage.json')));
  put('data/people/people_image_candidates.json',candidateRows);
  put('data/people/people_image_attributions.json',[]);
  put('data/runtime/people-all.json',{files:['data/runtime/people-all/part-test.json']});
  put('data/runtime/people-all/part-test.json',beforeRows());
  put('data/runtime/place-open/blaa.json',{people:[beforeRows()[0]]});
  put('data/runtime/place-open/rockefeller.json',{people:beforeRows().slice(1,5)});
  put('data/Civication/historyPeople_index.json',civicationBefore());
  execFileSync('git',['init','-q',temp]);execFileSync('git',['-C',temp,'add','.']);execFileSync('git',['-C',temp,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture']);
  const cmd=(args,extra={})=>spawnSync(process.execPath,[scopeScript,...args],{cwd:temp,encoding:'utf8',env:{...process.env,REVIEW_PAYLOAD:'',APPROVED_IDS:'',GITHUB_ENV:path.join(temp,'env'),PEOPLE_APPLY_PLAN:path.join(temp,'plan.json'),...extra}});
  fn(temp,put,cmd);
 } finally {fs.rmSync(temp,{recursive:true,force:true})}
}
test('dedicated prepare-exact-five derives exactly pinned selections, snapshots canonical and projected preimages, never generic inputs',()=>{
 prepareFixture((temp,put,cmd)=>{
  const r=cmd(['prepare-exact-five']);assert.equal(r.status,0,r.stderr+ r.stdout);
  const plan=JSON.parse(fs.readFileSync(path.join(temp,'plan.json')));
  assert.equal(plan.mode,'exact-missing-five');assert.deepEqual(plan.selections.map(s=>s.personId).sort(),[...repair.keys()].sort());
  assert.equal(plan.before.canonical.length,25);
  assert.equal(plan.before.people.length,6);
  assert.ok(fs.readFileSync(path.join(temp,'env'),'utf8').includes('REVIEW_PAYLOAD='));
 });
});
test('dedicated prepare refuses alternate selections, changed candidate metadata and stale runtime preimages',()=>{
 prepareFixture((temp,put,cmd)=>{
   assert.notEqual(cmd(['prepare-exact-five'],{APPROVED_IDS:'sigrid'}).status,0);
   const wrong=structuredClone(candidateRows);wrong[0].credit='wrong';put('data/people/people_image_candidates.json',wrong);
   assert.notEqual(cmd(['prepare-exact-five']).status,0);
   put('data/people/people_image_candidates.json',candidateRows);
  put('data/people/people_image_attributions.json',[]);
   const stale=beforeRows();stale[0].image='not-approved.PNG';put('data/runtime/people-all/part-test.json',stale);
   assert.notEqual(cmd(['prepare-exact-five']).status,0);
 });
});
import { snapshotExactPlaceNonPeople, exactRepairChangedPaths } from '../scripts/people-image-apply-scope.mjs';
test('place-open snapshot pins every non-People field and exact output allowlist rejects other files',()=>{
  prepareFixture((temp,put,cmd)=>{
    const b={people:[beforeRows()[0]],place:{name:'Blå',lat:59.92},quiz:{id:'keep'}};
    put('data/runtime/place-open/blaa.json',b);
    const h=snapshotExactPlaceNonPeople(temp);
    put('data/runtime/place-open/blaa.json',{...b,people:[repairedRows()[0]]});assert.deepEqual(snapshotExactPlaceNonPeople(temp),h);
    put('data/runtime/place-open/blaa.json',{...b,place:{name:'Changed',lat:59.92}});assert.notDeepEqual(snapshotExactPlaceNonPeople(temp),h);
    const plan={before:{places:{'blaa.json':[beforeRows()[0]],'rockefeller.json':beforeRows().slice(1,5),'unrelated.json':[]}}};
    const required=[manifest.sourceFile,'data/people/people_image_attributions.json','data/Civication/historyPeople_index.json',...new Set(manifest.repairs.flatMap(r=>[r.imagePath,r.cardImagePath]))];
    const paths=[...required,'data/runtime/people-all/part-002.json','data/runtime/place-open/blaa.json','data/runtime/place-open/rockefeller.json'];
    assert.deepEqual(exactRepairChangedPaths(paths,plan,repair),[...paths].sort());
    assert.throws(()=>exactRepairChangedPaths([...paths,'data/runtime/place-open/unrelated.json'],plan,repair),/Unexpected/);
    assert.throws(()=>exactRepairChangedPaths(paths.filter(x=>x!==required[0]),plan,repair),/Missing/);
  });
});
