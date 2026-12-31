// Staging-only candidate initiatives; verified simulated occurrences and authoritative availability required. No mailbox writes, payment or runtime activation.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationInitiatives=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const validText=x=>typeof x==="string"&&x.trim().length>0;
const DAY=1440;
/** @param {{source?: any, population?: any, schedule?: any, timeline?: any, engine?: any, crosswalk?: any, clock?: any, verifiedOccurrences?: any, relationships?: any, availability?: any, history?: any, reconciledIds?: any}} [options] */
function buildOffers({source,population,schedule,timeline,engine,crosswalk,clock,verifiedOccurrences,relationships,availability,history,reconciledIds}={}){
  // These are explicitly supplied by a trusted simulation adapter, not inferred from a proposed venue or public event.
  if(!Array.isArray(source?.batches)||!Array.isArray(population)||!Array.isArray(verifiedOccurrences)||!Array.isArray(availability)||!Array.isArray(history)||!Array.isArray(reconciledIds)||!relationships||!Number.isSafeInteger(clock?.dayIndex)||clock.dayIndex<1||!Number.isInteger(clock.currentMinutes)||clock.currentMinutes<0||clock.currentMinutes>=DAY)return [];
  const now=(clock.dayIndex-1)*DAY+clock.currentMinutes;
  const occurrences=timeline.occurrences(population,clock.startDateISO,clock.dayIndex,clock.dayIndex+3);
  const ready=new Set(reconciledIds),profiles=new Map(source.batches.flatMap(b=>b.people).map(p=>[p.candidate_id,p]));
  const out=[];
  for(const o of occurrences){
    if(!ready.has(o.candidate_id)||o.start_absolute_minute<=now||o.start_absolute_minute>now+3*DAY)continue;
    const person=population.find(p=>p.candidate_id===o.candidate_id),routine=person?.routines.find(r=>r.routine_id===o.routine_id),profile=profiles.get(o.candidate_id);
    const friendId="npc:"+o.candidate_id,rel=relationships[friendId];
    if(!rel||rel.friendId!==friendId||!Number.isInteger(rel.relationshipLevel)||rel.relationshipLevel<2||rel.relationshipLevel>5||!Array.isArray(rel.socialHistory)||!["acquaintance","friendly_contact","friend","close_friend"].includes(engine.getRelationshipStage(rel.relationshipLevel))||["distant","cooler"].includes(engine.getAvailabilityModifierFromRelationship(rel)))continue;
    // At least two distinct positive interactions, not simply a seeded level.
    if(new Set(rel.socialHistory.filter(h=>h.responseId==="reply"&&validText(h.messageId)).map(h=>h.messageId)).size<2)continue;
    if(history.some(h=>h.occurrence_id===o.occurrence_id||h.candidate_id===o.candidate_id&&(h.status==="pending"||!Number.isSafeInteger(h.offered_absolute_minute)||h.offered_absolute_minute>now||now-h.offered_absolute_minute<7*DAY)))continue;
    const matches=verifiedOccurrences.filter(v=>v.occurrence_id===o.occurrence_id&&v.routine_id===o.routine_id&&v.candidate_id===o.candidate_id&&v.status==="confirmed"&&v.contact_allowed===true&&v.access_confirmed===true&&v.private_constraints_cleared===true&&v.partial_participation_accepted===true&&validText(v.activity_id)&&validText(v.place_id)&&v.start_absolute_minute===o.start_absolute_minute&&v.end_absolute_minute===o.end_absolute_minute);
    if(matches.length!==1)continue;
    const v=matches[0];
    const gate=schedule.assessInvitation({person,routine,context:{acquaintanceConfirmed:true,mutualAvailabilityConfirmed:true,privateConstraintsCleared:true,verifiedActivityId:v.activity_id,verifiedRoutineId:o.routine_id,identityReconciled:true}});
    if(!gate.eligible_for_review)continue;
    const windows=availability.filter(a=>a.candidate_id===o.candidate_id&&a.occurrence_id===o.occurrence_id&&a.mutual_availability_confirmed===true&&Number.isInteger(a.travel_minutes)&&a.travel_minutes>=0&&Number.isSafeInteger(a.earliest_absolute_minute)&&Number.isSafeInteger(a.latest_absolute_minute));
    if(windows.length!==1)continue;
    const a=windows[0],choices=timeline.participationWindows(o,crosswalk,{placeId:v.place_id,partialParticipationAccepted:true,earliestAbsoluteMinute:Math.max(a.earliest_absolute_minute,now+a.travel_minutes+1),latestAbsoluteMinute:a.latest_absolute_minute});
    if(choices.length!==1)continue;
    const option=choices[0];
    // Do not reuse a personal line on a different hobby without an explicit editorial binding.
    const message= v.personal_message_reviewed===true && v.personal_message_routine_id===o.routine_id && validText(profile?.initiative?.message) ? profile.initiative.message : `Har du lyst til å bli med på ${o.activity}?`;
    out.push(Object.freeze({offer_id:"population-offer:"+o.occurrence_id,occurrence_id:o.occurrence_id,candidate_id:o.candidate_id,friendId,name:profile?.name??person.name,activity:o.activity,activity_id:v.activity_id,place_id:v.place_id,kind:option.kind,message,personal_message_used:message===profile?.initiative?.message,earliest_start_absolute_minute:option.earliest_start_absolute_minute,latest_start_absolute_minute:option.latest_start_absolute_minute,duration_minutes:option.duration_minutes,npc_duration_minutes:o.duration_minutes,status:"review_only",offered_absolute_minute:now,expires_absolute_minute:option.earliest_start_absolute_minute,runtime_validation_required:true,send_invitation:false,charge_player:false}));
  }
  // At most one suggested initiative per character per evaluation; no random or global player surveillance.
  const seen=new Set();return Object.freeze(out.sort((a,b)=>a.earliest_start_absolute_minute-b.earliest_start_absolute_minute||a.offer_id.localeCompare(b.offer_id)).filter(o=>{if(seen.has(o.candidate_id))return false;seen.add(o.candidate_id);return true;}));
}
return Object.freeze({buildOffers});
});
