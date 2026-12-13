// Authored NPC-to-NPC conversation in the explicit culture rehearsal only. Existing relationship engine, separate storage.
(function(w,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(w)w.CivicationPopulationCultureSocialRehearsal=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
/** @param {any} input */
function converse(input){
 const {engine,storage,clockMinute,rows,enabled}=input||{};
 const unavailable=()=>({ok:false,live_activation:false,player_relationship_changed:false});
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||!Array.isArray(rows)||typeof engine?.updateRelationshipFromSocialResponse!=="function"||typeof engine?.buildRelationshipSummary!=="function"||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return unavailable();
 const ids=["candidate_health_b04_006","candidate_culture_b06_017"],eventId="fixture_maja_film_20261216",messageId="fixture_maja_camilla_film_conversation_20261216",friendId="npc-pair:"+ids.join(":"),key="hg_civi_population_culture_social_rehearsal_v1:2026-12-13";
 const script=[{speaker:"Maja Bektas",text:"Jeg likte hvordan filmen skifter mellom barnas perspektiv og de voksnes verden."},{speaker:"Camilla Bako",text:"Enig. Jeg la også merke til hvordan fargene og rommene forteller sin egen historie."}];
 const build=()=>{
  const message={id:messageId,friendId,actionId:"approach",phase:"evening",locationId:"place:cinemateket_oslo"};
  const reply={messageId,friendId,actionId:"approach",responseId:"reply",phase:"evening",locationId:message.locationId};
  const relationship=engine.updateRelationshipFromSocialResponse(message,reply,{friendId,relationshipLevel:0,trust:0,familiarity:0,socialHistory:[]});
  return {schema:"civication_culture_social_rehearsal_v1",mode:"fictional_test_only",eventId,messageId,ids,relationship,dialogue:script};
 };
 try{
  const raw=storage.getItem(key),expected=build(),serialized=JSON.stringify(expected);
  if(raw!==null&&raw!==serialized)return unavailable();
  if(clockMinute<5618)return unavailable();
  if(raw===null){
   // Ten-minute authored conversation window after the screening. No automatic
   // encounter merely from coattendance, no retrospective interaction after a missed window.
   if(clockMinute>=5628||ids.some(id=>rows.filter(r=>r.candidate_id===id&&r.event_id===eventId&&r.status==="returning"&&r.live_activation===false).length!==1))return unavailable();
   if(storage.getItem(key)!==null)return unavailable();
   storage.setItem(key,serialized);
   if(storage.getItem(key)!==serialized)return unavailable();
  }
  const summary=engine.buildRelationshipSummary(expected.relationship);
  return {ok:true,mode:"fictional_test_only",dialogue:script,stage:summary.relationshipStage,stageLabel:summary.stageLabel,relationshipLevel:summary.relationshipLevel,historyCount:summary.historyCount,live_activation:false,player_relationship_changed:false,send_invitation:false};
 }catch(e){return unavailable();}
}
/** @param {any} input @param {Function} firstConversation */
function followup(input,firstConversation){
 const {engine,storage,clockMinute,rows,enabled}=input||{};
 const unavailable=()=>({ok:false,live_activation:false,player_relationship_changed:false});
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||clockMinute<6840||!Array.isArray(rows)||typeof firstConversation!=="function")return unavailable();
 const ids=["candidate_health_b04_006","candidate_culture_b06_017"],eventId="fixture_maja_film_20261216",key="hg_civi_population_culture_social_followup_v1:2026-12-13",firstKey="hg_civi_population_culture_social_rehearsal_v1:2026-12-13",messageId="fixture_maja_camilla_followup_20261217";
 try{
  // First interaction must have been recorded in its own valid time window.
  const first=firstConversation(input);
  if(!first.ok||first.relationshipLevel!==1||first.historyCount!==1)return unavailable();
  const base=JSON.parse(storage.getItem(firstKey)).relationship;
  const message={id:messageId,friendId:base.friendId,actionId:"approach",phase:"evening",locationId:"channel:fictional_phone"};
  const reply={messageId,friendId:base.friendId,actionId:"approach",responseId:"reply",phase:"evening",locationId:message.locationId};
  const relationship=engine.updateRelationshipFromSocialResponse(message,reply,base);
  const dialogue=[{speaker:"Camilla Bako",text:"Jeg har tenkt på det du sa om barnas perspektiv i går."},{speaker:"Maja Bektas",text:"Det var fint å snakke om filmen etterpå. Jeg vil gjerne gjøre det igjen."}];
  const proposal={id:"fixture_camilla_maja_next_filmclub_20261223",from:"Camilla Bako",to:"Maja Bektas",text:"Skal vi finne en film å se sammen neste onsdag?",date:"2026-12-23",status:"awaiting_event_and_availability",event_id:null,booking:false,charge_player:false};
  const expected={schema:"civication_culture_social_followup_v1",mode:"fictional_test_only",messageId,relationship,dialogue,proposal};
  const raw=storage.getItem(key),serialized=JSON.stringify(expected);
  if(raw!==null&&raw!==serialized)return unavailable();
  if(raw===null){
   // Authored voluntary call, not a general simulation of actual private availability.
   if(clockMinute>=6850||ids.some(id=>rows.filter(r=>r.candidate_id===id&&r.event_id===eventId&&r.status==="completed"&&r.completed===1&&r.live_activation===false).length!==1))return unavailable();
   if(storage.getItem(key)!==null)return unavailable();
   storage.setItem(key,serialized);
   if(storage.getItem(key)!==serialized)return unavailable();
  }
  const summary=engine.buildRelationshipSummary(relationship);
  return {ok:true,mode:"fictional_test_only",dialogue,proposal,stage:summary.relationshipStage,stageLabel:summary.stageLabel,relationshipLevel:summary.relationshipLevel,historyCount:summary.historyCount,live_activation:false,player_relationship_changed:false,send_invitation:false};
 }catch(e){return unavailable();}
}
/** @param {any} input @param {Function} readFollowup */
function agreement(input,readFollowup){
 const {clockMinute,rows,storage,enabled,engine,choice,population,timeline}=input||{};
 const fail=reason=>({ok:false,reason,live_activation:false,booking:false,charge_player:false});
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||clockMinute<12600||!Array.isArray(rows)||!Array.isArray(population)||typeof timeline?.occurrences!=="function"||typeof choice?.choose!=="function"||typeof readFollowup!=="function")return fail("not_ready");
 const follow=readFollowup({clockMinute,rows,storage,enabled,engine});
 if(!follow.ok||follow.relationshipLevel<2||follow.proposal?.id!=="fixture_camilla_maja_next_filmclub_20261223")return fail("no_mutual_initiative");
 const ids=["candidate_health_b04_006","candidate_culture_b06_017"],key="hg_civi_population_culture_agreement_v1:2026-12-13";
 const candidates=ids.map(id=>population.find(p=>p.candidate_id===id));
 const members=ids.map(id=>rows.filter(r=>r.candidate_id===id&&r.status==="completed"&&r.event_id==="fixture_maja_film_20261216"&&r.completed===1&&r.live_activation===false));
 if(candidates.some(c=>!c)||members.some(m=>m.length!==1||!Number.isSafeInteger(m[0].remaining_ore)||m[0].remaining_ore<0))return fail("prior_activity_not_complete");
 // Fictional alternatives, NOT a listing of actual screenings or offers.
 const alternatives=[{event_id:"fixture_shared_film_premium_20261223",title:"Filmklubb – testvisning A",price:110,start:15540,end:15660},{event_id:"fixture_shared_film_budget_20261223",title:"Filmklubb – testvisning B",price:70,start:15540,end:15660}];
 try{
  const plans=alternatives.map(option=>{
   const selections=candidates.map((candidate,i)=>{
    const occurrences=timeline.occurrences([candidate],"2026-12-13",9,12);
    const occurrence=occurrences.find(o=>o.game_date==="2026-12-23"&&o.routine_id===candidate.candidate_id+":0"&&o.start_absolute_minute===15540&&o.activity===(i===0?"filmklubb":"filmvisning"));
    if(!occurrence)return null;
    const tag=i===0?"film":"filmvisning";
    const event={event_id:option.event_id,place_id:"cinemateket_oslo",title:option.title,start_absolute_minute:option.start,end_absolute_minute:option.end,status:"canonical_reviewed",source_verified:true,interest_match_confirmed:true,end_verified:true};
    const clearance={candidate_id:candidate.candidate_id,occurrence_id:occurrence.occurrence_id,event_id:event.event_id,flexibility_approved:true,private_constraints_cleared:true,work_and_care_cleared:true,access_confirmed:true,timeline_complete:true,travel_before_minutes:30,travel_after_minutes:30,available_from:15510,available_through:15690,budget_nok:members[i][0].remaining_ore/100,price_nok:option.price,travel_cost_nok:0,price_verified:true,travel_verified:true};
    return choice.choose({candidate,occurrence,options:[{event,clearance,tags_reviewed:true,interest_tags:[tag]}],timeline:occurrences,clockMinute:12600,preferences:{candidate_id:candidate.candidate_id,reviewed:true,interests:[{tag,weight:90}]},history:{candidate_id:candidate.candidate_id,complete:true,completed_event_ids:["fixture_maja_film_20261216"]}});
   });
   return {option,selections};
  }).filter(p=>p.selections.every(Boolean)).sort((a,b)=>a.option.price-b.option.price||a.option.event_id.localeCompare(b.option.event_id));
  if(!plans.length)return fail("no_mutually_affordable_activity");
  const selected=plans[0],record={schema:"civication_culture_agreement_v1",mode:"fictional_test_only",proposal_id:follow.proposal.id,event_id:selected.option.event_id,title:selected.option.title,place_id:"cinemateket_oslo",date:"2026-12-23",start_absolute_minute:selected.option.start,end_absolute_minute:selected.option.end,members:ids.map((id,i)=>({candidate_id:id,name:candidates[i].name,balance_ore:members[i][0].remaining_ore,planned_cost_ore:selected.option.price*100})),status:"mutually_agreed_simulation",booking:false,charged:false,charge_player:false,live_activation:false};
  const raw=storage.getItem(key),serialized=JSON.stringify(record);
  if(raw!==null&&raw!==serialized)return fail("agreement_changed_or_corrupt");
  if(raw===null){
   if(clockMinute>=15510)return fail("decision_window_closed");
   if(storage.getItem(key)!==null)return fail("storage_changed");
   storage.setItem(key,serialized);
   if(storage.getItem(key)!==serialized)return fail("storage_verification_failed");
  }
  return {ok:true,...record};
 }catch(e){return fail("agreement_unavailable");}
}
/** @param {any} input @param {Function} readAgreement */
function secondConversation(input,readAgreement){
 const {clockMinute,storage,engine,secondActivity,enabled}=input||{};
 const fail=()=>({ok:false,live_activation:false,player_relationship_changed:false});
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||clockMinute<15660||!Array.isArray(secondActivity)||typeof readAgreement!=="function")return fail();
 try{
  const agreement=readAgreement(input);
  if(!agreement.ok)return fail();
  const key="hg_civi_population_culture_second_conversation_v1:2026-12-13";
  const base=JSON.parse(storage.getItem("hg_civi_population_culture_social_followup_v1:2026-12-13")).relationship;
  const messageId="fixture_maja_camilla_second_film_conversation_20261223";
  const message={id:messageId,friendId:base.friendId,actionId:"approach",phase:"evening",locationId:"place:cinemateket_oslo"};
  const reply={messageId,friendId:base.friendId,actionId:"approach",responseId:"reply",phase:"evening",locationId:message.locationId};
  const relationship=engine.updateRelationshipFromSocialResponse(message,reply,base);
  const dialogue=[{speaker:"Maja Bektas",text:"Så hyggelig at vi fikk til en ny filmkveld."},{speaker:"Camilla Bako",text:"Ja, og fint at vi fant en visning begge hadde råd til."}];
  const record={schema:"civication_culture_second_conversation_v1",mode:"fictional_test_only",event_id:agreement.event_id,relationship,dialogue};
  const raw=storage.getItem(key),serialized=JSON.stringify(record);
  if(raw!==null&&raw!==serialized)return fail();
  if(raw===null){
   if(clockMinute>=15670||agreement.members.some(m=>secondActivity.filter(r=>r.candidate_id===m.candidate_id&&r.event_id===agreement.event_id&&r.status==="returning"&&r.charged_ore===m.planned_cost_ore&&r.remaining_ore===m.balance_ore-m.planned_cost_ore&&r.live_activation===false).length!==1))return fail();
   if(storage.getItem(key)!==null)return fail();
   storage.setItem(key,serialized);
   if(storage.getItem(key)!==serialized)return fail();
  }
  const s=engine.buildRelationshipSummary(relationship);
  return {ok:true,dialogue,stage:s.relationshipStage,stageLabel:s.stageLabel,relationshipLevel:s.relationshipLevel,historyCount:s.historyCount,live_activation:false,player_relationship_changed:false,send_invitation:false};
 }catch(e){return fail();}
}
const readAgreement=input=>agreement(input,x=>followup(x,converse));
return Object.freeze({converse,followup:input=>followup(input,converse),agreement:readAgreement,secondConversation:input=>secondConversation(input,readAgreement)});
});
