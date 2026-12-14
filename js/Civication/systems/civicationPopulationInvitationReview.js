// Read-only staging projection and response intent validation. No mailbox, calendar, payment or relationship writes.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationInvitationReview=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const DAY=1440;
const isText=x=>typeof x==="string"&&x.trim().length>0;
const isMinute=x=>Number.isSafeInteger(x)&&x>=0;
const KINDS=new Set(["park_walk","park_training","library_shared_read","restaurant_visit"]);
const fmt=n=>String(Math.floor(n%DAY/60)).padStart(2,"0")+"."+String(n%60).padStart(2,"0");
function valid(o){
 return o?.status==="review_only"&&o.runtime_validation_required===true&&o.send_invitation===false&&o.charge_player===false&&isText(o.occurrence_id)&&o.offer_id==="population-offer:"+o.occurrence_id&&isText(o.candidate_id)&&o.friendId==="npc:"+o.candidate_id&&isText(o.name)&&isText(o.activity)&&isText(o.message)&&isText(o.activity_id)&&isText(o.place_id)&&KINDS.has(o.kind)&&isMinute(o.earliest_start_absolute_minute)&&isMinute(o.latest_start_absolute_minute)&&o.latest_start_absolute_minute>=o.earliest_start_absolute_minute&&Number.isInteger(o.duration_minutes)&&o.duration_minutes>0&&o.duration_minutes<=o.npc_duration_minutes&&isMinute(o.offered_absolute_minute)&&o.offered_absolute_minute<o.earliest_start_absolute_minute&&o.expires_absolute_minute===o.earliest_start_absolute_minute;
}
function view(offers,now,placeNames={}){
 if(!Array.isArray(offers)||!isMinute(now))return [];
 const counts=new Map();for(const o of offers)counts.set(o?.offer_id,(counts.get(o?.offer_id)||0)+1);
 return offers.filter(o=>valid(o)&&counts.get(o.offer_id)===1&&o.offered_absolute_minute<=now).map(o=>{
  const expired=now>=o.expires_absolute_minute;
  const options=expired?[]:[{id:"accept",label:"Takk ja"},{id:"decline",label:"Takk nei"},...(o.latest_start_absolute_minute>o.earliest_start_absolute_minute?[{id:"counter",label:"Foreslå et annet tidspunkt"}]:[])];
  return {id:o.offer_id,friendId:o.friendId,friendName:o.name,title:o.name+" inviterer deg",body:o.message,activity:o.activity,placeId:o.place_id,placeName:isText(placeNames[o.place_id])?placeNames[o.place_id]:null,dayIndex:Math.floor(o.earliest_start_absolute_minute/DAY)+1,startLabel:fmt(o.earliest_start_absolute_minute),endLabel:fmt(o.earliest_start_absolute_minute+o.duration_minutes),durationMinutes:o.duration_minutes,priceStatus:"unverified",status:expired?"expired_preview":"preview_only",options,interactive:false,productionMessage:false};
 }).sort((a,b)=>a.dayIndex-b.dayIndex||a.startLabel.localeCompare(b.startLabel)||a.id.localeCompare(b.id));
}
/** @param {{offer?: any, now?: any, choice?: any, proposedStart?: any, history?: any, validation?: any}} [options] */
function reviewResponse({offer,now,choice,proposedStart,history,validation}={}){
 const reject=reason=>({ok:false,reason,persisted:false,charged:false});
 if(!valid(offer)||!isMinute(now)||now<offer.offered_absolute_minute||!Array.isArray(history))return reject("invalid_offer");
 if(history.some(h=>h.offer_id===offer.offer_id))return reject("already_responded");
 if(now>=offer.expires_absolute_minute)return reject("expired");
 if(!["accept","decline","counter"].includes(choice))return reject("invalid_choice");
 const start=choice==="counter"?proposedStart:offer.earliest_start_absolute_minute;
 if(choice==="counter"&&(!isMinute(start)||start<=offer.earliest_start_absolute_minute||start>offer.latest_start_absolute_minute))return reject("outside_offered_window");
 if(choice!=="decline"){
  if(Math.floor(start/DAY)!==Math.floor((start+offer.duration_minutes-1)/DAY))return reject("cross_midnight_not_supported");
  if(!validation||validation.offer_id!==offer.offer_id||validation.activity_id!==offer.activity_id||validation.place_id!==offer.place_id||validation.start_absolute_minute!==start||validation.checked_absolute_minute!==now||validation.schedule_confirmed!==true||validation.access_confirmed!==true||validation.identity_confirmed!==true||validation.npc_available!==true||validation.player_available!==true||!Number.isInteger(validation.travel_minutes)||validation.travel_minutes<0||now+validation.travel_minutes>=start)return reject("runtime_revalidation_required");
 }
 // Explicit review intent only. Existing mail engine has no generic incoming/counter registration contract.
 return Object.freeze({ok:true,offer_id:offer.offer_id,occurrence_id:offer.occurrence_id,choice,status:choice==="counter"?"counter_review_requested":choice==="accept"?"accept_review_requested":"decline_review_requested",start_absolute_minute:choice==="decline"?null:start,end_absolute_minute:choice==="decline"?null:start+offer.duration_minutes,requires_canonical_mail_transition:true,appointment_created:false,persisted:false,charged:false});
}
return Object.freeze({view,reviewResponse});
});
