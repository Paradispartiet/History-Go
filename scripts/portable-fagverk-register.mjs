#!/usr/bin/env node
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {openSync,closeSync,readFileSync,writeFileSync,rmSync,statSync} from 'node:fs';
import {isAbsolute,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyRows} from './register-fagverk-knowledge-extension.mjs';
import {loadReviewRegister,reviewWorklist} from './review-fagverk-knowledge-extension.mjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const limit=64*1024*1024;
const receiptFields=['seq','extension_id','extension_digest','receipt_digest','previous','chain_digest','extension_json','receipt_json'];
const reviewFields=['seq','previous','event_digest','decision_digest','decision_json'];
function checkRows(rows,fields){
 assert(Array.isArray(rows),'Invalid row list');
 for(const row of rows){
  assert(row&&Object.keys(row).length===fields.length&&fields.every(k=>Object.hasOwn(row,k)),'Invalid row shape');
  assert(Number.isSafeInteger(row.seq)&&row.seq>0&&fields.slice(1).every(k=>typeof row[k]==='string'),'Invalid row types');
 }
}
export function exportRegister(database){
 assert(isAbsolute(database),'Absolute database path required');
 const db=new DatabaseSync(database,{readOnly:true});
 try{
  db.exec('BEGIN');
  const receipt=verifyRows(db),review=loadReviewRegister(db);
  const body={version:52,mode:'portable-editorial-register-not-publication',receiptHead:receipt.head,reviewHead:review.reviewHead,receipts:receipt.rows,reviews:review.events,publicationAllowed:false,runtimeAllowed:false};
  db.exec('COMMIT');
  return {...body,archiveDigest:hash(body)};
 }finally{db.close()}
}
export function restoreRegister(archive,database){
 assert(isAbsolute(database),'Absolute destination required');
 assert(archive&&Object.keys(archive).length===9,'Invalid archive');
 const {archiveDigest,...body}=archive;
 assert(body.version===52&&body.mode==='portable-editorial-register-not-publication'&&body.publicationAllowed===false&&body.runtimeAllowed===false&&hash(body)===archiveDigest,'Archive digest or scope mismatch');
 checkRows(body.receipts,receiptFields);checkRows(body.reviews,reviewFields);
 // Exclusive creation: never overwrite an active register.
 closeSync(openSync(database,'wx',0o600));
 let db;
 try{
  db=new DatabaseSync(database);
  db.exec('PRAGMA synchronous=FULL; BEGIN IMMEDIATE; CREATE TABLE receipts(seq INTEGER PRIMARY KEY,extension_id TEXT NOT NULL,extension_digest TEXT NOT NULL UNIQUE,receipt_digest TEXT NOT NULL,previous TEXT NOT NULL,chain_digest TEXT NOT NULL UNIQUE,extension_json TEXT NOT NULL,receipt_json TEXT NOT NULL); CREATE TABLE editorial_reviews(seq INTEGER PRIMARY KEY,previous TEXT NOT NULL,event_digest TEXT NOT NULL UNIQUE,decision_digest TEXT NOT NULL UNIQUE,decision_json TEXT NOT NULL)');
  const receipt=db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?)'),review=db.prepare('INSERT INTO editorial_reviews VALUES(?,?,?,?,?)');
  for(const row of body.receipts)receipt.run(...receiptFields.map(k=>row[k]));
  for(const row of body.reviews)review.run(...reviewFields.map(k=>row[k]));
  const state=loadReviewRegister(db);
  assert(state.receiptHead===body.receiptHead&&state.reviewHead===body.reviewHead,'Archive chain head mismatch');
  db.exec('COMMIT');db.close();db=null;
  const result=exportRegister(database);
  assert(result.archiveDigest===archiveDigest,'Restored archive differs');
  return {archiveDigest,receiptHead:state.receiptHead,reviewHead:state.reviewHead,counts:reviewWorklist(database).counts,publicationAllowed:false,runtimeAllowed:false};
 }catch(e){if(db)db.close();rmSync(database,{force:true});throw e}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [action,source,target]=process.argv.slice(2);
  assert(process.argv.length===5&&isAbsolute(source)&&isAbsolute(target),'Usage: node scripts/portable-fagverk-register.mjs export|restore ABSOLUTE_SOURCE ABSOLUTE_TARGET');
  if(action==='export'){
   const value=exportRegister(source),bytes=JSON.stringify(value);
   assert(Buffer.byteLength(bytes)<=limit,'Archive too large');
   writeFileSync(target,bytes,{flag:'wx',mode:0o600});
   console.log(JSON.stringify({archiveDigest:value.archiveDigest,receipts:value.receipts.length,reviews:value.reviews.length}));
  }else if(action==='restore'){
   assert(statSync(source).isFile()&&statSync(source).size<=limit,'Invalid archive file');
   console.log(JSON.stringify(restoreRegister(JSON.parse(readFileSync(source,'utf8')),target)));
  }else throw Error('Unknown action');
 }catch(e){console.error('Portable register stopped: '+e.message);process.exitCode=1}
}
