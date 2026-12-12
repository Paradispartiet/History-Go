// Free population activity completion using canonical calendar receipts. Pure validation; no direct storage, payment or relationship writes.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationActivityExecution=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const kinds={park_walk:"shared_walk",park_training:"shared_training",library_shared_read:"shared_reading"};
const durations={park_walk:30,park_training:30,library_shared_read:45};
function receiptId(a){return "population-completed:"+a.id;}
/** @param {{appointment?: any, clock?: any, confirmation?: any}} [options] */
function completionPatch({appointment:a,clock,confirmation:c}={}){
 const fail=reason=>({ok:false,reason});
 if(!a||a.status!=="confirmed"||!Object.prototype.hasOwnProperty.call(kinds,a.kind)||a.costMinor!==0||a.currency!=="NOK"||a.durationMinutes!==durations[a.kind]||a.endMinute-a.startMinute!==a.durationMinutes||a.start_absolute_minute!==(a.dayIndex-1)*1440+a.startMinute||a.end_absolute_minute!==(a.dayIndex-1)*1440+a.endMinute||a.startMinute<0||a.endMinute>=1440||a.id!=="population-appointment:"+a.occurrence_id)return fail("unsupported_appointment");
 if(!clock||clock.startDateISO!==a.calendar_anchor||clock.dayIndex!==a.dayIndex)return fail("wrong_day");
 const history=clock.leisureHistory??[];
 if(!Array.isArray(history))return fail("history_unavailable");
 const id=receiptId(a);
 if(history.some(r=>r.id===id||r.populationAppointmentId===a.id)||clock.dailyFlags?.[id])return fail("already_completed");
 if(clock.currentMinutes!==a.startMinute)return fail("not_start_time");
 if(!c||c.appointment_id!==a.id||c.activity_id!==a.activity_id||c.friend_id!==a.friendId||c.place_id!==a.place_id||c.checked_absolute_minute!==a.start_absolute_minute||c.player_present!==true||c.npc_present!==true||c.access_confirmed!==true||c.identity_confirmed!==true||c.activity_available!==true||c.schedule_clear!==true||c.travel_in_progress!==false||c.price_verified!==true||c.cost_minor!==0||c.currency!=="NOK"||!["lunch","afternoon","evening"].includes(c.phase)||clock.phase!==c.phase)return fail("execution_confirmation_required");
 if(history.some(r=>r.dayIndex===a.dayIndex&&r.startMinute<a.endMinute&&a.startMinute<r.endMinute))return fail("activity_overlap");
 if(a.kind==="park_training"&&history.some(r=>r.dayIndex===a.dayIndex&&(r.kind==="shared_training"||String(r.kind).startsWith("training_"))))return fail("training_already_completed");
 const receipt=Object.freeze({id,dayIndex:a.dayIndex,kind:kinds[a.kind],mailId:a.id,populationAppointmentId:a.id,occurrenceId:a.occurrence_id,activityId:a.activity_id,friendId:a.friendId,friendName:a.friendName,placeId:a.place_id,placeName:typeof c.place_name==="string"&&c.place_name.trim()?c.place_name:a.place_id,phase:c.phase,startMinute:a.startMinute,endMinute:a.endMinute,costNok:0,calendarAnchor:a.calendar_anchor});
 return {ok:true,receipt,patch:{currentMinutes:a.endMinute,leisureHistory:[...history,receipt],dailyFlags:{...(clock.dailyFlags||{}),[id]:{day:a.dayIndex,kind:receipt.kind,placeId:a.place_id,startMinute:a.startMinute,endMinute:a.endMinute}}}};
}
function completedReceipt(a,clock){
 if(!a||!Array.isArray(clock?.leisureHistory)||clock.startDateISO!==a.calendar_anchor)return null;
 return clock.leisureHistory.find(r=>r.id===receiptId(a)&&r.populationAppointmentId===a.id&&r.occurrenceId===a.occurrence_id&&r.activityId===a.activity_id&&r.calendarAnchor===a.calendar_anchor&&r.dayIndex===a.dayIndex&&r.kind===kinds[a.kind]&&r.friendId===a.friendId&&r.placeId===a.place_id&&r.startMinute===a.startMinute&&r.endMinute===a.endMinute&&r.costNok===0)??null;
}
return Object.freeze({completionPatch,completedReceipt});
});
