// Opt-in AI pilot checkpoint storage. No player profile, clock or wallet writes.
(function(root,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.CivicationAICheckpoints=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
const DB="civication-ai-pilot-v1",STORE="checkpoints";
function validate(s){
 if(!s||s.version!==1||s.authority!=="minute-calendar"||!Number.isSafeInteger(s.calendar?.minute)||s.calendar.minute<0||!s.calendar.agents||typeof s.calendar.agents!=="object"||Array.isArray(s.calendar.agents))throw Error("Invalid AI checkpoint");
}
// Only JSON-safe snapshots may enter the compressed format. Never silently
// discard functions, undefined values, sparse arrays or non-finite numbers.
const LIMIT=128*1024*1024;
function jsonSafe(value,stack=new Set()){
 if(value===null||typeof value==="string"||typeof value==="boolean")return;
 if(typeof value==="number"&&Number.isFinite(value)&&!Object.is(value,-0))return;
 if(typeof value!=="object"||stack.has(value)||Object.getOwnPropertySymbols(value).length)throw Error("Non-JSON AI snapshot");
 const array=Array.isArray(value),proto=Object.getPrototypeOf(value);
 if(!array&&proto!==Object.prototype&&proto!==null)throw Error("Non-JSON AI snapshot");
 stack.add(value);
 const keys=Object.keys(value);
 if(array&&(keys.length!==value.length||keys.some((k,i)=>k!==String(i))))throw Error("Sparse AI snapshot");
 if(!array&&Object.getOwnPropertyNames(value).length!==keys.length)throw Error("Non-JSON AI snapshot");
 for(const k of keys){const d=Object.getOwnPropertyDescriptor(value,k);if(!d||!("value" in d))throw Error("Non-JSON AI snapshot");jsonSafe(d.value,stack);}
 stack.delete(value);
}
async function digest(bytes){
 if(!globalThis.crypto?.subtle)throw Error("AI integrity verification unavailable");
 return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
}
async function transform(bytes,stream,limit){
 const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw Error("AI checkpoint size limit");chunks.push(value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 finally{reader.releaseLock();}
 const result=new Uint8Array(size);let offset=0;for(const part of chunks){result.set(part,offset);offset+=part.byteLength;}return result;
}
async function encode(snapshot){
 validate(snapshot);jsonSafe(snapshot);
 const raw=new TextEncoder().encode(JSON.stringify(snapshot));
 if(raw.byteLength>LIMIT)throw Error("AI checkpoint size limit");
 if(typeof CompressionStream!=="function")throw Error("AI compression unavailable");
 const payload=await transform(raw,new CompressionStream("gzip"),LIMIT);
 return {format:"gzip-json-v1",minute:snapshot.calendar.minute,rawBytes:raw.byteLength,compressedBytes:payload.byteLength,sha256:await digest(raw),payload};
}
function header(row){
 if(!row||!Number.isSafeInteger(row.revision)||row.revision<1)throw Error("Invalid stored revision");
 if(row.format===undefined){validate(row.snapshot);return row.snapshot.calendar.minute;}
 if(row.format!=="gzip-json-v1"||!Number.isSafeInteger(row.minute)||row.minute<0||!Number.isSafeInteger(row.rawBytes)||row.rawBytes<1||row.rawBytes>LIMIT||!Number.isSafeInteger(row.compressedBytes)||row.compressedBytes<1||row.compressedBytes>LIMIT||!(row.payload instanceof Uint8Array)||row.payload.byteLength!==row.compressedBytes||typeof row.sha256!=="string"||!/^[a-f0-9]{64}$/.test(row.sha256))throw Error("Invalid compressed AI checkpoint");
 return row.minute;
}
async function decode(row){
 const minute=header(row);
 if(row.format===undefined)return {revision:row.revision,snapshot:row.snapshot};
 if(typeof DecompressionStream!=="function")throw Error("AI decompression unavailable");
 const raw=await transform(row.payload,new DecompressionStream("gzip"),row.rawBytes);
 if(raw.byteLength!==row.rawBytes||await digest(raw)!==row.sha256)throw Error("AI checkpoint integrity mismatch");
 const snapshot=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));validate(snapshot);
 if(snapshot.calendar.minute!==minute)throw Error("AI checkpoint minute mismatch");
 return {revision:row.revision,snapshot,storage:{format:row.format,rawBytes:row.rawBytes,compressedBytes:row.compressedBytes}};
}
function create({indexedDB=globalThis.indexedDB,namespace="staging",compressed=false}={}){
 if(!indexedDB||!/^[a-zA-Z0-9_-]{1,80}$/.test(namespace))throw Error("Invalid AI storage");
 function open(){return new Promise((resolve,reject)=>{
  const r=indexedDB.open(DB,1);let blocked=false;
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE);};
  r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error("AI storage blocked"));};
  r.onsuccess=()=>{const db=r.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};
 });}
 async function transact(mode,work){const db=await open();try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode);const store=tx.objectStore(STORE);let value,failure;
  tx.oncomplete=()=>resolve(value);
  tx.onabort=()=>reject(failure||tx.error||Error("AI checkpoint aborted"));
  tx.onerror=()=>{};
  const abort=e=>{failure=e;try{tx.abort();}catch(_){reject(e);}};
  const get=store.get(namespace);get.onsuccess=()=>{try{value=work(store,get.result??null);}catch(e){abort(e);}};
 });}finally{db.close();}}
 async function read(){const row=await transact("readonly",(_store,row)=>row);return row?decode(row):null;}
 async function save(snapshot,expectedRevision){
  validate(snapshot);if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error("Invalid expected revision");
  if(expectedRevision>=Number.MAX_SAFE_INTEGER)throw Error("AI revision exhausted");
  // Copy synchronously before awaiting; compression and digest never keep an
  // IndexedDB transaction alive. Verify previous content before replacing it.
  if(compressed)jsonSafe(snapshot);
  const copy=structuredClone(snapshot);
  const previousVerified=await read();
  if((previousVerified?.revision??0)!==expectedRevision)throw Error("AI checkpoint conflict");
  if(previousVerified&&copy.calendar.minute<previousVerified.snapshot.calendar.minute)throw Error("AI clock rollback");
  const encoded=compressed?await encode(copy):null;
  return transact("readwrite",(store,previous)=>{
   const previousMinute=previous?header(previous):null;
   if((previous?.revision??0)!==expectedRevision)throw Error("AI checkpoint conflict");
   if(previousMinute!==null&&copy.calendar.minute<previousMinute)throw Error("AI clock rollback");
   const row=encoded?{revision:expectedRevision+1,...encoded}:{revision:expectedRevision+1,snapshot:copy};
   store.put(row,namespace);return {revision:row.revision,minute:copy.calendar.minute};
  });
 }
 return Object.freeze({read,save});
}
return Object.freeze({create,validate,encode,decode});
});
