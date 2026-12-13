// Generic read-only NPC pair network. Replays completed fictional interactions using the existing relationship engine.
(function(w,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(w)w.CivicationPopulationSocialNetwork=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
/** @param {any} input */
function project(input){
 const {engine,population,interactions,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,relations:[],live_activation:false,player_relationship_changed:false});
 const valid=x=>typeof x==="string"&&x.trim().length>0;
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||clockMinute<0||!Array.isArray(population)||!Array.isArray(interactions)||typeof engine?.updateRelationshipFromSocialResponse!=="function"||typeof engine?.buildRelationshipSummary!=="function")return fail("not_ready");
 const profiles=new Map();
 for(const p of population){if(!valid(p?.candidate_id)||!valid(p?.name)||profiles.has(p.candidate_id))return fail("invalid_population");profiles.set(p.candidate_id,p);}
 const ids=new Set(),pairs=new Map(),busy=new Map();
 const ordered=[...interactions].sort((a,b)=>(a?.start_minute??0)-(b?.start_minute??0)||String(a?.id).localeCompare(String(b?.id)));
 for(const e of ordered){
  if(!e||!valid(e.id)||ids.has(e.id)||e.mode!=="fictional_test_only"||e.completed!==true||!Array.isArray(e.members)||e.members.length!==2||new Set(e.members).size!==2||!e.members.every(id=>profiles.has(id))||!Number.isSafeInteger(e.start_minute)||!Number.isSafeInteger(e.end_minute)||e.start_minute<0||e.end_minute<=e.start_minute||e.end_minute>clockMinute||!valid(e.location_id)||!valid(e.topic)||!["reply","ignore","decline"].includes(e.response)||e.initiator_id===e.respondent_id||!e.members.includes(e.initiator_id)||!e.members.includes(e.respondent_id)||e.availability_reviewed!==true||e.player_required!==false)return fail("invalid_interaction");
  ids.add(e.id);
  if(e.members.some(id=>(busy.get(id)??-1)>e.start_minute))return fail("overlapping_interaction");
  for(const id of e.members)busy.set(id,e.end_minute);
  const members=[...e.members].sort(),key=JSON.stringify(members),friendId="npc-pair:"+key;
  const previous=pairs.get(key);
  // A response is attributed to the pair; passive coattendance never enters this journal.
  const message={id:e.id,friendId,actionId:"approach",phase:"social",locationId:e.location_id};
  const response={messageId:e.id,friendId,actionId:"approach",responseId:e.response,phase:"social",locationId:e.location_id};
  const relationship=engine.updateRelationshipFromSocialResponse(message,response,previous?.relationship??{friendId,relationshipLevel:0,trust:0,familiarity:0,socialHistory:[]});
  pairs.set(key,{members,relationship,topics:[...new Set([...(previous?.topics??[]),e.topic])],last_interaction_minute:e.end_minute});
 }
 const relations=[...pairs.values()].map(x=>{const s=engine.buildRelationshipSummary(x.relationship);return {members:x.members.map(id=>({candidate_id:id,name:profiles.get(id).name})),stage:s.relationshipStage,stageLabel:s.stageLabel,relationshipLevel:s.relationshipLevel,trust:s.trust,historyCount:s.historyCount,topics:x.topics,last_interaction_minute:x.last_interaction_minute,initiative_eligible:s.relationshipLevel>=2&&s.availabilityModifier!=="distant",live_activation:false};});
 relations.sort((a,b)=>a.members[0].candidate_id.localeCompare(b.members[0].candidate_id)||a.members[1].candidate_id.localeCompare(b.members[1].candidate_id));
 return {ok:true,relations,interaction_count:ids.size,live_activation:false,player_relationship_changed:false,send_invitation:false,persist:false};
}
/** @param {any} input */
function opportunities(input){
 const {source,population,enabled}=input||{};
 const fail=()=>({ok:false,opportunities:[],profile_count:0,live_activation:false});
 if(enabled!==true||!Array.isArray(source?.batches)||!Array.isArray(population))return fail();
 const profiles=source.batches.flatMap(b=>Array.isArray(b?.people)?b.people:[]);
 const map=new Map();
 for(const p of profiles){if(typeof p?.candidate_id!=="string"||map.has(p.candidate_id)||!Array.isArray(p.interests)||!Array.isArray(p.weekly_routine))return fail();map.set(p.candidate_id,p);}
 const runtime=new Set();
 for(const p of population){if(!map.has(p?.candidate_id)||runtime.has(p.candidate_id))return fail();runtime.add(p.candidate_id);}
 const sorted=profiles.filter(p=>runtime.has(p.candidate_id)).sort((a,b)=>a.candidate_id.localeCompare(b.candidate_id)),out=[];
 for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){
  const a=sorted[i],b=sorted[j];
  const common=[...new Set(a.interests.filter(x=>typeof x==="string"&&x.trim()&&b.interests.includes(x)))].sort();
  if(!common.length)continue;
  const sharedRoutineCategories=[...new Set(a.weekly_routine.map(r=>r.location_category_id).filter(c=>typeof c==="string"&&b.weekly_routine.some(r=>r.location_category_id===c)))].sort();
  out.push({members:[{candidate_id:a.candidate_id,name:a.name},{candidate_id:b.candidate_id,name:b.name}],common_interests:common,shared_routine_categories:sharedRoutineCategories,status:"review_only",relationship_confirmed:false,availability_confirmed:false,contact_allowed:false,send_invitation:false,live_activation:false});
 }
 return {ok:true,opportunities:out,profile_count:sorted.length,live_activation:false,player_relationship_changed:false};
}
/** @param {any} input @param {Function} project */
function replayRehearsal(input,project){
 const {engine,population,clockMinute,enabled,conversation,followup,secondConversation}=input||{};
 const fail=()=>({ok:false,relations:[],live_activation:false,player_relationship_changed:false});
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||typeof project!=="function")return fail();
 const ids=["candidate_health_b04_006","candidate_culture_b06_017"],interactions=[];
 const add=(result,level,start,id,topic,location,initiator)=>{
  if(!result?.ok||result.relationshipLevel!==level||result.historyCount!==level||result.live_activation!==false||result.player_relationship_changed!==false||clockMinute<start)return false;
  interactions.push({id,members:ids.slice(),mode:"fictional_test_only",initiator_id:ids[initiator],respondent_id:ids[1-initiator],start_minute:start-1,end_minute:start,location_id:location,topic,response:"reply",completed:true,availability_reviewed:true,player_required:false});
  return true;
 };
 if(conversation?.ok&&!add(conversation,1,5618,"fixture_maja_camilla_film_conversation_20261216","film","place:cinemateket_oslo",0))return fail();
 if(followup?.ok&&(!interactions.length||!add(followup,2,6840,"fixture_maja_camilla_followup_20261217","filmklubb","channel:fictional_phone",1)))return fail();
 if(secondConversation?.ok&&(interactions.length!==2||!add(secondConversation,3,15660,"fixture_maja_camilla_second_film_conversation_20261223","filmklubb","place:cinemateket_oslo",0)))return fail();
 return project({engine,population,clockMinute,enabled,interactions});
}
return Object.freeze({project,opportunities,replayRehearsal:input=>replayRehearsal(input,project)});
});
