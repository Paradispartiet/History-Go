// Calendar projection and strict free-activity confirmation contract. No storage or time advance.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationAppointments=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const DAY=1440;
function absoluteMinute(clock){
 if(!Number.isSafeInteger(clock?.dayIndex)||clock.dayIndex<1||clock.dayIndex>365000||!Number.isInteger(clock.currentMinutes)||clock.currentMinutes<0||clock.currentMinutes>=DAY)return null;
 return (clock.dayIndex-1)*DAY+clock.currentMinutes;
}
/** @param {{row?: any, clock?: any, confirmation?: any, commitments?: any}} [options] */
function appointmentForReview({row,clock,confirmation,commitments}={}){
 const fail=reason=>({ok:false,reason});
 const p=row?.event?.populationReview,o=p?.offerSnapshot,now=absoluteMinute(clock);
 if(row?.event?.source_type!=="civication_population_invitation_review"||row.deleted||row.archived||!row.resolved||!["accept_review_requested","counter_review_requested"].includes(p?.status)||!o||p.offerId!==o.offer_id||p.occurrenceId!==o.occurrence_id||row.event.friendId!==o.friendId||p.placeId!==o.place_id)return fail("not_reviewed");
 if(now===null||typeof clock.startDateISO!=="string"||!o.occurrence_id.startsWith("population:"+clock.startDateISO+":"))return fail("calendar_mismatch");
 const start=p.startAbsoluteMinute,end=p.endAbsoluteMinute;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<=now||start<o.earliest_start_absolute_minute||start>o.latest_start_absolute_minute||end-start!==o.duration_minutes||Math.floor(start/DAY)!==Math.floor((end-1)/DAY))return fail("invalid_time");
 if(!confirmation||confirmation.offer_id!==o.offer_id||confirmation.occurrence_id!==o.occurrence_id||confirmation.activity_id!==o.activity_id||confirmation.place_id!==o.place_id||confirmation.start_absolute_minute!==start||confirmation.end_absolute_minute!==end||confirmation.checked_absolute_minute!==now||confirmation.npc_confirmed!==true||confirmation.identity_confirmed!==true||confirmation.access_confirmed!==true||confirmation.player_available!==true||confirmation.schedule_confirmed!==true||!Number.isInteger(confirmation.travel_minutes)||confirmation.travel_minutes<0||now+confirmation.travel_minutes>=start)return fail("confirmation_required");
 // Paid or unknown-price activities cannot use this initial free-activity pilot.
 if(confirmation.cost_minor!==0||confirmation.currency!=="NOK"||confirmation.price_verified!==true||o.kind==="restaurant_visit")return fail("cost_unverified_or_unsupported");
 if(!Array.isArray(commitments)||commitments.some(x=>!Number.isSafeInteger(x.start_absolute_minute)||!Number.isSafeInteger(x.end_absolute_minute)||x.end_absolute_minute<=x.start_absolute_minute))return fail("commitments_unavailable");
 if(commitments.some(x=>x.start_absolute_minute<end&&start<x.end_absolute_minute))return fail("schedule_conflict");
 return {ok:true,appointment:Object.freeze({id:"population-appointment:"+o.occurrence_id,offer_id:o.offer_id,occurrence_id:o.occurrence_id,friendId:o.friendId,friendName:o.name,kind:o.kind,activity:o.activity,activity_id:o.activity_id,place_id:o.place_id,calendar_anchor:clock.startDateISO,dayIndex:Math.floor(start/DAY)+1,startMinute:start%DAY,endMinute:end-Math.floor(start/DAY)*DAY,start_absolute_minute:start,end_absolute_minute:end,durationMinutes:o.duration_minutes,costMinor:0,currency:"NOK",status:"confirmed",confirmed_absolute_minute:now,execution_supported:false})};
}
function project(appointments,clock){
 const now=absoluteMinute(clock);
 if(now===null||!Array.isArray(appointments))return [];
 return appointments.filter(a=>a.calendar_anchor===clock.startDateISO&&a.status==="confirmed"&&a.dayIndex===clock.dayIndex).map(a=>({...a,timeState:now<a.start_absolute_minute?"upcoming":now<a.end_absolute_minute?"in_window":"elapsed_unconfirmed",execution_supported:false})).sort((a,b)=>a.startMinute-b.startMinute||a.id.localeCompare(b.id));
}
return Object.freeze({absoluteMinute,appointmentForReview,project});
});
