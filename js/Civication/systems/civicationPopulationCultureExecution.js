// Pure fictional execution rehearsal, no live activation or storage. All amounts are NPC budget in integer ore.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationCultureExecution=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
/** @param {{selection?: any, authorization?: any, previous?: any, clockMinute?: number, cancelled?: boolean}} input */
function advance(input){
 const {selection,authorization,previous=null,clockMinute,cancelled=false}=input||{};
 const text=x=>typeof x==="string"&&x.length>0;
 const minute=x=>Number.isSafeInteger(x)&&x>=0;
 const ore=x=>Number.isSafeInteger(x)&&x>=0;
 if(!selection||!authorization||!minute(clockMinute)||typeof cancelled!=="boolean")return null;
 const {candidate_id,occurrence_id,event_id,place_id,travel_start_absolute_minute:depart,start_absolute_minute:start,end_absolute_minute:end,travel_end_absolute_minute:home}=selection;
 if(![candidate_id,occurrence_id,event_id,place_id].every(text)||![depart,start,end,home].every(minute)||depart>start||start>=end||end>home||selection.selection_status!=="review_only"||selection.player_required!==false||selection.charge_player!==false||selection.send_invitation!==false||selection.persist!==false)return null;
 const total=Math.round(selection.estimated_total_nok*100);
 if(!ore(total)||Math.abs(total/100-selection.estimated_total_nok)>1e-8)return null;
 if(authorization.mode!=="fictional_test_only"||authorization.approved!==true||authorization.candidate_id!==candidate_id||authorization.occurrence_id!==occurrence_id||authorization.event_id!==event_id||!ore(authorization.budget_ore)||total>authorization.budget_ore)return null;
 const key=JSON.stringify([candidate_id,occurrence_id,event_id]);
 const signature=JSON.stringify([key,place_id,depart,start,end,home,total,authorization.budget_ore]);
 const phases=["scheduled","outbound","attending","returning","completed"];
 const phaseAt=t=>t<depart?"scheduled":t<start?"outbound":t<end?"attending":t<home?"returning":"completed";
 if(previous){
   if(previous.signature!==signature||!minute(previous.last_minute)||clockMinute<previous.last_minute||(!phases.includes(previous.status)&&previous.status!=="cancelled")||previous.charged_ore!==(previous.status==="scheduled"||previous.status==="cancelled"?0:total)||previous.remaining_ore!==authorization.budget_ore-previous.charged_ore||previous.status!=="cancelled"&&previous.status!==phaseAt(previous.last_minute))return null;
   if(previous.status==="cancelled"||previous.status==="completed")return previous;
 }else if(clockMinute>=depart)return null; // Require scheduling before departure; no retroactive spending.
 // Cancellation before departure is free. After departure, retain spent amount and stop.
 const stopped=cancelled&&clockMinute<depart;
 if(cancelled&&!stopped)return null; // Mid-trip cancellation/refunds not yet implemented.
 const status=stopped?"cancelled":phaseAt(clockMinute);
 const charged=status==="scheduled"||status==="cancelled"?0:total;
 const history=status==="completed"?[event_id]:[];
 return Object.freeze({signature,key,candidate_id,occurrence_id,event_id,place_id,status,last_minute:clockMinute,charged_ore:charged,remaining_ore:authorization.budget_ore-charged,completed_event_ids:Object.freeze(history),mode:"fictional_test_only",persist:false,player_required:false,charge_player:false,send_invitation:false,contact_allowed:false,visible_on_map:false});
}
return Object.freeze({advance});
});
