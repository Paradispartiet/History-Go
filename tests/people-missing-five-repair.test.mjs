import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { applyCandidates } from '../dist/tools/people-image-pipeline.mjs';

const projectRoot = process.cwd();
const approvalPath = 'data/people/missing_portraits_20270102.json';
const manifest = JSON.parse(fs.readFileSync(approvalPath, 'utf8'));
const canonical = fs.readFileSync('tests/fixtures/people-missing-five-preimage.json');
const candidates = manifest.repairs.map(r => ({
  sourceProvider: 'wikimedia_commons', candidateId: r.candidateId,
  personId: r.personId, personName: r.personName, sourceFile: manifest.sourceFile,
  personIndex: r.personIndex, pointer: '/' + r.personIndex, wikidataId:r.wikidataId,
  commonsFileName:r.commonsFileName, originalImageUrl:r.originalImageUrl, commonsPage:r.commonsPage,
  creator:r.creator, credit:r.credit, license:r.license, licenseUrl:r.licenseUrl,
  width:r.width,height:r.height,approved:false,reason:'exact owner-reviewed missing reference',
  score:r.quality.score,identity:{status:r.identityEvidence.includes('matching')?'strong':'review',source:r.commonsPage,wikidataId:r.wikidataId,evidence:[r.identityEvidence]},
  quality:r.quality,faceDetection:r.faceDetection,rank:1,recommendedForReview:true,bestAvailable:false
}));
const selections = candidates.map(c => ({personId:c.personId,candidateId:c.candidateId,approvalMode:'normal'}));
const payload = s => '--review-payload=' + JSON.stringify({version:2,selections:s});
async function fixture(fn) {
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hg-five-portrait-'));
 try {
  const put=(f,b)=>{const dst=path.join(temp,f);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,b)};
  put(approvalPath,fs.readFileSync(path.join(projectRoot,approvalPath)));
  put(manifest.sourceFile,canonical);
  put('data/people/manifest.json',JSON.stringify({files:[manifest.sourceFile.replace('data/','')]}));
  put('data/people/people_image_candidates.json',JSON.stringify(candidates));
  fs.mkdirSync(path.join(temp,'bilder/kort/people'),{recursive:true});
  execFileSync('git',['init','-q',temp]);execFileSync('git',['-C',temp,'add','.']);execFileSync('git',['-C',temp,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','canonical fixture']);
  process.chdir(temp);
  await fn(temp,put);
 } finally {process.chdir(projectRoot);fs.rmSync(temp,{recursive:true,force:true})}
}
const noFetch = async () => {throw new Error('dry run must not fetch')};
test('only exact owner-approved five broken links can dry-run repair without touching files', async()=>{
 await fixture(async()=>{
  await assert.doesNotReject(()=>applyCandidates(['--repair-missing-five',payload(selections)],noFetch));
  assert.deepEqual(fs.readFileSync(manifest.sourceFile),canonical);
  assert.equal(fs.readdirSync('bilder/kort/people').length,0);
 });
});
test('ordinary nonempty portrait protection remains in force', async()=>{
 await fixture(async()=>await assert.rejects(()=>applyCandidates([payload(selections)],noFetch),/Refusing to overwrite existing image/));
});
test('partial or altered selection cannot use exact five repair', async()=>{
 await fixture(async()=>await assert.rejects(()=>applyCandidates(['--repair-missing-five',payload(selections.slice(0,4))],noFetch),/exact five|selection scope/i));
});
test('case-folded existing old image is not missing',async()=>{
 await fixture(async(_root,put)=>{
   put(manifest.repairs[0].oldImage.toLowerCase(),'already-existing');
   await assert.rejects(()=>applyCandidates(['--repair-missing-five',payload(selections)],noFetch),/casefold|exists|collision/i);
 });
});
test('stale canonical file does not receive any repair',async()=>{
 await fixture(async()=>{const d=JSON.parse(canonical);d[0].name+=' changed';fs.writeFileSync(manifest.sourceFile,JSON.stringify(d));await assert.rejects(()=>applyCandidates(['--repair-missing-five',payload(selections)],noFetch),/stale|canonical.*hash/i)});
});
test('wrong bytes for reviewed original fail before any portrait or canonical mutation',async()=>{
 await fixture(async()=>{
  const bad = async()=>new Response(new Uint8Array([1,2,3,4]),{status:200,headers:{'Content-Type':'image/jpeg'}});
  await assert.rejects(()=>applyCandidates(['--repair-missing-five','--write',payload(selections)],bad),/original.*(?:hash|bytes)/i);
  assert.deepEqual(fs.readFileSync(manifest.sourceFile),canonical);
  assert.equal(fs.readdirSync('bilder/kort/people').length,0);
 });
});
test('a portrait recorded in HEAD cannot be made missing by deleting/index removal',async()=>{
 await fixture(async(temp,put)=>{
  const old=manifest.repairs[0].oldImage;
  put(old,'real prior asset');
  execFileSync('git',['-C',temp,'add',old]);
  execFileSync('git',['-C',temp,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','prior portrait']);
  execFileSync('git',['-C',temp,'rm','-q',old]);
  await assert.rejects(()=>applyCandidates(['--repair-missing-five',payload(selections)],noFetch),/tracked casefold collision/i);
 });
});
