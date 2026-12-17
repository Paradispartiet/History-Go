import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {inspectExtension,blobHash} from '../scripts/inspect-fagverk-knowledge-extension.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const chapter='vitenskap-fra-observasjon-til-etterprovbar-kunnskap',folder='data/fagverk/vitenskap/'+chapter+'/';
const files=['01-grunnlag.json','02-fordypning.json','03-anvendelse.json','04-metoder-maling-modeller.json','05-institusjoner-laboratorier-kunnskapssteder.json','06-samfunn-makt-etikk.json','07-teknologi-data-infrastruktur.json','08-natur-medisin-miljo.json','09-paradigmer-teorier-sannhet.json','claims.json'].map(n=>{const path=folder+n;return {path,blob:blobHash(readFileSync(path))}});
const validators=['scripts/audit-fagverk-vitenskap-unit1.mjs','scripts/audit-fagverk-vitenskap-digital-science-data-infrastructure-coverage.mjs','scripts/build-fagverk-release-manifest.mjs'].map(path=>{const blob=blobHash(readFileSync(path));return {path,blob,observedBlob:blob,unchanged:true}});
const digest='a'.repeat(64),id='synthetic-proposal';
function fixture(){
 const anchor={startLine:2,endLine:2,raw:'A synthetic source line.',anchor:'synthetic source line.'},context={startLine:1,endLine:3,raw:'Before.\nA synthetic source line.\nAfter.'};
 const evidence={premiseId:'synthetic-premise',proposalId:id,itemDigest:digest,text:'Synthetic proposal',relation:'qualifies',limitation:'Synthetic only',sourceId:'rfc99999',sourceSha256:digest,section:'Synthetic',evidence:{...anchor,digest:hash(anchor),context:{...context,digest:hash(context)}},status:'proposed-not-active',modelEligible:false};
 const product={id:'kg-v40:'+digest,kind:'quiz',content:{question:'Synthetic?',options:['One','Two','Three','Four'],answerIndex:0,explanation:'Synthetic explanation.',proposalIds:[id]},provenance:[{proposalId:id,itemDigest:digest,sourceId:evidence.sourceId,sourceSha256:digest,section:evidence.section,anchorDigest:evidence.evidence.digest,contextDigest:evidence.evidence.context.digest,limitation:evidence.limitation}],disposition:'proposed-extension',reason:null,reviewStatus:'awaiting-independent-review',runtimeAllowed:false};
 return {version:44,mode:'isolated-fagverk-extension-review-only',extensionId:'vitenskap-digital-evidence-001',base:{repository:'Paradispartiet/History-Go',chapterId:chapter,sectionId:'vit1-digital-2',commit:'1'.repeat(40),snapshotDigest:digest,files:structuredClone(files),validators:structuredClone(validators)},preflightDigest:digest,importDigest:digest,dossierDigest:digest,packageDigest:digest,products:[product],evidence:[evidence],sources:[{id:evidence.sourceId,sha256:digest,proposalIds:[id]}],summary:{products:1,proposedProducts:1,heldProducts:0,articleSections:0,terms:0,quiz:1,quizOptions:4,claims:1,sources:1,canonicalWrites:0,existingRecordsRemoved:0},independentApprovals:0,runtimeAllowed:false,canonicalImportAllowed:false,publicationAllowed:false,writeEnabled:false,productionEnabled:false};
}
const seal=x=>({...x,extensionDigest:hash(x)});
test('synthetic review extension binds to the actual checked-out ten files and three validators without writes',()=>{
 const x=seal(fixture()),r=inspectExtension(x);
 assert.equal(r.status,'received-for-editorial-review');assert.equal(r.observations.length,13);assert.equal(r.counts.quizOptions,4);assert.equal(r.canonicalWrites,0);assert.equal(r.runtimeAllowed,false);assert.deepEqual(inspectExtension(x),r);
});
test('reject forged digest, invalid provenance, rehashed activation, orphan evidence and unsupported paths',()=>{
 const x=seal(fixture());x.products[0].content.question='Changed';assert.throws(()=>inspectExtension(x),/digest mismatch/);
 const p=fixture();p.products[0].provenance[0].sourceSha256='b'.repeat(64);assert.throws(()=>inspectExtension(seal(p)),/provenance mismatch/);
 const a=fixture();a.runtimeAllowed=true;assert.throws(()=>inspectExtension(seal(a)),/Nonruntime/);
 const o=fixture();o.sources[0].proposalIds.push('unknown');assert.throws(()=>inspectExtension(seal(o)),/Orphan/);
 const f=fixture();f.base.files[0].path='../outside';assert.throws(()=>inspectExtension(seal(f)),/membership mismatch/);
});
test('detect base drift and leave extension out of runtime',()=>{
 const x=fixture();x.base.files[0].blob='f'.repeat(40);const r=inspectExtension(seal(x));
 assert.equal(r.status,'base-drift-reconciliation-required');assert.equal(r.localBaseFilesMatch,false);assert.equal(r.runtimeAllowed,false);
});

