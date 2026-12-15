// Read-only bridge from canonical History Go events to existing population timeline.
// Does not invent events, change schedules, confirm admission, or issue invitations.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationCultureCalendar=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const DAY=1440,MS=86400000;
const text=x=>typeof x==="string"&&x.trim().length>0;
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(Date.parse(x+"T00:00:00Z")).toISOString().slice(0,10)===x;
function osloStamp(x){
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(?:Z|[+-]\d{2}:\d{2})$/.test(x))return null;
 const ms=Date.parse(x);if(!Number.isFinite(ms))return null;
 const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Oslo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(ms)).map(p=>[p.type,p.value]));
 return {date:parts.year+"-"+parts.month+"-"+parts.day,minute:Number(parts.hour)*60+Number(parts.minute),ms};
}
function absolute(stamp,anchor){
 const d=(Date.parse(stamp.date+"T00:00:00Z")-Date.parse(anchor+"T00:00:00Z"))/MS;
 return d*DAY+stamp.minute;
}
/** @param {{review?: any, manifest?: any, eventFiles?: any, occurrences?: any, clock?: any}} [options] */
function project({review,manifest,eventFiles,occurrences,clock}={}){
 if(review?.schema!=="civication_population_culture_event_review_v1"||!Array.isArray(review.rows)||!Array.isArray(review.reviewed_event_bindings)||!Array.isArray(manifest?.files)||!eventFiles||!Array.isArray(occurrences)||!date(clock?.startDateISO)||!Number.isSafeInteger(clock?.dayIndex)||clock.dayIndex<1||!Number.isInteger(clock.currentMinutes)||clock.currentMinutes<0||clock.currentMinutes>=DAY)return [];
 const now=(clock.dayIndex-1)*DAY+clock.currentMinutes,out=[];
 for(const binding of review.reviewed_event_bindings){
  if(binding?.editorially_reviewed!==true||!text(binding.routine_id)||!text(binding.event_id)||!text(binding.place_id)||!text(binding.category)||!date(binding.reviewed_at))continue;
  const rr=review.rows.filter(r=>r.routine_id===binding.routine_id&&r.mode==="dated_event_confirmation"&&r.place_options?.length===1&&r.place_options[0]===binding.place_id);
  if(rr.length!==1)continue;
  if(review.reviewed_event_bindings.filter(b=>b.routine_id===binding.routine_id&&b.event_id===binding.event_id).length!==1)continue;
  const m=manifest.files.filter(f=>f.entity_id===binding.place_id&&text(f.path)&&f.path.startsWith("data/events/"));
  if(m.length!==1||!Object.prototype.hasOwnProperty.call(eventFiles,m[0].path))continue;
  const events=eventFiles[m[0].path];if(!Array.isArray(events))continue;
  const e=events.filter(x=>x.id===binding.event_id);
  if(e.length!==1)continue;
  const ev=e[0],start=osloStamp(ev.start),end=osloStamp(ev.end);
  if(ev.place_id!==binding.place_id||ev.category!==binding.category||ev.status!=="upcoming"||!text(ev.title)||!text(ev.organizer)||!/^https:\/\//i.test(ev.source_url||"")||!date(ev.verified_at)||!date(ev.valid_through)||!start||!end||start.date!==end.date||end.ms<=start.ms||ev.verified_at>binding.reviewed_at||binding.reviewed_at>start.date||ev.valid_through<start.date)continue;
  const begin=absolute(start,clock.startDateISO),finish=absolute(end,clock.startDateISO);
  if(begin<=now||finish<=begin||begin>now+3*DAY||finish-begin!==(end.ms-start.ms)/60000)continue;
  const r=rr[0];
  const match=occurrences.filter(o=>o.routine_id===r.routine_id&&o.candidate_id===r.candidate_id&&o.activity===r.activity&&o.location_category_id==="culture"&&o.game_date===start.date&&o.start_absolute_minute===begin&&o.end_absolute_minute>=finish);
  if(match.length!==1)continue;
  const o=match[0];
  // Only a review candidate. The existing initiative and appointment gates still own access,
  // private constraints, travel, economy, identity, relationships, consent and persistence.
  out.push(Object.freeze({event_id:ev.id,occurrence_id:o.occurrence_id,routine_id:r.routine_id,candidate_id:r.candidate_id,place_id:ev.place_id,title:ev.title,source_url:ev.source_url,start_absolute_minute:begin,end_absolute_minute:finish,status:"review_only",access_confirmed:false,private_constraints_cleared:false,price_verified:false,contact_allowed:false,visible_on_map:false,send_invitation:false,charge_player:false}));
 }
 return Object.freeze(out.sort((a,b)=>a.start_absolute_minute-b.start_absolute_minute||a.routine_id.localeCompare(b.routine_id)));
}
return Object.freeze({project});
});
