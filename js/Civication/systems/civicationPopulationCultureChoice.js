// Deterministic, per-occurrence selection proposal. No booking, persistence, or runtime side effects.
(function(scope,factory){if(typeof module!=="undefined"&&module.exports)module.exports=factory(require("./civicationPopulationCultureFlex.js"));else if(scope)scope.CivicationPopulationCultureChoice=factory(scope.CivicationPopulationCultureFlex);})(typeof window!=="undefined"?window:null,function(flex){
"use strict";
/** @param {{candidate?: any, occurrence?: any, options?: any[], timeline?: any[], clockMinute?: number, preferences?: any, history?: any, priorChoice?: any}} [input] @param {{plan: Function}} [flex] */
function choose({candidate,occurrence,options,timeline,clockMinute,preferences,history,priorChoice=null}={},flex){
 const txt=x=>typeof x==="string"&&x.trim().length>0;
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(!candidate||!occurrence||candidate.candidate_id!==occurrence.candidate_id||!txt(occurrence.occurrence_id)||!Array.isArray(options)||!Array.isArray(timeline)||!int(clockMinute)||typeof flex?.plan!=="function"||!preferences||preferences.candidate_id!==candidate.candidate_id||preferences.reviewed!==true||!Array.isArray(preferences.interests)||!history||history.candidate_id!==candidate.candidate_id||history.complete!==true||!Array.isArray(history.completed_event_ids))return null;
 if(!preferences.interests.length||preferences.interests.some(x=>!txt(x?.tag)||!int(x.weight)||x.weight<1||x.weight>100)||new Set(preferences.interests.map(x=>x.tag)).size!==preferences.interests.length||history.completed_event_ids.some(x=>!txt(x)))return null;
 const weights=new Map(preferences.interests.map(x=>[x.tag,x.weight])),seen=new Set(history.completed_event_ids);
 const ids=options.map(x=>x?.event?.event_id);
 if(ids.some(x=>!txt(x))||new Set(ids).size!==ids.length)return null;
 const ranked=[];
 for(const option of options){
   const e=option.event;
   if(option.tags_reviewed!==true||!Array.isArray(option.interest_tags)||!option.interest_tags.length||option.interest_tags.some(x=>!txt(x))||seen.has(e.event_id))continue;
   const affinity=Math.max(0,...option.interest_tags.map(x=>weights.get(x)||0));
   if(!affinity)continue;
   const result=flex.plan({candidate,occurrence,event:e,clearance:option.clearance,timeline,clockMinute});
   if(!result||result.status!=="review_only"||result.event_id!==e.event_id||result.occurrence_id!==occurrence.occurrence_id||result.candidate_id!==candidate.candidate_id||!Number.isFinite(result.estimated_total_nok)||result.estimated_total_nok<0)continue;
   ranked.push({result,affinity});
 }
 // Highest explicit interest wins; then lower total cost, then earlier departure, then stable ID.
 ranked.sort((a,b)=>b.affinity-a.affinity||a.result.estimated_total_nok-b.result.estimated_total_nok||a.result.travel_start_absolute_minute-b.result.travel_start_absolute_minute||(a.result.event_id<b.result.event_id?-1:a.result.event_id>b.result.event_id?1:0));
 if(priorChoice!==null&&(!priorChoice||priorChoice.candidate_id!==candidate.candidate_id||priorChoice.occurrence_id!==occurrence.occurrence_id||!txt(priorChoice.event_id)))return null;
 // A previous selection must remain valid; otherwise return no choice, rather than silently replacing it.
 const selected=priorChoice===null?ranked[0]:ranked.find(x=>x.result.event_id===priorChoice.event_id);
 if(!selected)return null;
 return Object.freeze({...selected.result,interest_weight:selected.affinity,selection_policy:"interest_cost_departure_id_v1",selection_status:"review_only",persist:false,player_required:false,replace_weekly_routine:false,visible_on_map:false,contact_allowed:false,send_invitation:false,charge_player:false});
}
return Object.freeze({choose:options=>choose(options,flex)});
});
