// Read-only coattendance intention grouping; never asserts presence or modifies a relationship.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationCultureSharedIntentions=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
/** @param {any[]} selections @param {number} clockMinute */
function project(selections,clockMinute){
 const valid=x=>typeof x==="string"&&x.trim().length>0;
 const minute=x=>Number.isSafeInteger(x)&&x>=0;
 if(!Array.isArray(selections)||!minute(clockMinute))return [];
 // Multiple plans for one occurrence are ambiguous. Fail closed instead of choosing silently.
 const occurrenceCounts=new Map();
 for(const s of selections){if(!valid(s?.occurrence_id))continue;occurrenceCounts.set(s.occurrence_id,(occurrenceCounts.get(s.occurrence_id)||0)+1);}
 const grouped=new Map();
 for(const s of selections){
   if(!s||s.status!=="review_only"||s.selection_status!=="review_only"||s.selection_policy!=="interest_cost_departure_id_v1"||s.player_required!==false||s.persist!==false||s.contact_allowed!==false||s.visible_on_map!==false||s.send_invitation!==false||s.charge_player!==false||![s.candidate_id,s.occurrence_id,s.event_id,s.place_id].every(valid)||occurrenceCounts.get(s.occurrence_id)!==1||![s.start_absolute_minute,s.end_absolute_minute,s.travel_start_absolute_minute,s.travel_end_absolute_minute].every(minute)||s.end_absolute_minute<=s.start_absolute_minute||s.travel_start_absolute_minute>s.start_absolute_minute||s.travel_end_absolute_minute<s.end_absolute_minute||s.start_absolute_minute<=clockMinute||s.start_absolute_minute>clockMinute+4320)continue;
   if(!grouped.has(s.event_id))grouped.set(s.event_id,[]);
   grouped.get(s.event_id).push(s);
 }
 const out=[];
 for(const [id,rows] of grouped){
   const first=rows[0];
   if(rows.some(s=>s.place_id!==first.place_id||s.start_absolute_minute!==first.start_absolute_minute||s.end_absolute_minute!==first.end_absolute_minute)||new Set(rows.map(s=>s.candidate_id)).size!==rows.length||rows.length<2)continue;
   // The event is an independent shared intention, not confirmed presence or a social interaction.
   const members=rows.map(s=>Object.freeze({candidate_id:s.candidate_id,occurrence_id:s.occurrence_id})).sort((a,b)=>a.candidate_id<b.candidate_id?-1:a.candidate_id>b.candidate_id?1:0);
   out.push(Object.freeze({event_id:id,place_id:first.place_id,start_absolute_minute:first.start_absolute_minute,end_absolute_minute:first.end_absolute_minute,members:Object.freeze(members),status:"shared_intention_review_only",presence_confirmed:false,contact_allowed:false,visible_on_map:false,relationship_change:false,send_invitation:false,charge_player:false,persist:false}));
 }
 return Object.freeze(out.sort((a,b)=>a.start_absolute_minute-b.start_absolute_minute||(a.event_id<b.event_id?-1:a.event_id>b.event_id?1:0)));
}
return Object.freeze({project});
});