import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {registerExtension,inspectRegister} from '../scripts/register-fagverk-knowledge-extension.mjs';
test('append-only review register deduplicates replay, retains distinct revisions and detects tampering',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hg-receipt-'));
 const database=join(dir,'review.sqlite');
 try{
  const x=seal(fixture()),a=registerExtension(x,{database}),b=registerExtension(x,{database});
  assert.equal(a.status,'registered-for-editorial-review');assert.equal(b.status,'already-received');assert.equal(b.head,a.head);assert.equal(b.receiptCount,1);
  const revision=fixture();revision.packageDigest='b'.repeat(64);
  const c=registerExtension(seal(revision),{database});assert.equal(c.sequence,2);assert.notEqual(c.head,a.head);
  const inventory=inspectRegister(database);assert.equal(inventory.receiptCount,2);assert.equal(inventory.entries[0].extensionDigest,x.extensionDigest);assert.equal(inventory.runtimeAllowed,false);
  const drift=fixture();drift.base.files[0].blob='f'.repeat(40);assert.throws(()=>registerExtension(seal(drift),{database}),/Target drift/);
  const db=new DatabaseSync(database);db.exec("UPDATE receipts SET previous='broken' WHERE seq=2");db.close();
  assert.throws(()=>inspectRegister(database),/Broken receipt chain/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

import {reviewWorklist,recordReview} from '../scripts/review-fagverk-knowledge-extension.mjs';
test('editorial worklist records decisions with source evidence, optimistic concurrency and no publication',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hg-editorial-')),database=join(dir,'review.sqlite');
 try{
  const x=seal(fixture());registerExtension(x,{database});
  const w=reviewWorklist(database);assert.equal(w.counts.pending,1);assert.equal(w.counts.publicationReady,0);assert.equal(w.packages[0].products[0].sourceEvidence[0].proposalId,id);
  const d={version:48,extensionDigest:x.extensionDigest,productId:x.products[0].id,expectedPrevious:'0'.repeat(64),reviewerId:'synthetic-reviewer',decision:'needs-revision',checks:{factual:'concern',currency:'not-reviewed',originality:'not-reviewed',pedagogy:'not-reviewed'},reason:'Synthetic example requires correction'};
  const a=recordReview(database,d);assert.equal(a.status,'review-recorded');assert.equal(recordReview(database,d).status,'already-recorded');
  assert.equal(reviewWorklist(database).counts.needsRevision,1);
  assert.throws(()=>recordReview(database,{...d,reason:'Stale'}),/Stale/);
  assert.throws(()=>recordReview(database,{...d,expectedPrevious:a.eventDigest,decision:'recommend-for-further-review'}),/Unresolved checks/);
  const b=recordReview(database,{...d,expectedPrevious:a.eventDigest,decision:'defer',reason:'Deferred synthetic review'});
  const w2=reviewWorklist(database);assert.equal(w2.counts.deferred,1);assert.equal(w2.counts.reviewEvents,2);assert.equal(w2.reviewHead,b.eventDigest);assert.equal(w2.publicationAllowed,false);
  const db=new DatabaseSync(database);db.exec("UPDATE editorial_reviews SET previous='broken' WHERE seq=2");db.close();
  assert.throws(()=>reviewWorklist(database),/Review chain/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

import {startReviewServer} from '../scripts/serve-fagverk-knowledge-review.mjs';
test('local HTTP register enforces session and origin, persists decisions and blocks stale writes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hg-editorial-http-')),database=join(dir,'review.sqlite');
 let server;
 try{
  const x=seal(fixture());registerExtension(x,{database});
  const started=await startReviewServer(database);server=started.server;const origin=started.origin;
  assert.equal((await fetch(origin+'/api/worklist')).status,403);
  const page=await fetch(origin);assert.equal(page.status,200);assert.equal(page.headers.get('cache-control'),'no-store');
  const token=(await page.text()).match(/name="review-session" content="([a-f0-9]{64})"/)?.[1];assert.ok(token);
  const headers={'X-Review-Session':token};
  const w=await (await fetch(origin+'/api/worklist',{headers})).json();assert.equal(w.counts.pending,1);
  const d={version:48,extensionDigest:x.extensionDigest,productId:x.products[0].id,expectedPrevious:'0'.repeat(64),reviewerId:'synthetic-http-review',decision:'defer',checks:{factual:'not-reviewed',currency:'not-reviewed',originality:'not-reviewed',pedagogy:'not-reviewed'},reason:'HTTP integration test'};
  const post=(data,extra={})=>fetch(origin+'/api/reviews',{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json',...extra},body:JSON.stringify(data)});
  assert.equal((await post(d,{Origin:'https://untrusted.invalid'})).status,403);
  assert.equal((await post({...d,reason:'x'.repeat(70000)})).status,413);
  const r=await post(d);assert.equal(r.status,200);const saved=await r.json();assert.equal(saved.receipt.status,'review-recorded');assert.equal(saved.worklist.counts.deferred,1);
  assert.equal((await post({...d,reason:'Concurrent edit'})).status,409);
  assert.equal((await (await post(d)).json()).receipt.status,'already-recorded');
  assert.equal(reviewWorklist(database).counts.reviewEvents,1);
  await new Promise(ok=>server.close(ok));server=null;
  const reopened=await startReviewServer(database);server=reopened.server;
  assert.equal(reviewWorklist(database).counts.deferred,1);
  assert.equal(reviewWorklist(database).publicationAllowed,false);
  assert.equal((await fetch(reopened.origin+'/api/worklist',{headers})).status,403);
 }finally{if(server)await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true})}
});

import {exportRegister,restoreRegister} from '../scripts/portable-fagverk-register.mjs';
test('portable editorial archive preserves both chains and prevents overwrites or tampered restore',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hg-portable-')),database=join(dir,'source.sqlite'),dest=join(dir,'target.sqlite');
 try{
  const x=seal(fixture());registerExtension(x,{database});
  const d={version:48,extensionDigest:x.extensionDigest,productId:x.products[0].id,expectedPrevious:'0'.repeat(64),reviewerId:'synthetic-portable',decision:'defer',checks:{factual:'not-reviewed',currency:'not-reviewed',originality:'not-reviewed',pedagogy:'not-reviewed'},reason:'Portable register test'};
  const a=recordReview(database,d);
  recordReview(database,{...d,expectedPrevious:a.eventDigest,decision:'needs-revision',reason:'Second review'});
  const archive=exportRegister(database);
  assert.equal(archive.receipts.length,1);assert.equal(archive.reviews.length,2);
  const result=restoreRegister(archive,dest);
  assert.equal(result.counts.reviewEvents,2);
  assert.deepEqual(exportRegister(dest),archive);
  assert.deepEqual(reviewWorklist(dest),reviewWorklist(database));
  assert.throws(()=>restoreRegister(archive,dest),/EEXIST/);
  const corrupted=structuredClone(archive);corrupted.reviews[0].decision_json='{}';
  assert.throws(()=>restoreRegister(corrupted,join(dir,'corrupt.sqlite')),/digest/);
  const {archiveDigest,...body}=corrupted;
  assert.notEqual(archiveDigest,hash(body));
  assert.throws(()=>restoreRegister({...body,archiveDigest:hash(body)},join(dir,'corrupt.sqlite')),/Unknown|unknown|Invalid|references/);
  restoreRegister(archive,join(dir,'corrupt.sqlite')); // failed import removed its empty target
  const fresh=join(dir,'fresh.sqlite');registerExtension(x,{database:fresh});
  assert.equal(restoreRegister(exportRegister(fresh),join(dir,'fresh-copy.sqlite')).counts.pending,1);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

import {inspectEditorialCandidate} from '../scripts/inspect-fagverk-editorial-candidate.mjs';
function generalCandidate(){
 const path=folder+'04-metoder-maling-modeller.json';
 return {schema:'hg-fagverk-editorial-candidate-v1',status:'awaiting-independent-review',publicationAllowed:false,runtimeAllowed:false,canonicalWrites:0,base:{commit:'1'.repeat(40),chapter,section:'vit1-metoder-2',path,blob:blobHash(readFileSync(path))},title:'Synthetic general candidate',sources:[{id:'source-1',title:'Synthetic source',url:'https://example.invalid/source',locator:'1',observed:'2026-12-16',observation:'Synthetic observation'}],claims:[{id:'claim-1',text:'Synthetic claim',sourceIds:['source-1']}],article:[{id:'article-1',heading:'Synthetic heading 9fe17',text:'Synthetic text',claimIds:['claim-1']}],terms:[{id:'term-1',term:'Synthetic term 9fe17',definition:'Synthetic definition',claimIds:['claim-1']}],quiz:[{id:'quiz-1',question:'Synthetic question 9fe17?',options:['A','B','C','D'],answerIndex:1,explanation:'Synthetic answer',claimIds:['claim-1']}],scenarios:[{kind:'hypothetical-teaching-scenario',text:'Synthetic exercise',claimIds:['claim-1']}],limitations:['Synthetic only'],summary:{articleSections:1,terms:1,quiz:1,products:3,claims:1,sourcePages:1,quizOptions:4,scenarios:1}};
}
const candidateBytes=x=>Buffer.from(JSON.stringify(x));
test('general candidate preflight supports a different section and non-RFC metadata, deterministic and never import-ready',()=>{
 const x=generalCandidate(),bytes=candidateBytes(x),r=inspectEditorialCandidate(bytes);
 assert.equal(r.status,'structural-preflight-passed');assert.equal(r.counts.products,3);assert.equal(r.sourceBytesReacquired,false);assert.equal(r.registerImportAllowed,false);assert.equal(r.publicationAllowed,false);assert.equal(r.canonicalWrites,0);assert.deepEqual(inspectEditorialCandidate(bytes),r);
 const {receiptSha256,...body}=r;assert.equal(receiptSha256,hash(body));assert.equal(r.candidateSha256,createHash('sha256').update(bytes).digest('hex'));
});
test('general candidate fails closed on unsafe paths, permissions, references, accounting and answer errors',()=>{
 for(const [mutate,pattern] of [
  [x=>{x.runtimeAllowed=true},/Review-only/],
  [x=>{x.registerImportAllowed=true},/envelope/],
  [x=>{x.base.path='../outside.json'},/path/],
  [x=>{x.base.section='absent-section'},/section/],
  [x=>{x.sources[0].url='http://example.invalid'},/source metadata/],
  [x=>{x.sources[0].url='https://user:pw@example.invalid'},/source metadata/],
  [x=>{x.claims[0].sourceIds=['unknown']},/source reference/],
  [x=>{x.article[0].claimIds=['unknown']},/claim reference/],
  [x=>{x.terms[0].id=x.article[0].id},/Duplicate product identity/],
  [x=>{x.quiz[0].options=['A',' a ','C','D']},/quiz options/],
  [x=>{x.quiz[0].answerIndex=4},/quiz options/],
  [x=>{x.summary.products=4},/accounting/],
  [x=>{x.scenarios[0].kind='documented-case'},/scenario/]
 ]){const x=generalCandidate();mutate(x);assert.throws(()=>inspectEditorialCandidate(candidateBytes(x)),pattern);}
});
test('general candidate distinguishes base drift and exact label matches from success',()=>{
 const x=generalCandidate();x.base.blob='f'.repeat(40);assert.equal(inspectEditorialCandidate(candidateBytes(x)).status,'base-drift-reconciliation-required');
 const y=generalCandidate();const module=JSON.parse(readFileSync(y.base.path,'utf8'));y.article[0].heading=module.sections.find(s=>s.id===y.base.section).title;const r=inspectEditorialCandidate(candidateBytes(y));assert.equal(r.status,'label-reconciliation-required');assert.deepEqual(r.exactLabelSubstringMatches,['article-1']);assert.equal(r.registerImportAllowed,false);
});

import {stageEditorialCandidate,inspectCandidateRegister} from '../scripts/register-fagverk-editorial-candidate.mjs';
test('general staging preserves candidate bytes, deduplicates replay, appends revision and detects tampering',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hg-candidate-')),database=join(dir,'candidate.sqlite');
 try{
  const bytes=candidateBytes(generalCandidate()),a=stageEditorialCandidate(bytes,{database}),b=stageEditorialCandidate(bytes,{database});
  assert.equal(a.status,'staged-for-editorial-review');assert.equal(b.status,'already-staged');assert.equal(a.head,b.head);assert.equal(b.receiptCount,1);
  const rev=generalCandidate();rev.article[0].text='Revised synthetic text';const c=stageEditorialCandidate(candidateBytes(rev),{database});
  assert.equal(c.sequence,2);assert.notEqual(c.head,a.head);
  const r=inspectCandidateRegister(database);assert.equal(r.receiptCount,2);assert.equal(r.entries[0].candidateSha256,a.candidateSha256);assert.equal(r.productionRegisterImported,false);
  const db=new DatabaseSync(database);assert.deepEqual(Buffer.from(db.prepare('SELECT candidate_bytes FROM candidate_receipts WHERE seq=1').get().candidate_bytes),bytes);db.exec("UPDATE candidate_receipts SET previous='broken' WHERE seq=2");db.close();
  assert.throws(()=>inspectCandidateRegister(database),/Broken candidate receipt chain/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('general staging refuses legacy register, in-repository destination and drift without writes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hg-candidate-scope-')),legacy=join(dir,'legacy.sqlite'),fresh=join(dir,'fresh.sqlite');
 try{
  registerExtension(seal(fixture()),{database:legacy});const before=inspectRegister(legacy);
  // Existing legacy file may be non-private; force private mode for identity test.
  chmodSync(legacy,0o600);
  assert.throws(()=>stageEditorialCandidate(candidateBytes(generalCandidate()),{database:legacy}),/Not a general candidate register/);
  assert.deepEqual(inspectRegister(legacy),before);
  assert.throws(()=>stageEditorialCandidate(candidateBytes(generalCandidate()),{database:resolve('candidate-forbidden.sqlite')}),/outside repository/);
  const drift=generalCandidate();drift.base.blob='f'.repeat(40);
  assert.throws(()=>stageEditorialCandidate(candidateBytes(drift),{database:fresh}),/requires reconciliation/);
  assert.throws(()=>inspectCandidateRegister(fresh),/ENOENT/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
import {chmodSync} from 'node:fs';
import {resolve} from 'node:path';

import {exportCandidateArchive,restoreCandidateArchive} from '../scripts/register-fagverk-editorial-candidate.mjs';
test('candidate backup preserves two revisions and external digest, forbids overwrite and rejects resealed corruption',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hg-candidate-backup-')),source=join(dir,'source.sqlite'),dest=join(dir,'restore.sqlite'),bad=join(dir,'bad.sqlite');
 try{
  stageEditorialCandidate(candidateBytes(generalCandidate()),{database:source});
  const rev=generalCandidate();rev.article[0].text='Second synthetic revision';
  stageEditorialCandidate(candidateBytes(rev),{database:source});
  const a=exportCandidateArchive(source);
  assert.equal(a.receiptCount,2);
  assert.throws(()=>restoreCandidateArchive(a.bytes,{database:dest,expectedSha256:'f'.repeat(64)}),/SHA-256/);
  const r=restoreCandidateArchive(a.bytes,{database:dest,expectedSha256:a.sha256});
  assert.equal(r.head,a.head);assert.equal(r.publicationAllowed,false);
  assert.deepEqual(exportCandidateArchive(dest),a);assert.deepEqual(inspectCandidateRegister(dest),inspectCandidateRegister(source));
  assert.throws(()=>restoreCandidateArchive(a.bytes,{database:dest,expectedSha256:a.sha256}),/EEXIST/);
  const altered=JSON.parse(a.bytes.toString('utf8'));altered.rows[1].previous='f'.repeat(64);
  const corrupted=Buffer.from(JSON.stringify(altered)+'\n');
  assert.throws(()=>restoreCandidateArchive(corrupted,{database:bad,expectedSha256:createHash('sha256').update(corrupted).digest('hex')}),/Broken candidate receipt chain/);
  restoreCandidateArchive(a.bytes,{database:bad,expectedSha256:a.sha256});
  assert.deepEqual(exportCandidateArchive(bad),a);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
