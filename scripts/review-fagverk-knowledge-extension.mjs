#!/usr/bin/env node
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import {resolve,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyRows} from './register-fagverk-knowledge-extension.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ZERO='0'.repeat(64),sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const valid=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const states=['needs-revision','defer','recommend-for-further-review','reject'];
const categories=['factual','currency','originality','pedagogy'];
const reviewFields=['version','extensionDigest','productId','expectedPrevious','reviewerId','decision','checks','reason'];
function validateDecision(x,extension){
 assert(x&&Object.keys(x).length===reviewFields.length&&reviewFields.every(k=>Object.hasOwn(x,k))&&x.version===48&&x.extensionDigest===extension.extensionDigest&&sha(x.expectedPrevious)&&valid(x.reviewerId,120)&&states.includes(x.decision)&&valid(x.reason,2000),'Invalid editorial decision');
 assert(extension.products.some(p=>p.id===x.productId),'Unknown product');
 assert(x.checks&&Object.keys(x.checks).length===categories.length&&categories.every(k=>['not-reviewed','concern','reviewer-reports-checked'].includes(x.checks[k])),'Invalid review checks');
 if(x.decision==='recommend-for-further-review')assert(categories.every(k=>x.checks[k]==='reviewer-reports-checked')&&extension.products.find(p=>p.id===x.productId).disposition==='proposed-extension','Unresolved checks or held product');
 return x;
}
export function loadReviewRegister(db){
 const {rows,head}=verifyRows(db);
 const packages=rows.map(r=>({sequence:r.seq,extension:JSON.parse(r.extension_json),receipt:JSON.parse(r.receipt_json)}));
 const map=new Map(packages.map(p=>[p.extension.extensionDigest,p]));
 const exists=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='editorial_reviews'").get();
 const events=exists?db.prepare('SELECT * FROM editorial_reviews ORDER BY seq').all():[],latest=new Map();
 let previous=ZERO;
 for(const [i,r] of events.entries()){
  const d=JSON.parse(r.decision_json),p=map.get(d.extensionDigest);
  assert(p,'Review references unknown receipt');
  validateDecision(d,p.extension);
  const key=d.extensionDigest+':'+d.productId;
  assert(r.seq===i+1&&r.previous===previous&&d.expectedPrevious===(latest.get(key)?.eventDigest||ZERO),'Review chain or stale decision');
  const eventDigest=hash({seq:r.seq,previous,decision:d});
  assert(eventDigest===r.event_digest&&hash(d)===r.decision_digest,'Review digest mismatch');
  latest.set(key,{...d,eventDigest,sequence:r.seq});
  previous=eventDigest;
 }
 return {packages,map,latest,events,receiptHead:head,reviewHead:previous};
}
export function reviewWorklist(database){
 assert(isAbsolute(database),'Absolute database path required');
 const db=new DatabaseSync(database,{readOnly:true});
 try{
  db.exec('BEGIN');
  const s=loadReviewRegister(db),packages=s.packages.map(({sequence,extension:e})=>({sequence,extensionId:e.extensionId,extensionDigest:e.extensionDigest,title:e.title||e.extensionId,target:e.base,products:e.products.map(p=>({id:p.id,kind:p.kind,content:p.content,disposition:p.disposition,reason:p.reason,sourceEvidence:p.content.proposalIds.map(id=>e.evidence.find(x=>x.proposalId===id)),latestReview:s.latest.get(e.extensionDigest+':'+p.id)||null,expectedPrevious:s.latest.get(e.extensionDigest+':'+p.id)?.eventDigest||ZERO,reviewStatus:s.latest.get(e.extensionDigest+':'+p.id)?.decision||'pending'}))}));
  const items=packages.flatMap(p=>p.products),counts={packages:packages.length,products:items.length,pending:items.filter(p=>p.reviewStatus==='pending').length,needsRevision:items.filter(p=>p.reviewStatus==='needs-revision').length,deferred:items.filter(p=>p.reviewStatus==='defer').length,recommendedForFurtherReview:items.filter(p=>p.reviewStatus==='recommend-for-further-review').length,rejected:items.filter(p=>p.reviewStatus==='reject').length,reviewEvents:s.events.length,publicationReady:0};
  db.exec('COMMIT');
  return {version:48,mode:'editorial-worklist-not-publication-approval',receiptHead:s.receiptHead,reviewHead:s.reviewHead,counts,packages,reviewerIdentityVerified:false,independentApprovals:0,publicationAllowed:false,runtimeAllowed:false};
 }finally{db.close()}
}
export function recordReview(database,decision){
 assert(isAbsolute(database),'Absolute database path required');
 // Existing receiver register required; never create an empty replacement database.
 assert(statSync(database).isFile(),'Existing receipt database required');
 const db=new DatabaseSync(database);
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; BEGIN IMMEDIATE');
  try{
   db.exec('CREATE TABLE IF NOT EXISTS editorial_reviews(seq INTEGER PRIMARY KEY,previous TEXT NOT NULL,event_digest TEXT NOT NULL UNIQUE,decision_digest TEXT NOT NULL UNIQUE,decision_json TEXT NOT NULL)');
   const s=loadReviewRegister(db),p=s.map.get(decision?.extensionDigest);
   assert(p,'Unknown received extension');
   validateDecision(decision,p.extension);
   const digest=hash(decision),existing=s.events.find(e=>e.decision_digest===digest);
   if(existing){db.exec('COMMIT');return {status:'already-recorded',eventDigest:existing.event_digest,publicationAllowed:false}}
   const key=decision.extensionDigest+':'+decision.productId;
   assert(decision.expectedPrevious===(s.latest.get(key)?.eventDigest||ZERO),'Stale editorial decision');
   const seq=s.events.length+1,eventDigest=hash({seq,previous:s.reviewHead,decision});
   db.prepare('INSERT INTO editorial_reviews VALUES(?,?,?,?,?)').run(seq,s.reviewHead,eventDigest,digest,JSON.stringify(decision));
   db.exec('COMMIT');
   return {version:48,status:'review-recorded',sequence:seq,eventDigest,reviewerIdentityVerified:false,independentApprovals:0,publicationAllowed:false,runtimeAllowed:false};
  }catch(e){db.exec('ROLLBACK');throw e}
 }finally{db.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert([3,4].includes(process.argv.length),'Usage: node scripts/review-fagverk-knowledge-extension.mjs ABSOLUTE_DATABASE [DECISION.json]');
  let result;
  if(process.argv.length===3)result=reviewWorklist(process.argv[2]);
  else{const st=statSync(process.argv[3]);assert(st.isFile()&&st.size<=65536,'Invalid decision file');result=recordReview(process.argv[2],JSON.parse(readFileSync(process.argv[3],'utf8')))}
  console.log(JSON.stringify(result,null,2));
 }catch(e){console.error('Editorial review stopped: '+e.message);process.exitCode=1}
}
