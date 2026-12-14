// Opt-in AI pilot checkpoint storage. No player profile, clock or wallet writes.
(function(root,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.CivicationAICheckpoints=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
const DB="civication-ai-pilot-v1",STORE="checkpoints";
function validate(s){
 if(!s||s.version!==1||s.authority!=="minute-calendar"||!Number.isSafeInteger(s.calendar?.minute)||s.calendar.minute<0||!s.calendar.agents||typeof s.calendar.agents!=="object"||Array.isArray(s.calendar.agents))throw Error("Invalid AI checkpoint");
}
function create({indexedDB=globalThis.indexedDB,namespace="staging"}={}){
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
 function read(){return transact("readonly",(_store,row)=>{if(row){validate(row.snapshot);if(!Number.isSafeInteger(row.revision)||row.revision<1)throw Error("Invalid stored revision");}return row;});}
 async function save(snapshot,expectedRevision){
  validate(snapshot);if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error("Invalid expected revision");
  const copy=structuredClone(snapshot);
  return transact("readwrite",(store,previous)=>{
   if(previous){validate(previous.snapshot);if(!Number.isSafeInteger(previous.revision)||previous.revision<1)throw Error("Invalid stored revision");}
   if((previous?.revision??0)!==expectedRevision)throw Error("AI checkpoint conflict");
   if(previous&&copy.calendar.minute<previous.snapshot.calendar.minute)throw Error("AI clock rollback");
   if(expectedRevision>=Number.MAX_SAFE_INTEGER)throw Error("AI revision exhausted");
   const row={revision:expectedRevision+1,snapshot:copy};store.put(row,namespace);return {revision:row.revision,minute:copy.calendar.minute};
  });
 }
 return Object.freeze({read,save});
}
return Object.freeze({create,validate});
});
