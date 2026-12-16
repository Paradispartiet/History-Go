#!/usr/bin/env node
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {closeSync,openSync,lstatSync,realpathSync,readFileSync,statSync,rmSync} from 'node:fs';
import {dirname,resolve,relative,isAbsolute,basename,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectEditorialCandidate} from './inspect-fagverk-editorial-candidate.mjs';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const APP_ID=0x48474331;
const ZERO='0'.repeat(64);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const digest=b=>createHash('sha256').update(b).digest('hex');
const hash=x=>digest(JSON.stringify(x));
const maxBytes=2*1024*1024;
function externalPath(database,root){
 assert(typeof database==='string'&&isAbsolute(database),'Absolute external candidate register required');
 const parent=realpathSync(dirname(database)),target=join(parent,basename(database)),repo=realpathSync(root);
 const rel=relative(repo,target);
 assert(rel==='..'||rel.startsWith('../')||isAbsolute(rel),'Candidate register must be outside repository');
 assert((statSync(parent).mode&0o077)===0,'Private candidate register directory required (0700)');
 return target;
}
function privateFile(path){
 const st=lstatSync(path);
 assert(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&(st.mode&0o077)===0,'Private regular candidate database required');
}
function verifyIdentity(db){
 assert(db.prepare('PRAGMA application_id').get().application_id===APP_ID&&db.prepare('PRAGMA user_version').get().user_version===1,'Not a general candidate register');
 const names=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(x=>x.name);
 assert(names.length===1&&names[0]==='candidate_receipts','Unexpected register tables');
}
function verifyRows(db){
 verifyIdentity(db);
 let previous=ZERO,sequence=0;
 const entries=[];
 for(const row of db.prepare('SELECT * FROM candidate_receipts ORDER BY seq').iterate()){
  const bytes=Buffer.from(row.candidate_bytes),r=JSON.parse(row.receipt_json),x=JSON.parse(bytes.toString('utf8'));
  const {receiptSha256,...body}=r;
  assert(row.seq===++sequence&&row.previous===previous,'Broken candidate receipt chain');
  assert(bytes.length>0&&bytes.length<=maxBytes&&digest(bytes)===row.candidate_sha256,'Candidate bytes integrity mismatch');
  assert(hash(body)===receiptSha256&&receiptSha256===row.receipt_sha256&&r.candidateSha256===row.candidate_sha256,'Candidate receipt integrity mismatch');
  assert(r.schema==='hg-fagverk-candidate-preflight-v1'&&r.status==='structural-preflight-passed'&&r.target.expectedBlob===r.target.actualBlob&&r.exactLabelSubstringMatches.length===0,'Invalid stored preflight');
  assert(r.registerImportAllowed===false&&r.publicationAllowed===false&&r.runtimeAllowed===false&&r.independentApproval===false&&r.sourceBytesReacquired===false&&r.semanticDuplicateCheck===false&&r.commitAncestryVerified===false&&r.canonicalWrites===0,'Invalid stored receipt scope');
  assert(x.schema==='hg-fagverk-editorial-candidate-v1'&&x.status==='awaiting-independent-review'&&x.runtimeAllowed===false&&x.publicationAllowed===false&&x.canonicalWrites===0,'Invalid stored candidate scope');
  assert(r.target.path===x.base.path&&r.target.chapter===x.base.chapter&&r.target.section===x.base.section&&r.target.expectedBlob===x.base.blob&&r.target.declaredCommit===x.base.commit&&Object.keys(r.counts).every(k=>r.counts[k]===x.summary[k]),'Stored receipt/candidate binding mismatch');
  const chain=hash({sequence,previous,candidateSha256:row.candidate_sha256,receiptSha256});
  assert(chain===row.chain_digest,'Broken candidate chain digest');
  previous=chain;
  entries.push({sequence,candidateSha256:row.candidate_sha256,receiptSha256,chainDigest:chain,counts:r.counts,target:r.target});
 }
 return {entries,head:previous};
}
function openRegister(database,root,create,exclusive=false){
 const path=externalPath(database,root);
 let created=false,db;
 if(create){
  try{closeSync(openSync(path,'wx',0o600));created=true;}
  catch(e){if(e.code!=='EEXIST'||exclusive)throw e;}
 }
 try{
  privateFile(path);
  db=new DatabaseSync(path,{readOnly:!create});
  if(created){
   db.exec('PRAGMA synchronous=FULL; BEGIN IMMEDIATE; PRAGMA application_id='+APP_ID+'; PRAGMA user_version=1; CREATE TABLE candidate_receipts(seq INTEGER PRIMARY KEY,candidate_sha256 TEXT NOT NULL UNIQUE,receipt_sha256 TEXT NOT NULL,previous TEXT NOT NULL,chain_digest TEXT NOT NULL UNIQUE,candidate_bytes BLOB NOT NULL,receipt_json TEXT NOT NULL); COMMIT;');
  }
  verifyIdentity(db);
  if(create)db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL');
  return db;
 }catch(e){if(db)db.close();if(created)rmSync(path,{force:true});throw e;}
}
export function stageEditorialCandidate(bytes,{database,root=ROOT}={}){
 const receipt=inspectEditorialCandidate(bytes,{root});
 assert(receipt.status==='structural-preflight-passed','Candidate requires reconciliation: not staged');
 const db=openRegister(database,root,true);
 try{
  db.exec('BEGIN IMMEDIATE');
  try{
   const {entries,head}=verifyRows(db),candidateSha256=receipt.candidateSha256,receiptSha256=receipt.receiptSha256;
   const prior=entries.find(e=>e.candidateSha256===candidateSha256);
   if(prior)assert(prior.receiptSha256===receiptSha256,'Existing preflight receipt differs');
   const sequence=prior?prior.sequence:entries.length+1;
   const chainDigest=prior?prior.chainDigest:hash({sequence,previous:head,candidateSha256,receiptSha256});
   if(!prior)db.prepare('INSERT INTO candidate_receipts VALUES(?,?,?,?,?,?,?)').run(sequence,candidateSha256,receiptSha256,head,chainDigest,bytes,JSON.stringify(receipt));
   db.exec('COMMIT');
   return {schema:'hg-fagverk-candidate-staging-v1',status:prior?'already-staged':'staged-for-editorial-review',sequence,receiptCount:entries.length+(prior?0:1),head:prior?head:chainDigest,candidateSha256,receiptSha256,counts:receipt.counts,productionRegisterImported:false,publicationAllowed:false,runtimeAllowed:false,canonicalWrites:0};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }finally{db.close();}
}
export function inspectCandidateRegister(database,{root=ROOT}={}){
 const db=openRegister(database,root,false);
 try{
  db.exec('BEGIN');
  const {entries,head}=verifyRows(db);
  db.exec('COMMIT');
  return {schema:'hg-fagverk-candidate-staging-v1',receiptCount:entries.length,head,entries,productionRegisterImported:false,publicationAllowed:false,runtimeAllowed:false,canonicalWrites:0};
 }finally{db.close();}
}

const archiveLimit=64*1024*1024;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const rowKeys=['seq','candidate_sha256','receipt_sha256','previous','chain_digest','candidate_base64','receipt_json'];
function archiveRows(db){
 const {entries,head}=verifyRows(db),rows=[];
 let total=0;
 for(const row of db.prepare('SELECT * FROM candidate_receipts ORDER BY seq').iterate()){
  const candidate_base64=Buffer.from(row.candidate_bytes).toString('base64');
  total+=candidate_base64.length+Buffer.byteLength(row.receipt_json)+1024;
  assert(total<=archiveLimit,'Candidate archive too large');
  rows.push({seq:row.seq,candidate_sha256:row.candidate_sha256,receipt_sha256:row.receipt_sha256,previous:row.previous,chain_digest:row.chain_digest,candidate_base64,receipt_json:row.receipt_json});
 }
 return {schema:'hg-fagverk-candidate-archive-v1',head,receiptCount:entries.length,rows,productionRegisterImported:false,publicationAllowed:false,runtimeAllowed:false,canonicalWrites:0};
}
export function exportCandidateArchive(database,{root=ROOT}={}){
 const db=openRegister(database,root,false);
 try{
  db.exec('BEGIN');
  const archive=archiveRows(db),bytes=Buffer.from(JSON.stringify(archive)+'\n');
  assert(bytes.length<=archiveLimit,'Candidate archive too large');
  db.exec('COMMIT');
  return {bytes,sha256:digest(bytes),head:archive.head,receiptCount:archive.receiptCount};
 }finally{db.close();}
}
export function restoreCandidateArchive(bytes,{database,expectedSha256,root=ROOT}={}){
 assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=archiveLimit&&hex(expectedSha256)&&digest(bytes)===expectedSha256,'Archive SHA-256 mismatch or invalid bounds');
 const archive=JSON.parse(bytes.toString('utf8'));
 assert(archive&&Object.keys(archive).length===8&&archive.schema==='hg-fagverk-candidate-archive-v1'&&hex(archive.head)&&Number.isSafeInteger(archive.receiptCount)&&archive.receiptCount>=0&&Array.isArray(archive.rows)&&archive.receiptCount===archive.rows.length&&archive.productionRegisterImported===false&&archive.publicationAllowed===false&&archive.runtimeAllowed===false&&archive.canonicalWrites===0,'Invalid candidate archive scope');
 const path=externalPath(database,root);
 const db=openRegister(path,root,true,true);
 let ok=false;
 try{
  db.exec('BEGIN IMMEDIATE');
  const insert=db.prepare('INSERT INTO candidate_receipts VALUES(?,?,?,?,?,?,?)');
  for(const [i,row] of archive.rows.entries()){
   assert(row&&Object.keys(row).length===rowKeys.length&&rowKeys.every(k=>Object.hasOwn(row,k))&&row.seq===i+1&&[row.candidate_sha256,row.receipt_sha256,row.previous,row.chain_digest].every(hex)&&typeof row.candidate_base64==='string'&&typeof row.receipt_json==='string','Invalid archive row');
   const candidate=Buffer.from(row.candidate_base64,'base64');
   assert(candidate.length>0&&candidate.length<=maxBytes&&candidate.toString('base64')===row.candidate_base64,'Invalid candidate encoding');
   insert.run(row.seq,row.candidate_sha256,row.receipt_sha256,row.previous,row.chain_digest,candidate,row.receipt_json);
  }
  const restored=archiveRows(db);
  assert(restored.head===archive.head&&restored.receiptCount===archive.receiptCount&&digest(Buffer.from(JSON.stringify(restored)+'\n'))===expectedSha256,'Restored archive differs');
  db.exec('COMMIT');ok=true;
  return {sha256:expectedSha256,head:restored.head,receiptCount:restored.receiptCount,productionRegisterImported:false,publicationAllowed:false,runtimeAllowed:false,canonicalWrites:0};
 }finally{db.close();if(!ok)rmSync(path,{force:true});}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [action,input,database]=process.argv.slice(2);
  if(action==='stage'&&process.argv.length===5){const st=statSync(input);assert(st.isFile()&&st.size<=maxBytes,'Invalid candidate input');console.log(JSON.stringify(stageEditorialCandidate(readFileSync(input),{database}),null,2));}
  else if(action==='inspect'&&process.argv.length===4)console.log(JSON.stringify(inspectCandidateRegister(input),null,2));
  else throw Error('Usage: node scripts/register-fagverk-editorial-candidate.mjs stage CANDIDATE.json ABSOLUTE_PRIVATE_DB | inspect ABSOLUTE_PRIVATE_DB');
 }catch(e){console.error('Candidate staging stopped: '+e.message);process.exitCode=1;}
}
