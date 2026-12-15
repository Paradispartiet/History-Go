// Review-only, one-day flexibility. The caller must supply a complete, explicitly cleared timeline and canonical reviewed event; no runtime side effects.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationCultureFlex=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
/** @param {{candidate?: any, occurrence?: any, event?: any, clearance?: any, timeline?: any[], clockMinute?: number}} [options] */
function plan({candidate, occurrence, event, clearance, timeline, clockMinute}={}) {
 const whole=n=>Number.isSafeInteger(n)&&n>=0;
 const txt=s=>typeof s==="string"&&s.trim().length>0;
 if(!candidate||!occurrence||!event||!clearance||!Array.isArray(timeline)||!whole(clockMinute))return null;
 const {candidate_id,routine_id,occurrence_id}=occurrence;
 if(!txt(candidate_id)||!txt(routine_id)||!txt(occurrence_id)||candidate.candidate_id!==candidate_id||occurrence.location_category_id!=="culture"||occurrence.status!=="planned"||!Array.isArray(candidate.routines)||candidate.routines.filter(r=>r.routine_id===routine_id&&r.activity===occurrence.activity&&r.location_category_id==="culture").length!==1)return null;
 const start=event.start_absolute_minute,end=event.end_absolute_minute,oldStart=occurrence.start_absolute_minute,oldEnd=occurrence.end_absolute_minute;
 if(![start,end,oldStart,oldEnd].every(whole)||end<=start||oldEnd<=oldStart||oldStart<=clockMinute||!txt(event.event_id)||!txt(event.place_id)||!txt(event.title)||event.status!=="canonical_reviewed"||event.source_verified!==true||event.interest_match_confirmed!==true||event.end_verified!==true)return null;
 if(clearance.candidate_id!==candidate_id||clearance.occurrence_id!==occurrence_id||clearance.event_id!==event.event_id||clearance.flexibility_approved!==true||clearance.private_constraints_cleared!==true||clearance.work_and_care_cleared!==true||clearance.access_confirmed!==true||clearance.timeline_complete!==true)return null;
 const {travel_before_minutes:before,travel_after_minutes:after,available_from:from,available_through:through,budget_nok:budget,price_nok:price,travel_cost_nok:travel}=clearance;
 if(![before,after,from,through].every(whole)||![budget,price,travel].every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0)||clearance.price_verified!==true||clearance.travel_verified!==true||price+travel>budget)return null;
 const begin=start-before,finish=end+after;
 if(!whole(begin)||!whole(finish)||begin<=clockMinute||begin<from||finish>through||Math.floor(start/1440)!==Math.floor(oldStart/1440)||Math.floor(begin/1440)!==Math.floor(start/1440)||Math.floor((finish-1)/1440)!==Math.floor(start/1440)||start>clockMinute+4320)return null;
 const own=timeline.filter(o=>o?.candidate_id===candidate_id);
 if(own.filter(o=>o.occurrence_id===occurrence_id&&o.routine_id===routine_id&&o.start_absolute_minute===oldStart&&o.end_absolute_minute===oldEnd).length!==1||new Set(own.map(o=>o.occurrence_id)).size!==own.length)return null;
 for(const o of own){if(!txt(o.occurrence_id)||!whole(o.start_absolute_minute)||!whole(o.end_absolute_minute)||o.end_absolute_minute<=o.start_absolute_minute)return null;if(o.occurrence_id!==occurrence_id&&begin<o.end_absolute_minute&&o.start_absolute_minute<finish)return null;}
 return Object.freeze({candidate_id,routine_id,occurrence_id,event_id:event.event_id,place_id:event.place_id,title:event.title,start_absolute_minute:start,end_absolute_minute:end,travel_start_absolute_minute:begin,travel_end_absolute_minute:finish,estimated_total_nok:price+travel,status:"review_only",player_required:false,replace_weekly_routine:false,persist:false,visible_on_map:false,contact_allowed:false,send_invitation:false,charge_player:false});
}
return Object.freeze({plan});
});
