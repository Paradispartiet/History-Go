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
/** @param {any} previous @param {{snapshot?: any, sourceCommit?: string, approvedCommit?: string}} [options] */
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
// PlaceCards are a separate, read-only candidate layer. Existing Place-open payloads
// establish place identity, not an event manifest or individual event approval.
function linkPlaceCards(snapshot,bindings,placePayloads){
 const data=validateSnapshot(snapshot);
 if(!Array.isArray(bindings)||!placePayloads||typeof placePayloads!=="object")return Object.freeze([]);
 const out=[];
 for(const e of data.events){
  const candidates=bindings.filter(b=>b?.city===e.city&&b.venue===e.venue);
  if(candidates.length!==1)continue;
  const b=candidates[0];
  if(b.status!=="venue_candidate"||!text(b.place_id)||!text(b.place_name)||!text(b.basis)||!["exact_name","explicit_name_variant","named_subvenue"].includes(b.match_kind)||!Object.prototype.hasOwnProperty.call(placePayloads,b.place_id))continue;
  const p=placePayloads[b.place_id]?.place;
  if(!p||p.id!==b.place_id||p.name!==b.place_name)continue;
  const addressMatch=p.address?.city===e.city&&text(p.address?.street)&&text(p.address?.number);
  // Some parks, public spaces and stadiums have a verified geometry, not a street number.
  // Only accept an explicit binding to the exact existing Oslo source and geometry.
  const g=b.geometry;
  const geometryMatch=e.city==="Oslo"&&g?.city==="Oslo"&&p.coordStatus==="verified_geometry"&&
    ["site_center","building_center","area_anchor"].includes(p.coordRole)&&p.coordRole===g.coord_role&&
    text(g.source_file)&&/(?:^|\/)oslo(?:\/|_)/.test(g.source_file)&&p.sourceFile===g.source_file&&
    Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&p.lat===g.lat&&p.lon===g.lon&&
    p.lat>=59.8&&p.lat<=60.1&&p.lon>=10.5&&p.lon<=11.0;
  if(!addressMatch&&!geometryMatch)continue;
  const norm=s=>s.normalize("NFC").trim().toLocaleLowerCase("nb-NO");
  if(b.match_kind==="exact_name"&&norm(e.venue)!==norm(p.name))continue;
  out.push(Object.freeze({external_event_id:"paradisavisa:"+e.id,place_id:p.id,venue:e.venue,title:e.title,date:e.date,time:e.time,endTime:e.endTime??null,price:e.price,priceFrom:e.priceFrom??null,priceTo:e.priceTo??null,priceBasis:e.priceBasis??null,priceNote:e.priceNote??null,timeNote:e.timeNote??null,source_url:e.url,source_checked:e.checked,event_status:e.status,match_kind:b.match_kind,status:"venue_candidate_only",canonical_event_id:null,visible_on_map:false,appointment_allowed:false,send_invitation:false,charge_player:false}));
 }
 return Object.freeze(out);
}
// Read-only PlaceCard presentation model, explicitly a preview until production
// source approval and UI integration. Never feeds the appointment engine.
function placeCardPreview(rows,placeId,today){
 if(!Array.isArray(rows)||!text(placeId)||!day(today))return Object.freeze([]);
 const priceLabel=e=>{
  if(e.price===0)return e.priceBasis==="restricted-free"?"Gratis for angitt målgruppe":"Gratis";
  if(money(e.price))return e.price+" kr";
  if(money(e.priceFrom)&&money(e.priceTo)&&e.priceTo>=e.priceFrom)return e.priceFrom===e.priceTo?e.priceFrom+" kr":e.priceFrom+"–"+e.priceTo+" kr"+(e.priceFrom===0?" · avhenger av billettkategori":"");
  if(money(e.priceFrom)&&e.priceFrom>0)return (e.priceBasis==="adult-from"?"Voksen fra ":"Fra ")+e.priceFrom+" kr";
  return "Pris ikke oppgitt";
 };
 const seen=new Set(),out=[];
 for(const e of rows){
  if(!e||e.place_id!==placeId||e.status!=="venue_candidate_only"||e.canonical_event_id!==null||e.appointment_allowed!==false||!text(e.external_event_id)||seen.has(e.external_event_id)||!text(e.title)||!day(e.date)||e.date<today||!https(e.source_url)||!["planlagt","utsolgt"].includes(e.event_status))continue;
  seen.add(e.external_event_id);
  out.push(Object.freeze({id:e.external_event_id,placeId:e.place_id,title:e.title,venue:e.venue,date:e.date,timeLabel:clock(e.time)?e.time+(clock(e.endTime)&&e.endTime>e.time?"–"+e.endTime:""):"Klokkeslett hos arrangør",priceLabel:priceLabel(e),statusLabel:e.event_status==="utsolgt"?"Utsolgt ved kildekontroll":"Billettstatus ikke kontrollert",sourceUrl:e.source_url,sourceChecked:e.source_checked,priceNote:e.priceNote??null,timeNote:e.timeNote??null,previewOnly:true,appointmentAllowed:false}));
 }
 return Object.freeze(out.sort((a,b)=>a.date.localeCompare(b.date)||a.timeLabel.localeCompare(b.timeLabel)||a.id.localeCompare(b.id)));
}
// Explicit preview session, with a caller-verified producer commit. No network
// calls or mutation of HGEvents; clear stale rows on every rejected activation.
 /** @param {{enabled?: boolean,snapshot?: any,sourceCommit?: string,approvedCommit?: string,registry?: any,placePayloads?: any,placeId?: string,today?: string,surface?: any}} [options] */
function activatePlacePreview({enabled=false,snapshot,sourceCommit,approvedCommit,registry,placePayloads,placeId,today,surface}={}){
 if(typeof surface?.setExternalCalendarPreview!=="function")return false;
 surface.setExternalCalendarPreview();
 if(enabled!==true||!commit(sourceCommit)||sourceCommit!==approvedCommit||registry?.schema!=="external_culture_place_candidates_v1"||registry.source_commit!==sourceCommit||registry.runtime_enabled!==false||!Array.isArray(registry.bindings)||!text(placeId)||!day(today))return false;
 try{
  const rows=linkPlaceCards(snapshot,registry.bindings.filter(b=>b.place_id===placeId),placePayloads);
  const previews=placeCardPreview(rows,placeId,today);
  if(!previews.length)return false;
  return surface.setExternalCalendarPreview({enabled:true,sourceCommit,placeId,rows:previews})===true;
 }catch(e){surface.setExternalCalendarPreview();return false}
}
return Object.freeze({validateSnapshot,refresh,linkPlaces,linkPlaceCards,placeCardPreview,activatePlacePreview});
});
