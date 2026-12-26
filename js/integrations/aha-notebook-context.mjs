// History Go -> AHA Notes public context protocol v1 (inactive producer).
// Caller supplies canonical public place/person/Fagverk/Knowledge records.
// This intentionally does not navigate, alter legacy notes or use auth/storage.
const KINDS=new Set(['place','person','fagverk','knowledge']);
const ID=/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,119}$/u;
const fail=()=>{throw Error('invalid_historygo_context')};
function publicId(record){
 if(!record||typeof record!=='object'||Array.isArray(record)||!Object.hasOwn(record,'id'))fail();
 const id=record.id;
 if(typeof id!=='string'||id.length>120||id!==id.normalize('NFC')||!ID.test(id))fail();
 return id;
}
export function historyGoNotebookContext(kind,record,relatedPlace=null){
 if(!KINDS.has(kind))fail();
 const ctx={kind,id:publicId(record)};
 if(relatedPlace!==null&&relatedPlace!==undefined){
  if(!['person','knowledge'].includes(kind))fail();
  ctx.placeId=publicId(relatedPlace);
 }
 return Object.freeze(ctx);
}
export function historyGoNotebookFragment(kind,record,relatedPlace=null){
 const c=historyGoNotebookContext(kind,record,relatedPlace);
 const params=new URLSearchParams([['hgNote','1'],['kind',c.kind],['id',c.id]]);
 if(Object.hasOwn(c,'placeId'))params.set('place',c.placeId);
 return '#'+params.toString();
}
