#!/usr/bin/env node
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import {isAbsolute,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectExtension} from './inspect-fagverk-knowledge-extension.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ZERO='0'.repeat(64);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
export function verifyRows(db){
 const rows=db.prepare('SELECT * FROM receipts ORDER BY seq').all();
 let previous=ZERO;
 for(const [i,row] of rows.entries()){
  const extension=JSON.parse(row.extension_json),receipt=JSON.parse(row.receipt_json);
  const {extensionDigest,...body}=extension,{receiptDigest,...receiptBody}=receipt;
  assert(row.seq===i+1&&row.previous===previous,'Broken receipt chain');
  assert(hash(body)===extensionDigest&&extensionDigest===row.extension_digest,'Stored extension integrity mismatch');
  assert(hash(receiptBody)===receiptDigest&&receiptDigest===row.receipt_digest&&receipt.extensionDigest===extensionDigest,'Stored receipt integrity mismatch');
  assert(receipt.status==='received-for-editorial-review'&&receipt.localBaseFilesMatch===true&&receipt.runtimeAllowed===false&&receipt.publicationAllowed===false&&receipt.canonicalWrites===0,'Invalid stored receipt status');
  assert(row.extension_id===extension.extensionId&&row.chain_digest===hash({seq:row.seq,previous,extensionDigest,receiptDigest}),'Broken chain digest');
  previous=row.chain_digest;
 }
 return {rows,head:previous};
}
export function registerExtension(extension,{database,root}={}){
 assert(typeof database==='string'&&isAbsolute(database),'Absolute external review database required');
 const receipt=inspectExtension(extension,root?{root}:{});
 assert(receipt.status==='received-for-editorial-review'&&receipt.localBaseFilesMatch===true,'Target drift: receipt not registered');
 const db=new DatabaseSync(database);
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS receipts(seq INTEGER PRIMARY KEY, extension_id TEXT NOT NULL, extension_digest TEXT NOT NULL UNIQUE, receipt_digest TEXT NOT NULL, previous TEXT NOT NULL, chain_digest TEXT NOT NULL UNIQUE, extension_json TEXT NOT NULL, receipt_json TEXT NOT NULL)');
  db.exec('BEGIN IMMEDIATE');
  try{
   const {rows,head}=verifyRows(db);
   const prior=rows.find(r=>r.extension_digest===extension.extensionDigest);
   if(prior){
    assert(prior.receipt_digest===receipt.receiptDigest,'Existing receipt differs');
    db.exec('COMMIT');
    return {version:47,status:'already-received',sequence:prior.seq,receiptCount:rows.length,head,extensionDigest:extension.extensionDigest,receiptDigest:receipt.receiptDigest,canonicalWrites:0,publicationAllowed:false,runtimeAllowed:false};
   }
   const seq=rows.length+1,extensionDigest=extension.extensionDigest,receiptDigest=receipt.receiptDigest;
   const chainDigest=hash({seq,previous:head,extensionDigest,receiptDigest});
   db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?)').run(seq,extension.extensionId,extensionDigest,receiptDigest,head,chainDigest,JSON.stringify(extension),JSON.stringify(receipt));
   db.exec('COMMIT');
   return {version:47,status:'registered-for-editorial-review',sequence:seq,receiptCount:seq,head:chainDigest,extensionDigest,receiptDigest,canonicalWrites:0,publicationAllowed:false,runtimeAllowed:false};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }finally{db.close();}
}
export function inspectRegister(database){
 assert(isAbsolute(database),'Absolute review database required');
 const db=new DatabaseSync(database,{readOnly:true});
 try{
  const {rows,head}=verifyRows(db);
  return {version:47,receiptCount:rows.length,head,entries:rows.map(r=>({sequence:r.seq,extensionId:r.extension_id,extensionDigest:r.extension_digest,receiptDigest:r.receipt_digest,status:'pending-editorial-review'})),publicationAllowed:false,runtimeAllowed:false};
 }finally{db.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert(process.argv.length===4,'Usage: node scripts/register-fagverk-knowledge-extension.mjs EXTENSION.json ABSOLUTE_REVIEW_DATABASE');
  const input=process.argv[2],st=statSync(input);assert(st.isFile()&&st.size<=4*1024*1024,'Invalid input');
  console.log(JSON.stringify(registerExtension(JSON.parse(readFileSync(input,'utf8')),{database:process.argv[3]}),null,2));
 }catch(e){console.error('Register stopped: '+e.message);process.exitCode=1;}
}
