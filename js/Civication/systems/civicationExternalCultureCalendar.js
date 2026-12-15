// Staged, read-only consumer of Paradisavisa's filtered culture calendar.
// No fetching, runtime activation, canonical event creation, invitations or charging.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationExternalCultureCalendar=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
const text=x=>typeof x==="string"&&x.trim().length>0;
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const clock=x=>typeof x==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const money=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const commit=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const https=x=>{try{const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&!!u.hostname}catch{return false}};
const allowed=new Set(["id","title","date","time","venue","city","category","url","source","checked","status","price","district","endTime","priceNote","timeNote","priceFrom","priceTo","priceBasis"]);
function validateSnapshot(s){
 if(!s||s.version!==1||!text(s.coverage)||!day(s.checked)||!Array.isArray(s.categories)||!s.categories.length||!s.categories.every(text)||new Set(s.categories).size!==s.categories.length||!Array.isArray(s.events))throw Error("Invalid culture snapshot");
 const ids=new Set(),events=[];
 for(const e of s.events){
  if(!e||typeof e!=="object"||Array.isArray(e)||Object.keys(e).some(k=>!allowed.has(k)))throw Error("Unrecognized or editorial event field");
  if(![e.id,e.title,e.venue,e.city,e.category,e.source].every(text)||ids.has(e.id)||!s.categories.includes(e.category)||!https(e.url)||!day(e.date)||!day(e.checked)||!["planlagt","utsolgt","avlyst"].includes(e.status))throw Error("Invalid or duplicate culture event");
  if(!(e.time===null||clock(e.time))||!(e.endTime==null||clock(e.endTime))||(e.endTime!=null&&(!e.time||e.endTime<=e.time)))throw Error("Invalid event time");
  if(!(e.price===null||money(e.price))||!(e.priceFrom==null||money(e.priceFrom))||!(e.priceTo==null||money(e.priceTo))||(e.price!=null&&(e.priceFrom!=null||e.priceTo!=null))||(e.priceTo!=null&&(e.priceFrom==null||e.priceTo<e.priceFrom)))throw Error("Invalid event price");
  if(!(e.district==null||text(e.district))||![e.priceNote,e.timeNote].every(x=>x==null||typeof x==="string")||!(e.priceBasis==null||["adult-from","restricted-free"].includes(e.priceBasis)))throw Error("Invalid event metadata");
  if(e.priceBasis==="adult-from"&&!(e.price===null&&money(e.priceFrom)&&e.priceFrom>0)||e.priceBasis==="restricted-free"&&e.price!==0)throw Error("Invalid event price basis");
  ids.add(e.id);events.push(Object.freeze({...e}));
 }
 return Object.freeze({version:1,coverage:s.coverage,checked:s.checked,categories:Object.freeze([...s.categories]),events:Object.freeze(events)});
}
// approvedCommit must come from a trusted, separately verified producer CI result;
// this comparison is a caller gate, not independent authentication of GitHub.
function refresh(previous,{snapshot,sourceCommit,approvedCommit}={}){
 try{
  if(!commit(sourceCommit)||sourceCommit!==approvedCommit)throw Error("Source commit not approved");
  const data=validateSnapshot(snapshot),now=new Set(data.events.map(e=>e.id));
  const removedIds=Object.freeze((previous?.data?.events||[]).filter(e=>!now.has(e.id)).map(e=>e.id));
  return Object.freeze({ok:true,current:Object.freeze({sourceCommit,data}),removedIds,removalMeaning:"not_in_current_feed"});
 }catch(e){return Object.freeze({ok:false,current:previous??null,removedIds:Object.freeze([]),error:e.message})}
}
// Exact, explicit venue bindings only. A venue match is not an event-level editorial
// binding or evidence of admission, schedule, price, or canonical event identity.
function linkPlaces(data,bindings,manifest){
 if(!Array.isArray(data?.events)||!Array.isArray(bindings)||!Array.isArray(manifest?.files))return Object.freeze([]);
 const out=[];
 for(const e of data.events){
  const b=bindings.filter(b=>b?.reviewed===true&&b.city===e.city&&b.venue===e.venue&&text(b.place_id)&&https(b.evidence_url));
  if(b.length!==1||manifest.files.filter(f=>f.entity_id===b[0].place_id&&text(f.path)&&f.path.startsWith("data/events/")).length!==1)continue;
  out.push(Object.freeze({external_event_id:"paradisavisa:"+e.id,place_id:b[0].place_id,source_url:e.url,status:"venue_candidate_only",canonical_event_id:null,access_confirmed:false,appointment_allowed:false,send_invitation:false,charge_player:false}));
 }
 return Object.freeze(out);
}
return Object.freeze({validateSnapshot,refresh,linkPlaces});
});
