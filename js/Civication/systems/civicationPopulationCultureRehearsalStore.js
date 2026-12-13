// Isolated local rehearsal storage, never the live Civication wallet or relationships.
(function(scope,factory){if(typeof module!=="undefined"&&module.exports)module.exports=factory(require("./civicationPopulationCultureExecution.js"));else if(scope)scope.CivicationPopulationCultureRehearsalStore=factory(scope.CivicationPopulationCultureExecution);})(typeof window!=="undefined"?window:null,function(execution){
"use strict";
/** @param {{calendar?: any, storage?: any, selection?: any, authorization?: any, cancelled?: boolean}} [input] @param {any} execution */
function tick({calendar,storage,selection,authorization,cancelled=false}={},execution){
 const fail=reason=>Object.freeze({ok:false,reason});
 if(typeof calendar?.getClock!=="function"||typeof calendar?.getGameDate!=="function"||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function"||typeof execution?.advance!=="function"||authorization?.mode!=="fictional_test_only"||authorization.approved!==true)return fail("not_ready");
 let clock,anchor;
 try{clock=calendar.getClock();anchor=calendar.getGameDate(1);}catch(e){return fail("clock_unavailable");}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(anchor||"")||clock?.startDateISO!==anchor||!Number.isSafeInteger(clock.dayIndex)||clock.dayIndex<1||clock.dayIndex>365000||!Number.isInteger(clock.currentMinutes)||clock.currentMinutes<0||clock.currentMinutes>=1440)return fail("invalid_clock");
 const clockMinute=(clock.dayIndex-1)*1440+clock.currentMinutes;
 const day=Math.floor(selection?.start_absolute_minute/1440)+1;
 if(!Number.isSafeInteger(day)||day<1||typeof selection?.routine_id!=="string"||selection.occurrence_id!==`population:${anchor}:${day}:${selection.routine_id}`)return fail("wrong_calendar_occurrence");
 // Single, isolated rehearsal slot per calendar anchor. No live wallet, relationship, or player data.
 const key="hg_civi_population_culture_rehearsal_v1:"+anchor;
 let raw,stored=null;
 try{raw=storage.getItem(key);}catch(e){return fail("storage_read_failed");}
 if(raw!==null){
   try{stored=JSON.parse(raw);}catch(e){return fail("corrupt_state");}
   if(!stored||stored.schema!=="civication_culture_rehearsal_v1"||stored.anchor!==anchor||stored.mode!=="fictional_test_only"||!stored.execution||stored.execution.mode!=="fictional_test_only"||stored.execution.persist!==false||stored.execution.player_required!==false||stored.execution.charge_player!==false||stored.execution.send_invitation!==false||stored.execution.contact_allowed!==false||stored.execution.visible_on_map!==false||stored.execution.candidate_id!==selection.candidate_id||stored.execution.occurrence_id!==selection.occurrence_id||stored.execution.event_id!==selection.event_id||stored.execution.place_id!==selection.place_id||stored.execution.key!==JSON.stringify([selection.candidate_id,selection.occurrence_id,selection.event_id])||!Array.isArray(stored.execution.completed_event_ids)||JSON.stringify(stored.execution.completed_event_ids)!==JSON.stringify(stored.execution.status==="completed"?[selection.event_id]:[]))return fail("corrupt_or_other_rehearsal");
 }
 const previous=stored?.execution??null;
 const next=execution.advance({selection,authorization,previous,clockMinute,cancelled});
 if(!next)return fail("transition_rejected");
 const record={schema:"civication_culture_rehearsal_v1",anchor,mode:"fictional_test_only",execution:next};
 const serialized=JSON.stringify(record);
 if(raw!==serialized){
   try{if(storage.getItem(key)!==raw)return fail("storage_changed");storage.setItem(key,serialized);if(storage.getItem(key)!==serialized)return fail("storage_verification_failed");}catch(e){return fail("storage_write_failed");}
 }
 return Object.freeze({ok:true,mode:"fictional_test_only",stored_locally:true,record:Object.freeze({...next,completed_event_ids:Object.freeze([...next.completed_event_ids])}),live_activation:false,charge_player:false,send_invitation:false});
}
return Object.freeze({tick:input=>tick(input,execution)});
});
