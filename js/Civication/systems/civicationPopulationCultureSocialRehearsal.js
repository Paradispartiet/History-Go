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
return Object.freeze({converse});
});
