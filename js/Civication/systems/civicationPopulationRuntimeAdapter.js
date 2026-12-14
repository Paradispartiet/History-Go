// Opt-in simulation pilot: authored public park encounters only. No real event, geolocation, payment or automatic invitation.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationRuntimeAdapterFactory=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const PLACE="st_hanshaugen_park",SECOND="sognsvann",ACTIVITIES=new Set(["gåtur","rolig gåtur","spasertur","rolig spasertur","ettermiddagstur","kveldstur","søndagstur"]);
const norm=s=>String(s??"").normalize("NFKC").trim().toLocaleLowerCase("nb-NO");
const weekdays=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
/** @param {any} w
 * @param {{source?: any, locations?: any, proposals?: any, historyPeople?: any, friends?: any, place?: any, secondPlace?: any}} [options] */
function create(w,{source,locations,proposals,historyPeople,friends,place,secondPlace}={}){
 const schedule=w.CivicationPopulationSchedule,encounters=w.CivicationPopulationEncounters,engine=w.CivicationRelationshipEngine;
 if(!schedule||!encounters||!engine||!Array.isArray(friends?.friends)||!historyPeople?.categories||!Array.isArray(proposals?.rows)||place?.id!==PLACE||!Number.isFinite(place.lat)||!Number.isFinite(place.lon))throw Error("Pilot data incomplete");
 if(secondPlace?.id!==SECOND||!Number.isFinite(secondPlace.lat)||!Number.isFinite(secondPlace.lon))throw Error("Second pilot place incomplete");
 const placeNames={[PLACE]:place.name,[SECOND]:secondPlace.name};
 const population=schedule.buildPopulation(source,locations);
 const historical=Object.values(historyPeople.categories).flat();
 if(historical.length!==historyPeople.person_count)throw Error("Historical identity catalog incomplete");
 const names=new Set([...historical,...friends.friends].map(p=>norm(p.name))),ids=new Set([...historical,...friends.friends].map(p=>norm(p.id)));
 const profileNames=new Map();
 for(const p of population)profileNames.set(norm(p.name),(profileNames.get(norm(p.name))||0)+1);
 const bindings=proposals.rows.filter(r=>r.status==="place_proposed"&&r.location_category_id==="park"&&ACTIVITIES.has(r.activity)&&r.place_options?.length===1&&(r.place_options[0]===PLACE&&r.activity!=="søndagstur"||r.place_options[0]===SECOND&&r.activity==="søndagstur")).filter(r=>{
  const p=population.find(p=>p.candidate_id===r.candidate_id),q=p?.routines.find(q=>q.routine_id===r.routine_id);
  return !!q&&q.activity===r.activity&&q.location_category_id==="park"&&!names.has(norm(p.name))&&!ids.has(norm(p.candidate_id))&&!ids.has(norm("npc:"+p.candidate_id))&&profileNames.get(norm(p.name))===1;
 });
 const reconciledIds=[...new Set(bindings.map(r=>r.candidate_id))],pilot=population.filter(p=>reconciledIds.includes(p.candidate_id));
 const enabled=()=>w.CIVICATION_POPULATION_INVITATIONS_ENABLED===true;
 function getCharacterDirectoryData(){return enabled()?{source,population:pilot,reconciledIds:reconciledIds.slice(),placeNames:{...placeNames}}:null;}
 function getAbsoluteMinute(){const c=w.CivicationCalendar?.getClock?.();return Number.isSafeInteger(c?.dayIndex)&&c.dayIndex>=1&&Number.isInteger(c.currentMinutes)&&c.currentMinutes>=0&&c.currentMinutes<1440?(c.dayIndex-1)*1440+c.currentMinutes:null;}
 function context(){
  if(!enabled())return null;
  const cal=w.CivicationCalendar,c=cal?.getClock?.(),now=getAbsoluteMinute(),iso=cal?.getGameDate?.(c?.dayIndex),t=w.CivicationTravelState?.getState?.(),here=t?.currentLocation;
  if(now===null||!iso||![PLACE,SECOND].includes(here?.placeId)||here.status!=="arrived"||here.dayIndex!==c.dayIndex||!Number.isInteger(here.calendarMinute)||here.calendarMinute>c.currentMinutes||t.activeTrip||t.currentDestination||t.pendingTravelRequest)return null;
  const phaseMap={morning:"morning",forenoon:"leisure",lunch:"leisure",afternoon:"leisure",dinner:"evening",evening:"evening"};
  const phase=phaseMap[c.phase];if(!phase||c.isLoggedIn===true)return null;
  const weekday=weekdays[new Date(iso+"T00:00:00Z").getUTCDay()],time=String(Math.floor(c.currentMinutes/60)).padStart(2,"0")+":"+String(c.currentMinutes%60).padStart(2,"0");
  const active=schedule.activitiesAt(pilot,weekday,time),verifiedBindings=active.filter(a=>bindings.some(b=>b.routine_id===a.routine_id&&b.place_options[0]===here.placeId)).map(a=>({routine_id:a.routine_id,occurrence_day_index:c.dayIndex,status:"confirmed",contact_allowed:true,activity_id:"simulated_park_walk:"+a.routine_id,location_id:"place:"+here.placeId,location_category_id:"park"}));
  const relationships={};for(const id of reconciledIds){const fid="npc:"+id,r=w.CivicationFriendMessages?.getSocialRelationship?.(fid);if(r)relationships[fid]=r;}
  return {context:{dayIndex:c.dayIndex,weekday,time,phase,locationId:"place:"+here.placeId,playerPresent:true,locationVerified:true,verifiedBindings,reconciledIds},relationships};
 }
 // Public, authored routines only. A plan is not evidence of arrival or execution.
 function getPublicDayPlans(){
  if(!enabled())return [];
  const c=w.CivicationCalendar?.getClock?.(),iso=w.CivicationCalendar?.getGameDate?.(c?.dayIndex);
  if(getAbsoluteMinute()===null||typeof iso!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(iso))return [];
  const day=weekdays[new Date(iso+"T00:00:00Z").getUTCDay()];if(!day)return [];
  const result=[];
  for(const p of pilot){
   for(const q of p.routines){
    if(q.weekday!==day)continue;
    const b=bindings.find(b=>b.candidate_id===p.candidate_id&&b.routine_id===q.routine_id);if(!b)continue;
    const start=q.start_minute%1440,end=start+q.duration_minutes,placeId=b.place_options[0];
    if(end<=c.currentMinutes)continue;
    result.push({routineId:q.routine_id,placeId,placeName:placeNames[placeId],activity:q.activity,startMinute:start,endMinute:end,status:c.currentMinutes>=start?"planned_window":"upcoming",confirmedPresence:false});
   }
  }
  return result.sort((a,b)=>a.startMinute-b.startMinute||a.routineId.localeCompare(b.routineId));
 }
 function getEncounterOpportunities(){const x=context();return x?encounters.opportunitiesAt(schedule,pilot,x.context,engine,x.relationships):[];}
 // First pilot only supports a player explicitly greeting an NPC in the
 // simulated public park. Reply is an authored simulation policy, never a
 // response from an actual person. Distant relations remain filtered out.
 function greet(eventId){
  const x=context(),bridge=w.CivicationFriendMessages;
  if(!x||typeof bridge?.savePopulationEncounterRelationship!=="function")return {ok:false,reason:"not_ready"};
  const r=encounters.applyEncounter({schedule,population:pilot,context:x.context,engine,relationships:x.relationships,eventId,playerApproached:true,npcResponse:"reply"});
  if(!r.ok)return r;
  const saved=bridge.savePopulationEncounterRelationship(r.relationship);
  if(saved?.ok!==true||saved.relationship?.friendId!==r.relationship.friendId)return {ok:false,reason:saved?.reason||"relationship_storage_unavailable"};
  return {ok:true,relationship:saved.relationship,summary:r.summary,persisted:true,storedByExistingBridge:true};
 }
 return Object.freeze({getCharacterDirectoryData,getAbsoluteMinute,getPublicDayPlans,getEncounterOpportunities,greet,getPilotStatus:()=>({candidates:pilot.length,routines:bindings.length,kind:"fictional_public_park_encounters",enabled:enabled(),invitationExecution:false})});
}
return Object.freeze({create});
});
