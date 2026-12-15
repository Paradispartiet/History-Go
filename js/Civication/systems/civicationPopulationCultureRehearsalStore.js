// Isolated local rehearsal storage, never the live Civication wallet or relationships.
(function(scope,factory){if(typeof module!=="undefined"&&module.exports)module.exports=factory(require("./civicationPopulationCultureExecution.js"));else if(scope)scope.CivicationPopulationCultureRehearsalStore=factory(scope.CivicationPopulationCultureExecution);})(typeof window!=="undefined"?window:null,function(execution){
"use strict";
/** @param {{calendar?: any, storage?: any, selection?: any, authorization?: any, cancelled?: boolean}} [input] @param {any} [execution] */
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
/** @param {any} input @param {any} execution */
function tickCharacter(input,execution){
 const fail=reason=>Object.freeze({ok:false,reason});
 const {calendar,storage,selection,authorization,cancelled=false}=input||{};
 const amount=n=>Number.isSafeInteger(n)&&n>=0;
 if(typeof calendar?.getClock!=="function"||typeof calendar?.getGameDate!=="function"||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function"||typeof execution?.advance!=="function"||authorization?.mode!=="fictional_test_only"||authorization.approved!==true||!amount(authorization.budget_ore)||typeof selection?.candidate_id!=="string"||!/^candidate_[a-zA-Z0-9_]+$/.test(selection.candidate_id)||authorization.candidate_id!==selection.candidate_id||authorization.occurrence_id!==selection.occurrence_id||authorization.event_id!==selection.event_id||typeof cancelled!=="boolean")return fail("not_ready");
 let clock,anchor;
 try{clock=calendar.getClock();anchor=calendar.getGameDate(1);}catch(e){return fail("clock_unavailable");}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(anchor||"")||clock?.startDateISO!==anchor||!amount(clock.dayIndex)||clock.dayIndex<1||clock.dayIndex>365000||!amount(clock.currentMinutes)||clock.currentMinutes>=1440)return fail("invalid_clock");
 const now=(clock.dayIndex-1)*1440+clock.currentMinutes;
 const validOccurrence=s=>s?.candidate_id===selection.candidate_id&&typeof s.routine_id==="string"&&s.routine_id.startsWith(s.candidate_id+":")&&amount(s.start_absolute_minute)&&s.occurrence_id===`population:${anchor}:${Math.floor(s.start_absolute_minute/1440)+1}:${s.routine_id}`;
 if(!validOccurrence(selection))return fail("wrong_calendar_occurrence");
 const key="hg_civi_population_culture_character_rehearsal_v2:"+anchor+":"+selection.candidate_id;
 let raw,ledger;
 try{raw=storage.getItem(key);ledger=raw===null?{schema:"civication_culture_character_rehearsal_v2",anchor,candidate_id:selection.candidate_id,budget_ore:authorization.budget_ore,entries:[]}:JSON.parse(raw);}catch(e){return fail("storage_read_or_parse_failed");}
 if(!ledger||ledger.schema!=="civication_culture_character_rehearsal_v2"||ledger.anchor!==anchor||ledger.candidate_id!==selection.candidate_id||ledger.budget_ore!==authorization.budget_ore||!Array.isArray(ledger.entries)||ledger.entries.length>1000)return fail("invalid_ledger_or_budget_change");
 let remaining=ledger.budget_ore,lastMinute=-1,match=-1;
 const occurrences=new Set(),events=new Set(),completed=[];
 const makeAuth=(s,budget)=>({mode:"fictional_test_only",approved:true,candidate_id:s.candidate_id,occurrence_id:s.occurrence_id,event_id:s.event_id,budget_ore:budget});
 const closed=r=>r.status==="completed"||r.status==="cancelled";
 for(const [i,item] of ledger.entries.entries()){
   const s=item?.selection,r=item?.record;
   if(!validOccurrence(s)||!r||r.candidate_id!==s.candidate_id||r.occurrence_id!==s.occurrence_id||r.event_id!==s.event_id||r.place_id!==s.place_id||r.key!==JSON.stringify([s.candidate_id,s.occurrence_id,s.event_id])||r.mode!=="fictional_test_only"||["persist","player_required","charge_player","send_invitation","contact_allowed","visible_on_map"].some(k=>r[k]!==false)||!amount(r.last_minute)||r.last_minute<lastMinute||r.last_minute>now||!amount(r.charged_ore)||r.charged_ore>remaining||r.remaining_ore!==remaining-r.charged_ore||JSON.stringify(r.completed_event_ids)!==JSON.stringify(r.status==="completed"?[s.event_id]:[])||occurrences.has(s.occurrence_id)||events.has(s.event_id)||(!closed(r)&&i!==ledger.entries.length-1))return fail("invalid_history_or_clock_rewind");
   const checked=execution.advance({selection:s,authorization:makeAuth(s,remaining),previous:r,clockMinute:r.last_minute});
   if(!checked||checked.signature!==r.signature||checked.status!==r.status||checked.charged_ore!==r.charged_ore)return fail("invalid_history_transition");
   if(s.occurrence_id===selection.occurrence_id)match=i;
   occurrences.add(s.occurrence_id);events.add(s.event_id);remaining=r.remaining_ore;lastMinute=r.last_minute;
   if(r.status==="completed")completed.push(s.event_id);
 }
 if(match>=0&&match!==ledger.entries.length-1){
   if(input.readHistorical!==true)return fail("historical_occurrence_closed");
   const entry=ledger.entries[match],record=entry.record;
   if(JSON.stringify(entry.selection)!==JSON.stringify(selection)||!closed(record))return fail("selection_changed");
   // Read-only snapshot of the completed occurrence, not the current balance.
   const history=ledger.entries.slice(0,match+1).filter(x=>x.record.status==="completed").map(x=>x.record.event_id);
   return Object.freeze({ok:true,mode:"fictional_test_only",candidate_id:selection.candidate_id,remaining_ore:record.remaining_ore,completed_event_ids:Object.freeze(history),record:Object.freeze({...record,completed_event_ids:Object.freeze([...record.completed_event_ids])}),historical:true,live_activation:false,charge_player:false,send_invitation:false});
 }
 const existing=match>=0?ledger.entries[match]:null;
 if(!existing&&(events.has(selection.event_id)||ledger.entries.length>=1000||ledger.entries.some(x=>!closed(x.record))))return fail("duplicate_event_or_unfinished_activity");
 if(existing&&JSON.stringify(existing.selection)!==JSON.stringify(selection))return fail("selection_changed");
 const available=remaining+(existing?.record.charged_ore??0);
 const next=execution.advance({selection,authorization:makeAuth(selection,available),previous:existing?.record??null,clockMinute:now,cancelled});
 if(!next)return fail("transition_rejected");
 const entries=existing?ledger.entries.map((x,i)=>i===match?{selection,record:next}:x):[...ledger.entries,{selection,record:next}];
 const serialized=JSON.stringify({...ledger,entries});
 if(raw!==serialized){try{if(storage.getItem(key)!==raw)return fail("storage_changed");storage.setItem(key,serialized);if(storage.getItem(key)!==serialized)return fail("storage_verification_failed");}catch(e){return fail("storage_write_failed");}}
 if(next.status==="completed"&&!completed.includes(next.event_id))completed.push(next.event_id);
 return Object.freeze({ok:true,mode:"fictional_test_only",candidate_id:selection.candidate_id,remaining_ore:next.remaining_ore,completed_event_ids:Object.freeze(completed),record:Object.freeze({...next,completed_event_ids:Object.freeze([...next.completed_event_ids])}),live_activation:false,charge_player:false,send_invitation:false});
}
return Object.freeze({tick:input=>tick(input,execution),tickCharacter:input=>tickCharacter(input,execution)});
});
