// Opt-in fictional character card. No map presence, actions, storage or unverified location disclosure.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationCharacterCard=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const text=x=>typeof x==="string"?x.trim():"";
const dayNames=["søndag","mandag","tirsdag","onsdag","torsdag","fredag","lørdag"];
const fmt=n=>String(Math.floor(n%1440/60)).padStart(2,"0")+"."+String(n%60).padStart(2,"0");
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/** @param {{candidateId?: any, source?: any, population?: any, timeline?: any, engine?: any, clock?: any, relationship?: any, receipts?: any, appointments?: any, placeNames?: any, reconciledIds?: any}} [options] */
function build({candidateId,source,population,timeline,engine,clock,relationship,receipts=[],appointments=[],placeNames={},reconciledIds=[]}={}){
 if(!Array.isArray(source?.batches)||!Array.isArray(population)||!Array.isArray(reconciledIds)||!reconciledIds.includes(candidateId))return null;
 const profiles=source.batches.flatMap(b=>b.people).filter(p=>p.candidate_id===candidateId);
 const people=population.filter(p=>p.candidate_id===candidateId);
 if(profiles.length!==1||people.length!==1)return null;
 const p=profiles[0],person=people[0],friendId="npc:"+candidateId;
 if(relationship&&relationship.friendId!==friendId)return null;
 const rel=engine.buildRelationshipSummary(relationship||{friendId,relationshipLevel:0,trust:0,familiarity:0,socialHistory:[]});
 const level=rel.relationshipLevel;
 const sameGame=r=>r.calendarAnchor===clock?.startDateISO;
 const label=id=>text(placeNames[id])||"Sted ikke navngitt";
 const known=level>=1,acquainted=level>=2,close=level>=3;
 const now=Number.isSafeInteger(clock?.dayIndex)&&clock.dayIndex>=1&&Number.isInteger(clock.currentMinutes)&&clock.currentMinutes>=0&&clock.currentMinutes<1440?(clock.dayIndex-1)*1440+clock.currentMinutes:null;
 const memoryIds=new Set(),memories=[];
 if(known&&Array.isArray(receipts))for(const r of receipts){
  if(r.friendId!==friendId||!sameGame(r)||!text(r.id)||memoryIds.has(r.id)||!["shared_walk","shared_training","shared_reading"].includes(r.kind)||!text(r.populationAppointmentId)||!Number.isInteger(r.dayIndex)||!Number.isInteger(r.startMinute)||!Number.isInteger(r.endMinute)||r.endMinute<=r.startMinute||now===null||(r.dayIndex-1)*1440+r.endMinute>now)continue;
  memoryIds.add(r.id);
  const effect=relationship?.socialHistory?.find(h=>h.messageId==="shared_walk:"+r.mailId&&h.populationAppointmentId===r.populationAppointmentId);
  memories.push({id:r.id,label:{shared_walk:"Felles gåtur",shared_training:"Felles trening",shared_reading:"Felles lesing"}[r.kind],dayIndex:r.dayIndex,placeName:label(r.placeId),durationMinutes:r.endMinute-r.startMinute,relationshipRecorded:!!effect});
 }
 memories.sort((a,b)=>b.dayIndex-a.dayIndex||a.id.localeCompare(b.id));
 let planned=[];
 if(acquainted&&now!==null){
  try{planned=timeline.occurrences([person],clock.startDateISO,clock.dayIndex,clock.dayIndex+7).filter(o=>o.start_absolute_minute>now&&o.start_absolute_minute<=now+7*1440).map(o=>({id:o.occurrence_id,activity:o.activity,weekday:dayNames[new Date(o.game_date+"T00:00:00Z").getUTCDay()],time:fmt(o.start_absolute_minute),durationMinutes:o.duration_minutes,status:"planlagt – ikke bekreftet"}));}catch{}
 }
 const shared=known&&now!==null&&Array.isArray(appointments)?appointments.filter(a=>a.friendId===friendId&&a.calendar_anchor===clock.startDateISO&&a.status==="confirmed"&&Number.isSafeInteger(a.start_absolute_minute)&&a.start_absolute_minute>now).map(a=>({id:a.id,activity:a.activity,dayIndex:a.dayIndex,time:fmt(a.start_absolute_minute),durationMinutes:a.durationMinutes,placeName:label(a.place_id),status:"bekreftet felles avtale"})).sort((a,b)=>a.dayIndex-b.dayIndex||a.time.localeCompare(b.time)):[];
 return {candidateId,friendId,fictional:true,profile:{name:p.name,age:known?p.age:null,occupation:known?p.occupation:null,personality:acquainted?p.personality:null,interests:acquainted?[...p.interests]:[],personalGoal:close?p.personal_goal:null},relationship:{level,stage:rel.relationshipStage,label:rel.stageLabel,blurb:rel.stageBlurb},memories,planned,shared,canInvite:false,visibleOnMap:false,privateConstraintExposed:false};
}
function render(card){
 if(!card)return "";
 const p=card.profile,section=(title,items)=>items.length?'<section><h4>'+esc(title)+'</h4><ul>'+items.map(i=>'<li>'+esc(i)+'</li>').join("")+'</ul></section>':"";
 const row=(label,value)=>value?'<p><strong>'+esc(label)+'</strong> '+esc(value)+'</p>':"";
 return '<article class="civi-population-character-card" aria-label="'+esc(p.name)+'"><h3>'+esc(p.name)+'</h3><small>Fiktiv spillkarakter · '+esc(card.relationship.label)+'</small>'+row("Alder",p.age)+row("Yrke",p.occupation)+row("Personlighet",p.personality)+row("Interesser",p.interests.join(", "))+row("Mål",p.personalGoal)+section("Felles minner",card.memories.map(m=>m.label+" · "+m.placeName+" · spilldag "+m.dayIndex+" · "+m.durationMinutes+" min"))+section("Kommende felles avtaler",card.shared.map(a=>a.activity+" · spilldag "+a.dayIndex+" kl. "+a.time+" · "+a.placeName))+section("Vanlige fritidsplaner",card.planned.map(a=>a.activity+" · "+a.weekday+" kl. "+a.time+" · "+a.status))+'</article>';
}
return Object.freeze({build,render});
});
