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
 return {ok:true,relations,interaction_count:ids.size,memory_events:ordered.map(e=>({id:e.id,members:e.members.slice().sort(),initiator_id:e.initiator_id,respondent_id:e.respondent_id,minute:e.end_minute,topic:e.topic,location_id:e.location_id,response:e.response})),live_activation:false,player_relationship_changed:false,send_invitation:false,persist:false};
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
 const {engine,population,clockMinute,enabled,conversation,followup,secondConversation,garden,additionalInteractions=[]}=input||{};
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
 if(garden)interactions.push(garden);
 if(!Array.isArray(additionalInteractions))return fail();
 interactions.push(...additionalInteractions);
 return project({engine,population,clockMinute,enabled,interactions});
}
/** @param {any} input @param {Function} discover */
function planMeetings(input,discover){
 const {source,population,proposals,timeline,anchor,fromDay,throughDay,enabled}=input||{};
 const fail=reason=>({ok:false,reason,pairs:[],windows:[],live_activation:false});
 if(enabled!==true||typeof discover!=="function"||typeof timeline?.occurrences!=="function"||proposals?.schema!=="civication_population_place_proposals_v1"||!Array.isArray(proposals.rows)||!Array.isArray(proposals.places)||!Number.isSafeInteger(fromDay)||!Number.isSafeInteger(throughDay)||fromDay<1||throughDay<fromDay||throughDay-fromDay>6)return fail("not_ready");
 const links=discover({source,population,enabled});
 if(!links.ok)return fail("invalid_profiles");
 try{
  const places=new Set(proposals.places.map(p=>p.place)),bindings=new Map();
  if(places.size!==proposals.places.length)return fail("duplicate_place");
  for(const r of proposals.rows){
   if(typeof r?.routine_id!=="string"||bindings.has(r.routine_id)||!Array.isArray(r.place_options)||!Array.isArray(r.confirmed_occurrences)||r.confirmed_occurrences.length!==0||r.place_options.some(id=>!places.has(id)))return fail("invalid_proposals");
   bindings.set(r.routine_id,r);
  }
  const occurrences=timeline.occurrences(population,anchor,fromDay,throughDay),byPerson=new Map();
  for(const o of occurrences){if(!byPerson.has(o.candidate_id))byPerson.set(o.candidate_id,[]);byPerson.get(o.candidate_id).push(o);}
  const pairs=[],windows=[];
  for(const link of links.opportunities){
   const ids=link.members.map(m=>m.candidate_id),left=byPerson.get(ids[0])||[],right=byPerson.get(ids[1])||[];
   let sameCategory=false,sameVenue=false,overlap=false;
   const local=[];
   for(const x of left)for(const y of right){
    if(x.location_category_id!==y.location_category_id||x.game_date!==y.game_date)continue;
    sameCategory=true;
    const a=bindings.get(x.routine_id),b=bindings.get(y.routine_id);
    if(!a||!b||a.candidate_id!==x.candidate_id||b.candidate_id!==y.candidate_id||a.activity!==x.activity||b.activity!==y.activity||a.location_category_id!==x.location_category_id||b.location_category_id!==y.location_category_id||a.status!=="place_proposed"||b.status!=="place_proposed")continue;
    const common=[...new Set(a.place_options.filter(id=>b.place_options.includes(id)))].sort();
    if(!common.length)continue;
    sameVenue=true;
    const start=Math.max(x.start_absolute_minute,y.start_absolute_minute),end=Math.min(x.end_absolute_minute,y.end_absolute_minute);
    if(end-start<10)continue;
    overlap=true;
    for(const place_id of common)local.push({members:link.members,common_interests:link.common_interests,place_id,game_date:x.game_date,occurrence_ids:[x.occurrence_id,y.occurrence_id],start_absolute_minute:start,end_absolute_minute:end,overlap_minutes:end-start,same_activity:x.activity===y.activity,status:"review_only",presence_confirmed:false,availability_confirmed:false,access_confirmed:false,relationship_change:false,send_invitation:false,live_activation:false});
   }
   const status=overlap?"overlap_at_proposed_venue":sameVenue?"same_venue_different_time":sameCategory?"same_day_category_no_common_venue":"no_same_day_category";
   pairs.push({members:link.members,common_interests:link.common_interests,status,window_count:local.length});
   windows.push(...local);
  }
  windows.sort((a,b)=>a.start_absolute_minute-b.start_absolute_minute||a.place_id.localeCompare(b.place_id)||a.occurrence_ids.join(":").localeCompare(b.occurrence_ids.join(":")));
  const counts={overlap_at_proposed_venue:0,same_venue_different_time:0,same_day_category_no_common_venue:0,no_same_day_category:0};
  for(const p of pairs)counts[p.status]++;
  return {ok:true,pairs,windows,counts,profile_count:links.profile_count,live_activation:false,relationship_change:false,send_invitation:false};
 }catch(e){return fail("planning_unavailable");}
}
/** @param {any} input */
const additionalArrivalFixtures=Object.freeze([
  {
    "members": [
      "candidate_health_b04_008",
      "candidate_public_b05_009"
    ],
    "date": "2026-12-15",
    "start": 3960,
    "place": "deichman_bjorvika",
    "arena": "deichman_bjorvika",
    "topic": "poesi",
    "id": "fixture_leila_sunniva_poetry_20261215",
    "key": "poetry",
    "private_review": "Fiktiv klarering: Leila har ingen ekstravakt; Sunniva har valgt å bruke dette avtalte rutinevinduet."
  },
  {
    "members": [
      "candidate_academic_b03_011",
      "candidate_health_b04_007"
    ],
    "date": "2026-12-19",
    "start": 9210,
    "place": "ostensjovannet",
    "arena": "ostensjovannet_fugletarn",
    "topic": "fuglekikking",
    "id": "fixture_samira_eirik_birds_20261219",
    "key": "birds",
    "private_review": "Fiktiv klarering: Eirik har ikke legevakt denne lørdagen; Samiras koravtale berøres ikke."
  },
  {
    "members": ["candidate_health_b04_008","candidate_public_b05_009"],
    "date": "2026-12-22",
    "start": 14040,
    "place": "deichman_bjorvika",
    "arena": "deichman_bjorvika",
    "topic": "poesi",
    "id": "fixture_leila_sunniva_poetry_20261222",
    "key": "poetry_followup",
    "requires": "fixture_leila_sunniva_poetry_20261215",
    "private_review": "Fiktiv klarering: Leila har ingen ekstravakt; Sunniva har valgt samme rutinevindu. Begge ønsker en kort samtale etter forrige møte."
  },
  {
    "members": ["candidate_academic_b03_011","candidate_health_b04_007"],
    "date": "2026-12-26",
    "start": 19290,
    "place": "ostensjovannet",
    "arena": "ostensjovannet_fugletarn",
    "topic": "fuglekikking",
    "id": "fixture_samira_eirik_birds_20261226",
    "key": "birds_followup",
    "requires": "fixture_samira_eirik_birds_20261219",
    "private_review": "Fiktiv klarering for denne datoen: Eirik har fri fra legevakt; Samira ønsker en kort samtale. Ingen påstand om faktisk adgang eller føre."
  }
]);
function reviewWindows(input){
 const {plan,population,meetingBindings,anchor,enabled}=input||{};
 const fail=()=>({ok:false,rows:[],eligible:[],live_activation:false});
 if(enabled!==true||!plan?.ok||!Array.isArray(plan.windows)||!Array.isArray(population)||!Array.isArray(meetingBindings)||typeof anchor!=="string")return fail();
 const rows=[];
 for(const w of plan.windows){
  const reason=[];
  const routines=w.occurrence_ids.map((id,i)=>{
   const prefix="population:"+anchor+":",member=w.members[i]?.candidate_id;
   if(typeof id!=="string"||!id.startsWith(prefix))return null;
   const tail=id.slice(prefix.length),split=tail.indexOf(":"),day=Number(tail.slice(0,split)),routineId=tail.slice(split+1);
   const person=population.find(p=>p.candidate_id===member),routine=person?.routines.find(r=>r.routine_id===routineId);
   const matches=meetingBindings.filter(b=>b.candidate_id===member&&b.routine_id===routineId&&b.activity===routine?.activity);
   return routine&&Number.isSafeInteger(day)&&day>=1?{day,routine,person,binding:matches.length===1?matches[0]:null}:null;
  });
  if(routines.length!==2||routines.some(r=>!r))return fail();
  if(routines.some(r=>!r.binding))reason.push("missing_pilot_binding");
  const arena=routines.every(r=>r.binding&&r.binding.meetingPlace===routines[0].binding?.meetingPlace)?routines[0].binding.meetingPlace:null;
  if(!arena)reason.push("concrete_meeting_area_unconfirmed");
  // Only the garden's existing low-threshold public arrival policy is approved for this first pair pilot.
  // Other venues retain their current player-facing rules and require separate NPC review.
  const extra=additionalArrivalFixtures.find(spec=>anchor==="2026-12-13"&&spec.date===w.game_date&&spec.place===w.place_id&&spec.arena===arena&&spec.start===w.start_absolute_minute&&spec.members.join("|")===w.members.map(m=>m.candidate_id).join("|")&&w.common_interests.includes(spec.topic));
  if(w.place_id!=="botanisk_hage"&&!extra)reason.push("venue_policy_review_required");
  if(extra){
   const starts=routines.map(r=>{const [h,m]=r.routine.start.split(":").map(Number);return h*60+m;});
   if(Math.min(...starts.map((start,i)=>start+Math.min(10,routines[i].routine.duration_minutes)))-Math.max(...starts)<5)reason.push("arrival_windows_do_not_overlap");
   if(extra.place==="deichman_bjorvika"&&routines.some((r,i)=>starts[i]<480||starts[i]+r.routine.duration_minutes>1320))reason.push("outside_simulated_hours");
   // Public library lobby / quiet bird hide only. The authored clearances above
   // are limited to these exact fictional occurrences, never general admission.
  }
  if(w.place_id==="furuset_aktivitetspark"&&![4,5,6,7,8,9,10].includes(Number(w.game_date.slice(5,7))))reason.push("outside_simulation_season");
  if(w.place_id==="salt_oslo")reason.push("venue_suspended");
  if(w.place_id==="botanisk_hage"){
   const close=[4,5,6,7,8,9].includes(Number(w.game_date.slice(5,7)))?1260:1020;
   const starts=routines.map(r=>{const [h,m]=r.routine.start.split(":").map(Number);return h*60+m;});
   if(routines.some((r,i)=>starts[i]<420||starts[i]+r.routine.duration_minutes>close))reason.push("outside_simulated_hours");
   if(routines.some(r=>r.person.candidate_id==="candidate_private_b02_003"&&Math.floor((r.day-1)/7)%2===1))reason.push("family_weekend");
   if(Math.min(...starts.map((s,i)=>s+Math.min(10,routines[i].routine.duration_minutes)))-Math.max(...starts)<5)reason.push("arrival_windows_do_not_overlap");
   const approved=["candidate_health_b04_013","candidate_private_b02_003"].sort().join("|");
   if(w.members.map(m=>m.candidate_id).sort().join("|")!==approved)reason.push("private_availability_review_required");
  }
  const eligible=reason.length===0;
  rows.push({...w,meeting_place_id:arena,review_status:eligible?"approved_fictional_arrival_candidate":"held",reasons:reason,live_activation:false,relationship_change:false,send_invitation:false});
 }
 return {ok:true,rows,eligible:rows.filter(r=>r.review_status==="approved_fictional_arrival_candidate"),live_activation:false,send_invitation:false};
}
/** @param {any} input */
function gardenInteraction(input){
 const {storage,review,clockMinute,anchor,enabled}=input||{};
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<665||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return null;
 const members=["candidate_health_b04_013","candidate_private_b02_003"],key="hg_civi_population_social_garden_rehearsal_v1:2026-12-13";
 const interaction={id:"fixture_perin_elena_garden_20261213",members,mode:"fictional_test_only",initiator_id:members[0],respondent_id:members[1],start_minute:660,end_minute:665,location_id:"place:botanisk_hage",topic:"hagebruk",response:"reply",completed:true,availability_reviewed:true,player_required:false};
 try{
  const serialized=JSON.stringify(interaction),raw=storage.getItem(key);
  if(raw!==null)return raw===serialized?interaction:null;
  if(clockMinute>=670||!review?.ok||review.eligible?.filter(r=>r.review_status==="approved_fictional_arrival_candidate"&&r.game_date==="2026-12-13"&&r.meeting_place_id==="botanisk_hage"&&r.start_absolute_minute===660&&r.end_absolute_minute>=665&&r.members.map(m=>m.candidate_id).sort().join("|")===members.join("|")).length!==1)return null;
  if(storage.getItem(key)!==null)return null;
  storage.setItem(key,serialized);
  return storage.getItem(key)===serialized?interaction:null;
 }catch(e){return null;}
}
/** @param {any} input */
function additionalArrivalInteractions(input){
 const {storage,review,clockMinute,anchor,enabled}=input||{};
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return [];
 const out=[];
 for(const spec of additionalArrivalFixtures){
  if(clockMinute<spec.start+5)continue;
  if(spec.requires&&!out.some(r=>r.id===spec.requires))continue;
  const interaction={id:spec.id,members:spec.members.slice(),mode:"fictional_test_only",initiator_id:spec.members[0],respondent_id:spec.members[1],start_minute:spec.start,end_minute:spec.start+5,location_id:"place:"+spec.arena,topic:spec.topic,response:"reply",completed:true,availability_reviewed:true,player_required:false};
  const key="hg_civi_population_social_arrival_v1:"+anchor+":"+spec.key;
  try{
   const serialized=JSON.stringify(interaction),raw=storage.getItem(key);
   if(raw!==null){if(raw===serialized)out.push(interaction);continue;}
   if(clockMinute>=spec.start+10||!review?.ok||review.eligible?.filter(r=>r.review_status==="approved_fictional_arrival_candidate"&&r.game_date===spec.date&&r.meeting_place_id===spec.arena&&r.start_absolute_minute===spec.start&&r.end_absolute_minute>=spec.start+5&&r.members.map(m=>m.candidate_id).join("|")===spec.members.join("|")).length!==1)continue;
   if(storage.getItem(key)!==null)continue;
   storage.setItem(key,serialized);
   if(storage.getItem(key)===serialized)out.push(interaction);
  }catch(e){/* No persisted interaction, no relationship effect. */}
 }
 return out;
}
/** @param {any} input @param {Function} discover */
function groupPlans(input,discover){
 const {source,population,proposals,timeline,network,anchor,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,groups:[],live_activation:false,send_invitation:false});
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||clockMinute<0||!network?.ok||network.live_activation!==false||!Array.isArray(network.relations)||typeof discover!=="function"||typeof timeline?.occurrences!=="function"||proposals?.schema!=="civication_population_place_proposals_v1"||!Array.isArray(proposals.rows)||!Array.isArray(proposals.places))return fail("not_ready");
 const links=discover({source,population,enabled});
 if(!links.ok)return fail("invalid_profiles");
 try{
  const day=Math.floor(clockMinute/1440)+1;
  if(day>364994)return fail("invalid_day");
  const occurrences=timeline.occurrences(population,anchor,day,day+6),profiles=new Map(population.map(p=>[p.candidate_id,p])),places=new Set(proposals.places.map(p=>p.place)),bindings=new Map();
  for(const r of proposals.rows){
   if(bindings.has(r.routine_id)||!Array.isArray(r.place_options)||r.place_options.some(id=>!places.has(id))||!Array.isArray(r.confirmed_occurrences)||r.confirmed_occurrences.length)return fail("invalid_proposals");
   bindings.set(r.routine_id,r);
  }
  const pairKey=ids=>JSON.stringify([...ids].sort());
  const pairs=new Map(links.opportunities.map(l=>[pairKey(l.members.map(m=>m.candidate_id)),l]));
  const known=new Map();
  for(const r of network.relations){
   const ids=r.members?.map(m=>m.candidate_id);
   if(!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2||ids.some(id=>!profiles.has(id))||known.has(pairKey(ids))||!Number.isSafeInteger(r.relationshipLevel)||!Number.isSafeInteger(r.historyCount))return fail("invalid_network");
   known.set(pairKey(ids),r);
  }
  const groups=[],seen=new Set();
  for(const r of network.relations){
   if(r.relationshipLevel<2||r.historyCount<2||r.initiative_eligible!==true||r.last_interaction_minute>clockMinute)continue;
   const ids=r.members.map(m=>m.candidate_id);
   const shared=pairs.get(pairKey(ids))?.common_interests||[];
   for(const guest of population){
    const gid=guest.candidate_id;
    if(ids.includes(gid)||ids.some(id=>known.has(pairKey([id,gid]))))continue;
    const topics=shared.filter(t=>ids.every(id=>pairs.get(pairKey([id,gid]))?.common_interests.includes(t)));
    for(const topic of topics){
     // Conservative exact topic/compound match, no inferred semantic equivalence.
     const relevant=r=>typeof r.activity==="string"&&(r.activity===topic||r.activity.startsWith(topic));
     const venueSets=ids.map(id=>new Set(profiles.get(id).routines.filter(relevant).flatMap(r=>{const b=bindings.get(r.routine_id);return b?.status==="place_proposed"&&b.candidate_id===id&&b.activity===r.activity&&b.location_category_id===r.location_category_id?b.place_options:[];})));
     for(const o of occurrences.filter(o=>o.candidate_id===gid&&relevant(o))){
      const b=bindings.get(o.routine_id),start=o.start_absolute_minute,end=start+15;
      if(start<=clockMinute+30||end>o.end_absolute_minute||start%1440+15>=1440||!b||b.candidate_id!==gid||b.activity!==o.activity||b.location_category_id!==o.location_category_id||b.status!=="place_proposed")continue;
      if(ids.some(id=>occurrences.some(x=>x.candidate_id===id&&x.start_absolute_minute<end+30&&x.end_absolute_minute>start-30)))continue;
      for(const place_id of b.place_options.filter(id=>venueSets.every(s=>s.has(id)))){
       const key=JSON.stringify([pairKey(ids),gid,topic,place_id,o.occurrence_id]);
       if(seen.has(key))continue;seen.add(key);
       groups.push({id:key,hosts:ids.map(id=>({candidate_id:id,name:profiles.get(id).name})),guest:{candidate_id:gid,name:guest.name},topic,place_id,game_date:o.game_date,guest_occurrence_id:o.occurrence_id,start_absolute_minute:start,end_absolute_minute:end,status:"group_introduction_review_only",private_availability_confirmed:false,access_confirmed:false,guest_consent_confirmed:false,relationship_change:false,send_invitation:false,live_activation:false});
      }
     }
    }
   }
  }
  groups.sort((a,b)=>a.start_absolute_minute-b.start_absolute_minute||a.id.localeCompare(b.id));
  return {ok:true,groups,live_activation:false,send_invitation:false,relationship_change:false};
 }catch(e){return fail("group_planning_unavailable");}
}
/** @param {any} input @param {Function} plan */
function introducePoetryGroup(input,plan){
 const {storage,clockMinute,anchor,enabled,meetingBindings}=input||{};
 const fail=reason=>({ok:false,reason,interactions:[],live_activation:false,send_invitation:false});
 const ids=["candidate_health_b04_008","candidate_public_b05_009","candidate_private_b02_015"];
 const start=15480,end=15495,decision=14045;
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<decision||typeof plan!=="function"||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function"||!Array.isArray(meetingBindings))return fail("not_ready");
 try{
  // Rebuild the original candidate against the current profile and routine data.
  const planned=plan({...input,clockMinute:decision});
  const matches=planned?.groups?.filter(g=>g.hosts.map(h=>h.candidate_id).join("|")===ids.slice(0,2).join("|")&&g.guest.candidate_id===ids[2]&&g.topic==="poesi"&&g.place_id==="deichman_bjorvika"&&g.start_absolute_minute===start&&g.end_absolute_minute===end)||[];
  if(!planned?.ok||matches.length!==1)return fail("plan_changed");
  const group=matches[0];
  if(ids.some(id=>meetingBindings.filter(b=>b.candidate_id===id&&b.routine_id===id+":0"&&b.meetingPlace===group.place_id).length!==1))return fail("binding_missing");
  // Authored consent and private availability apply only to this fictional test:
  // Leila has no shift, Sunniva sets aside reading time, Sofia has no urgent work.
  // A short free public-lobby conversation during simulated library hours, not an event reservation.
  const approval={schema:"civication_npc_group_approval_v1",mode:"fictional_test_only",group,consenting_ids:ids,private_availability_reviewed:true,public_lobby_only:true,charge_player:false,send_invitation:false,live_activation:false};
  const key="hg_civi_population_poetry_group_v1:"+anchor,completedKey=key+":completed";
  const serialized=JSON.stringify(approval);
  let raw=storage.getItem(key);
  if(raw===null){
   if(clockMinute>=start-30||storage.getItem(completedKey)!==null)return fail("no_prior_approval");
   if(storage.getItem(key)!==null)return fail("storage_changed");
   storage.setItem(key,serialized);
   raw=storage.getItem(key);
  }
  if(raw!==serialized)return fail("approval_invalid");
  const make=(host,index)=>({id:"fixture_poetry_group_20261223_"+index,members:[host,ids[2]],mode:"fictional_test_only",initiator_id:host,respondent_id:ids[2],start_minute:start+index*5,end_minute:start+(index+1)*5,location_id:"place:deichman_bjorvika",topic:"poesi",response:"reply",completed:true,availability_reviewed:true,player_required:false});
  const interactions=[make(ids[0],0),make(ids[1],1)];
  const done=JSON.stringify(interactions),saved=storage.getItem(completedKey);
  if(saved!==null){
   if(saved!==done||clockMinute<end)return fail("completion_invalid");
   return {ok:true,status:"completed",group,interactions,live_activation:false,send_invitation:false};
  }
  if(clockMinute<end)return {ok:true,status:clockMinute<start?"agreed":"in_progress",group,interactions:[],live_activation:false,send_invitation:false};
  if(clockMinute>=end+5)return fail("missed_group_window");
  if(storage.getItem(completedKey)!==null)return fail("storage_changed");
  storage.setItem(completedKey,done);
  if(storage.getItem(completedKey)!==done)return fail("write_failed");
  return {ok:true,status:"completed",group,interactions,live_activation:false,send_invitation:false};
 }catch(e){return fail("group_unavailable");}
}
/** @param {any} input @param {Function} verifyIntroduction */
function poetryCircle(input,verifyIntroduction){
 const {storage,clockMinute,anchor,enabled,population,timeline,meetingBindings}=input||{};
 const fail=reason=>({ok:false,reason,interactions:[],live_activation:false,send_invitation:false});
 const ids=["candidate_health_b04_008","candidate_public_b05_009","candidate_private_b02_015"];
 const formation=15495,start=25560,end=25575;
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<formation||typeof verifyIntroduction!=="function"||typeof timeline?.occurrences!=="function"||!Array.isArray(population)||!Array.isArray(meetingBindings)||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return fail("not_ready");
 try{
  const intro=verifyIntroduction(input);
  if(!intro?.ok||intro.status!=="completed"||intro.interactions.length!==2)return fail("introduction_not_completed");
  const members=ids.map(id=>population.find(p=>p.candidate_id===id));
  if(members.some(p=>!p)||ids.some(id=>meetingBindings.filter(b=>b.candidate_id===id&&b.routine_id===id+":0"&&b.meetingPlace==="deichman_bjorvika").length!==1))return fail("binding_missing");
  const key="hg_civi_population_poetry_circle_v1:"+anchor,sessionKey=key+":2026-12-30";
  // Authored fictional membership consent after the introduction. Weekly preference
  // is not a blanket reservation or automatic approval of later sessions.
  const charter={schema:"civication_npc_social_circle_v1",mode:"fictional_test_only",id:"fixture_poetry_circle_bjorvika",name:"Poesikretsen",topic:"poesi",members:members.map(p=>({candidate_id:p.candidate_id,name:p.name,joined_minute:formation})),consenting_ids:ids,formed_minute:formation,weekly_preference:{weekday:"wednesday",start:"18:00",duration_minutes:15,place_id:"deichman_bjorvika"},live_activation:false,send_invitation:false};
  const serialized=JSON.stringify(charter);
  let raw=storage.getItem(key);
  if(raw===null){
   if(clockMinute>=formation+5)return fail("membership_window_missed");
   if(storage.getItem(key)!==null)return fail("storage_changed");
   storage.setItem(key,serialized);raw=storage.getItem(key);
  }
  if(raw!==serialized)return fail("membership_invalid");
  const base={ok:true,charter,interactions:[],live_activation:false,send_invitation:false};
  // A single reviewed recurrence, not approval of all future Wednesdays.
  const slots=timeline.occurrences(population,anchor,18,18);
  const guest=slots.filter(o=>o.candidate_id===ids[2]&&o.routine_id===ids[2]+":0"&&o.activity==="poesikveld"&&o.game_date==="2026-12-30"&&o.start_absolute_minute===start&&o.end_absolute_minute>=end);
  const clash=slots.some(o=>ids.slice(0,2).includes(o.candidate_id)&&o.start_absolute_minute<end+30&&o.end_absolute_minute>start-30);
  if(guest.length!==1||clash)return {...base,status:"held",reason:"routine_conflict"};
  // Authored clearance for this fictional date only: all three agree; no shift,
  // urgent work or reading-time conflict; public lobby within simulated hours.
  const appointment={id:"fixture_poetry_circle_20261230",date:"2026-12-30",start_absolute_minute:start,end_absolute_minute:end,place_id:"deichman_bjorvika",initiator_id:ids[2],consenting_ids:ids,mode:"fictional_test_only",private_availability_reviewed:true,public_lobby_only:true,price_ore:0,live_activation:false};
  const make=(host,index)=>({id:appointment.id+"_"+index,members:[ids[2],host],mode:"fictional_test_only",initiator_id:ids[2],respondent_id:host,start_minute:start+index*5,end_minute:start+(index+1)*5,location_id:"place:deichman_bjorvika",topic:"poesi",response:"reply",completed:true,availability_reviewed:true,player_required:false});
  const interactions=[make(ids[0],0),make(ids[1],1)];
  const scheduled=JSON.stringify({appointment,status:"agreed"}),completed=JSON.stringify({appointment,status:"completed",interactions});
  let session=storage.getItem(sessionKey);
  if(session===null){
   if(clockMinute>=start-30)return {...base,status:"held",reason:"approval_window_missed"};
   if(storage.getItem(sessionKey)!==null)return fail("storage_changed");
   storage.setItem(sessionKey,scheduled);session=storage.getItem(sessionKey);
  }
  if(session===completed)return clockMinute>=end?{...base,status:"completed",appointment,interactions}:fail("clock_rewind");
  if(session!==scheduled)return fail("session_invalid");
  if(clockMinute<end)return {...base,status:clockMinute<start?"agreed":"in_progress",appointment};
  if(clockMinute>=end+5)return {...base,status:"held",reason:"meeting_window_missed",appointment};
  if(storage.getItem(sessionKey)!==scheduled)return fail("storage_changed");
  storage.setItem(sessionKey,completed);
  if(storage.getItem(sessionKey)!==completed)return fail("write_failed");
  return {...base,status:"completed",appointment,interactions};
 }catch(e){return fail("circle_unavailable");}
}
/** @param {any} input */
function repeatGarden(input){
 const {storage,review,clockMinute,anchor,enabled}=input||{};
 const ids=["candidate_health_b04_013","candidate_private_b02_003"];
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<20825||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return null;
 try{
  const first=gardenInteraction({...input,review:null});
  if(!first)return null;
  const record={id:"fixture_perin_elena_garden_20261227",members:ids,mode:"fictional_test_only",initiator_id:ids[1],respondent_id:ids[0],start_minute:20820,end_minute:20825,location_id:"place:botanisk_hage",topic:"hagebruk",response:"reply",completed:true,availability_reviewed:true,player_required:false};
  const key="hg_civi_population_social_garden_repeat_v1:"+anchor,serialized=JSON.stringify(record),raw=storage.getItem(key);
  if(raw!==null)return raw===serialized?record:null;
  // Separate authored consent: Elena's alternate family weekend is clear;
  // Perin accepts a daytime meeting. Only this exact fictional recurrence.
  if(clockMinute>=20830||!review?.ok||review.eligible?.filter(r=>r.game_date==="2026-12-27"&&r.meeting_place_id==="botanisk_hage"&&r.start_absolute_minute===20820&&r.end_absolute_minute>=20825&&r.members.map(m=>m.candidate_id).sort().join("|")===ids.join("|")).length!==1)return null;
  if(storage.getItem(key)!==null)return null;
  storage.setItem(key,serialized);
  return storage.getItem(key)===serialized?record:null;
 }catch(e){return null;}
}
/** @param {any} input */
function interestCircles(input){
 const {storage,network,population,clockMinute,anchor,enabled,secondActivity,secondConversation}=input||{};
 const fail=()=>({ok:false,circles:[],live_activation:false,send_invitation:false});
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||!network?.ok||network.live_activation!==false||!Array.isArray(network.relations)||!Array.isArray(population)||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return fail();
 const specs=[
  {id:"film",name:"Filmklubben",topic:"film",ids:["candidate_health_b04_006","candidate_culture_b06_017"],formed:15690,history:3,weekly:{weekday:"wednesday",start:"19:00",place_id:"cinemateket_oslo"}},
  {id:"birds",name:"Fuglekretsen",topic:"fuglekikking",ids:["candidate_academic_b03_011","candidate_health_b04_007"],formed:19295,history:2,weekly:{weekday:"saturday",start:"09:30",place_id:"ostensjovannet_fugletarn"}},
  {id:"garden",name:"Hagekretsen",topic:"hagebruk",ids:["candidate_health_b04_013","candidate_private_b02_003"],formed:20825,history:2,weekly:{weekday:"sunday",start:"11:00",place_id:"botanisk_hage",every_weeks:2}}
 ];
 const circles=[];
 for(const spec of specs){
  if(clockMinute<spec.formed)continue;
  const members=spec.ids.map(id=>population.find(p=>p.candidate_id===id));
  const relation=network.relations.find(r=>r.members.map(m=>m.candidate_id).sort().join("|")===[...spec.ids].sort().join("|"));
  if(members.some(m=>!m)||!relation||relation.relationshipLevel<2||relation.historyCount<spec.history||!relation.topics.includes(spec.topic))continue;
  if(spec.id==="film"&&(!secondConversation?.ok||!Array.isArray(secondActivity)||spec.ids.some(id=>secondActivity.filter(r=>r.candidate_id===id&&r.status==="completed"&&r.completed===2&&r.live_activation===false).length!==1)))continue;
  // Explicit authored membership consent for these pilots. Membership does not
  // reserve any next session. Independent keys allow overlapping memberships.
  const charter={schema:"civication_npc_social_circle_v1",mode:"fictional_test_only",id:"fixture_circle_"+spec.id,name:spec.name,topic:spec.topic,members:members.map(m=>({candidate_id:m.candidate_id,name:m.name,joined_minute:spec.formed})),consenting_ids:spec.ids,formed_minute:spec.formed,weekly_preference:spec.weekly,live_activation:false,send_invitation:false};
  const key="hg_civi_population_interest_circle_v1:"+anchor+":"+spec.id,serialized=JSON.stringify(charter);
  try{
   let raw=storage.getItem(key);
   if(raw===null){
    if(clockMinute>=spec.formed+5||storage.getItem(key)!==null)continue;
    storage.setItem(key,serialized);raw=storage.getItem(key);
   }
   if(raw===serialized)circles.push(charter);
  }catch(e){/* fail closed for this circle */}
 }
 return {ok:true,circles,live_activation:false,send_invitation:false,relationship_change:false};
}
/** @param {any} input */
function cyclingCircle(input){
 const {storage,source,population,proposals,timeline,anchor,clockMinute,enabled,poetryCircle}=input||{};
 const fail=reason=>({ok:false,reason,interactions:[],charter:null,live_activation:false});
 const ids=["candidate_health_b04_018","candidate_public_b05_009"],starts=[30930,41010],formation=41015;
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<0||!poetryCircle?.ok||poetryCircle.charter?.id!=="fixture_poetry_circle_bjorvika"||!poetryCircle.charter.members?.some(m=>m.candidate_id===ids[1])||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function"||typeof timeline?.occurrences!=="function"||!Array.isArray(population)||!Array.isArray(source?.batches)||!Array.isArray(proposals?.rows))return fail("not_ready");
 try{
  const profiles=ids.map(id=>source.batches.flatMap(b=>b.people).filter(p=>p.candidate_id===id)),members=ids.map(id=>population.filter(p=>p.candidate_id===id));
  if(profiles.some(p=>p.length!==1||!p[0].interests?.includes("sykling"))||members.some(m=>m.length!==1))return fail("profile_changed");
  if(ids.some(id=>proposals.rows.filter(r=>r.candidate_id===id&&r.routine_id===id+":1"&&r.status==="place_proposed"&&r.place_options?.length===1&&r.place_options[0]==="sognsvann"&&r.confirmed_occurrences?.length===0).length!==1))return fail("venue_changed");
  const interactions=[];
  for(const [i,start] of starts.entries()){
   if(clockMinute<start+5)continue;
   if(i>0&&interactions.length!==1)break;
   const day=Math.floor(start/1440)+1;
   const slots=timeline.occurrences(population,anchor,day,day);
   const nina=slots.filter(o=>o.candidate_id===ids[0]&&o.routine_id===ids[0]+":1"&&o.activity==="sykkeltur"&&o.start_absolute_minute===start&&o.end_absolute_minute>=start+5);
   const sunniva=slots.filter(o=>o.candidate_id===ids[1]&&o.routine_id===ids[1]+":1"&&o.activity==="sykling"&&o.end_absolute_minute===start-30);
   if(nina.length!==1||sunniva.length!==1||slots.some(o=>ids.includes(o.candidate_id)&&o.occurrence_id!==nina[0].occurrence_id&&o.occurrence_id!==sunniva[0].occurrence_id&&o.start_absolute_minute<start+35&&o.end_absolute_minute>start-30))break;
   // Two exact authored fictional clearances: Nina has no urgent work,
   // Sunniva chooses to stay 35 minutes longer, both consent to a short
   // public-area conversation. No actual winter cycling or access claim.
   const event={id:"fixture_sunniva_nina_cycling_"+i,members:ids,mode:"fictional_test_only",initiator_id:ids[i%2],respondent_id:ids[1-i%2],start_minute:start,end_minute:start+5,location_id:"place:sognsvann",topic:"sykling",response:"reply",completed:true,availability_reviewed:true,player_required:false};
   const key="hg_civi_population_cycling_circle_v1:"+anchor+":"+i,serialized=JSON.stringify(event);
   let raw=storage.getItem(key);
   if(raw===null){
    if(clockMinute>=start+10||storage.getItem(key)!==null)break;
    storage.setItem(key,serialized);raw=storage.getItem(key);
   }
   if(raw!==serialized)break;
   interactions.push(event);
  }
  let charter=null;
  if(interactions.length===2){
   const record={schema:"civication_npc_social_circle_v1",mode:"fictional_test_only",id:"fixture_circle_cycling",name:"Sykkelkretsen",topic:"sykling",members:members.map(m=>({candidate_id:m[0].candidate_id,name:m[0].name,joined_minute:formation})),consenting_ids:ids,formed_minute:formation,weekly_preference:{weekday:"sunday",start:"11:30",place_id:"sognsvann"},live_activation:false,send_invitation:false};
   const key="hg_civi_population_cycling_circle_v1:"+anchor+":charter",serialized=JSON.stringify(record);
   let raw=storage.getItem(key);
   if(raw===null&&clockMinute<formation+5&&storage.getItem(key)===null){storage.setItem(key,serialized);raw=storage.getItem(key);}
   if(raw===serialized)charter=record;
  }
  return {ok:true,interactions,charter,live_activation:false,send_invitation:false};
 }catch(e){return fail("cycling_unavailable");}
}
/** @param {any} input */
function membershipIndex(input){
 const {population,circles,appointments=[],clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,members:[],conflicts:[],live_activation:false});
 if(enabled!==true||!Number.isSafeInteger(clockMinute)||clockMinute<0||!Array.isArray(population)||!Array.isArray(circles)||!Array.isArray(appointments))return fail("not_ready");
 const people=new Map(),groups=new Map(),memberships=new Map();
 for(const p of population){if(typeof p?.candidate_id!=="string"||people.has(p.candidate_id))return fail("invalid_population");people.set(p.candidate_id,p);}
 for(const c of circles){
  if(c?.schema!=="civication_npc_social_circle_v1"||c.mode!=="fictional_test_only"||c.live_activation!==false||c.send_invitation!==false||typeof c.id!=="string"||groups.has(c.id)||!Array.isArray(c.members)||c.members.length<2||!Array.isArray(c.consenting_ids)||!Number.isSafeInteger(c.formed_minute)||c.formed_minute>clockMinute)return fail("invalid_circle");
  const ids=c.members.map(m=>m.candidate_id);
  if(new Set(ids).size!==ids.length||new Set(c.consenting_ids).size!==ids.length||c.consenting_ids.length!==ids.length||c.members.some(m=>!people.has(m.candidate_id)||people.get(m.candidate_id).name!==m.name||!c.consenting_ids.includes(m.candidate_id)||!Number.isSafeInteger(m.joined_minute)||m.joined_minute<c.formed_minute||m.joined_minute>clockMinute))return fail("invalid_membership");
  groups.set(c.id,c);
  for(const id of ids){if(!memberships.has(id))memberships.set(id,[]);memberships.get(id).push({circle_id:c.id,name:c.name,topic:c.topic});}
 }
 const seen=new Set(),byPerson=new Map(),conflicts=[];
 for(const a of appointments){
  const c=groups.get(a?.circle_id);
  if(!c||typeof a.id!=="string"||seen.has(a.id)||a.mode!=="fictional_test_only"||a.live_activation!==false||a.status!=="agreed"||!Array.isArray(a.member_ids)||new Set(a.member_ids).size!==a.member_ids.length||a.member_ids.length<2||a.member_ids.some(id=>!c.members.some(m=>m.candidate_id===id))||!Number.isSafeInteger(a.start_absolute_minute)||!Number.isSafeInteger(a.end_absolute_minute)||a.start_absolute_minute<clockMinute||a.end_absolute_minute<=a.start_absolute_minute)return fail("invalid_appointment");
  seen.add(a.id);
  for(const id of a.member_ids){if(!byPerson.has(id))byPerson.set(id,[]);byPerson.get(id).push(a);}
 }
 for(const [id,rows] of byPerson)for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(a.start_absolute_minute<b.end_absolute_minute+30&&b.start_absolute_minute<a.end_absolute_minute+30)conflicts.push({candidate_id:id,appointment_ids:[a.id,b.id].sort(),reason:"overlap_or_travel_buffer"});
 }
 const members=[...memberships].map(([id,groups])=>({candidate_id:id,name:people.get(id).name,circles:groups.sort((a,b)=>a.circle_id.localeCompare(b.circle_id))})).sort((a,b)=>a.candidate_id.localeCompare(b.candidate_id));
 return {ok:true,members,circle_count:circles.length,membership_count:members.reduce((s,m)=>s+m.circles.length,0),bridge_members:members.filter(m=>m.circles.length>1),conflicts,live_activation:false,send_invitation:false};
}
/** @param {any} input */
function prioritizeAppointments(input){
 const {candidate,memberIndex,preferences,options,commitments,network,clockMinute,enabled,activityBudgets}=input||{};
 const fail=reason=>({ok:false,reason,selected:[],decisions:[],live_activation:false,send_invitation:false});
 const integer=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 if(enabled!==true||!integer(clockMinute)||!candidate?.candidate_id||!memberIndex?.ok||!network?.ok||network.live_activation!==false||!Array.isArray(network.relations)||!Array.isArray(options)||!Array.isArray(commitments)||preferences?.reviewed!==true||preferences.candidate_id!==candidate.candidate_id||!integer(preferences.budget_ore)||!integer(preferences.leisure_minutes)||!Array.isArray(preferences.interests))return fail("not_ready");
 // Economic path is opt-in for this rehearsal; never silently fall back to the old fixture budget.
 const economic=activityBudgets!==undefined;
 const funding=new Map(),reserved=new Map();
 if(economic){
  if(activityBudgets?.mode!=="fictional_test_only"||activityBudgets.live_activation!==false||activityBudgets.clockMinute!==clockMinute||!Array.isArray(activityBudgets.rows))return fail("activity_budget_unavailable");
  for(const b of activityBudgets.rows){
   if(typeof b?.candidate_id!=="string"||funding.has(b.candidate_id)||b.live_activation!==false||!["simulated_cash","funding_unresolved"].includes(b.kind)||(b.kind==="simulated_cash"&&!integer(b.leisure_ceiling_ore)))return fail("invalid_activity_budget");
   funding.set(b.candidate_id,b);
  }
  if(!funding.has(candidate.candidate_id))return fail("activity_budget_unavailable");
 }
 const own=funding.get(candidate.candidate_id);
 const budgetLimit=economic?Math.min(preferences.budget_ore,own.kind==="simulated_cash"?own.leisure_ceiling_ore:0):preferences.budget_ore;
 const member=memberIndex.members?.find(m=>m.candidate_id===candidate.candidate_id);
 if(!member||!Array.isArray(member.circles))return fail("unknown_membership");
 const weights=new Map();
 for(const r of preferences.interests){if(typeof r?.topic!=="string"||weights.has(r.topic)||!integer(r.weight,0,100))return fail("invalid_preferences");weights.set(r.topic,r.weight);}
 const busy=[];
 for(const c of commitments){if(c?.candidate_id!==candidate.candidate_id||!integer(c.start_absolute_minute)||!integer(c.end_absolute_minute)||c.end_absolute_minute<=c.start_absolute_minute)return fail("invalid_commitment");busy.push(c);}
 const ids=new Set(),ranked=[],decisions=[];
 const conflict=(a,b)=>a.start_absolute_minute<b.end_absolute_minute+30&&b.start_absolute_minute<a.end_absolute_minute+30;
 for(const o of options){
  if(!o||typeof o.id!=="string"||!o.id||ids.has(o.id)||o.mode!=="fictional_test_only"||o.status!=="proposed"||o.live_activation!==false||!integer(o.start_absolute_minute,clockMinute+30)||!integer(o.end_absolute_minute)||o.end_absolute_minute<=o.start_absolute_minute||o.end_absolute_minute>clockMinute+20160||!integer(o.cost_ore)||!Array.isArray(o.member_ids)||new Set(o.member_ids).size!==o.member_ids.length||!o.member_ids.includes(candidate.candidate_id)||o.member_ids.length<2)return fail("invalid_option");
  ids.add(o.id);
  const circle=member.circles.find(c=>c.circle_id===o.circle_id&&c.topic===o.topic);
  const reasons=[];
  if(!circle||!weights.has(o.topic))reasons.push("interest_or_membership_unreviewed");
  if(o.private_availability_reviewed!==true||o.work_care_cleared!==true||o.access_reviewed!==true||o.price_reviewed!==true||o.travel_reviewed!==true||o.other_members_reviewed!==true)reasons.push("clearance_missing");
  if(o.cost_ore>budgetLimit)reasons.push("budget");
  if(economic){
   // This pilot explicitly models the fixture price as equal per participant.
   // No inferred split, reimbursement or future salary is used.
   if(o.cost_scope!=="per_member_fixture")reasons.push("cost_scope_unverified");
   if(o.member_ids.some(id=>!funding.has(id)))reasons.push("participant_budget_missing");
   if(o.cost_ore>0&&o.member_ids.some(id=>funding.get(id)?.kind==="funding_unresolved"))reasons.push("participant_funding_unresolved");
   if(o.member_ids.some(id=>{const b=funding.get(id);return b?.kind==="simulated_cash"&&o.cost_ore>b.leisure_ceiling_ore;}))reasons.push("participant_budget_insufficient");
  }
  if(o.end_absolute_minute-o.start_absolute_minute+60>preferences.leisure_minutes)reasons.push("rest_or_leisure_limit");
  if(busy.some(c=>conflict(o,c)))reasons.push("existing_commitment");
  const levels=o.member_ids.filter(id=>id!==candidate.candidate_id).map(id=>{
   const r=network.relations.find(r=>r.members?.length===2&&r.members.some(m=>m.candidate_id===id)&&r.members.some(m=>m.candidate_id===candidate.candidate_id));
   return integer(r?.relationshipLevel,0,5)?r.relationshipLevel:0;
  });
  if(levels.some(l=>l<1))reasons.push("relationship_unconfirmed");
  const score=2*(weights.get(o.topic)??0)+10*Math.min(...levels);
  if(reasons.length)decisions.push({id:o.id,topic:o.topic,status:"held",reasons,score});
  else ranked.push({option:o,score});
 }
 ranked.sort((a,b)=>b.score-a.score||a.option.cost_ore-b.option.cost_ore||a.option.start_absolute_minute-b.option.start_absolute_minute||a.option.id.localeCompare(b.option.id));
 const selected=[];let remaining=budgetLimit,leisure=preferences.leisure_minutes;
 for(const {option:o,score} of ranked){
  const duration=o.end_absolute_minute-o.start_absolute_minute+60,reasons=[];
  if(selected.some(s=>conflict(o,s)))reasons.push("higher_priority_conflict");
  if(o.cost_ore>remaining)reasons.push("cumulative_budget");
  if(economic&&o.member_ids.some(id=>{const b=funding.get(id);return b?.kind==="simulated_cash"&&(reserved.get(id)||0)+o.cost_ore>b.leisure_ceiling_ore;}))reasons.push("participant_cumulative_budget");
  if(duration>leisure)reasons.push("cumulative_leisure_limit");
  if(reasons.length){decisions.push({id:o.id,topic:o.topic,status:"held",reasons,score});continue;}
  selected.push({...o,status:"preferred_review_only",score,live_activation:false,send_invitation:false});remaining-=o.cost_ore;leisure-=duration;
  if(economic)for(const id of o.member_ids)reserved.set(id,(reserved.get(id)||0)+o.cost_ore);
  decisions.push({id:o.id,topic:o.topic,status:"preferred_review_only",reasons:[],score});
 }
 decisions.sort((a,b)=>a.id.localeCompare(b.id));
 return {ok:true,candidate_id:candidate.candidate_id,selected,decisions,remaining_budget_ore:remaining,remaining_leisure_minutes:leisure,policy:economic?"participant_cash_guard_v2":"reviewed_interest_relationship_greedy_v1",live_activation:false,send_invitation:false,charge_player:false,persist:false};
}
/** @param {any} input @param {Function} choose */
function rehearsalPriorities(input,choose){
 const {population,timeline,anchor,clockMinute,memberIndex,network,enabled}=input||{};
 const id="candidate_public_b05_009",decision=41015,start=51090;
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<decision||clockMinute>=start-30||typeof timeline?.occurrences!=="function"||typeof choose!=="function"||!Array.isArray(population)||!memberIndex?.ok)return null;
 const candidate=population.find(p=>p.candidate_id===id),member=memberIndex.members?.find(m=>m.candidate_id===id);
 if(!candidate||!member?.circles?.some(c=>c.circle_id==="fixture_circle_cycling")||!member.circles.some(c=>c.circle_id==="fixture_poetry_circle_bjorvika"))return null;
 try{
  const commitments=timeline.occurrences([candidate],anchor,29,42);
  const options=[
   {id:"fixture_priority_cycling",circle_id:"fixture_circle_cycling",topic:"sykling",member_ids:[id,"candidate_health_b04_018"],start_absolute_minute:start,end_absolute_minute:start+15,cost_ore:3000},
   {id:"fixture_priority_poetry",circle_id:"fixture_poetry_circle_bjorvika",topic:"poesi",member_ids:[id,"candidate_health_b04_008","candidate_private_b02_015"],start_absolute_minute:start,end_absolute_minute:start+15,cost_ore:5000},
   {id:"fixture_priority_expensive",circle_id:"fixture_poetry_circle_bjorvika",topic:"poesi",member_ids:[id,"candidate_private_b02_015"],start_absolute_minute:start+1440,end_absolute_minute:start+1455,cost_ore:15000}
  ].map(o=>({...o,cost_scope:"per_member_fixture",mode:"fictional_test_only",status:"proposed",live_activation:false,private_availability_reviewed:true,work_care_cleared:true,access_reviewed:true,price_reviewed:true,travel_reviewed:true,other_members_reviewed:true}));
  if(input.activityBudgets!==undefined)options.push({...options[0],id:"fixture_priority_free_cycling",cost_ore:0});
  // Explicit fictional preference and budget, not derived from a real price or a personality label.
  const baseline={candidate_id:id,reviewed:true,budget_ore:12000,leisure_minutes:180,interests:[{topic:"sykling",weight:90},{topic:"poesi",weight:75}]};
  const preferences=input.needs?needsPreferences({preferences:baseline,needs:input.needs}):baseline;
  if(!preferences)return null;
  return choose({candidate,memberIndex,network,clockMinute,enabled,commitments,options,preferences,activityBudgets:input.activityBudgets});
 }catch(e){return null;}
}
/** @param {any} input */
function projectNeeds(input){
 const {candidate,initial,events,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,live_activation:false});
 const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const clamp=n=>Math.max(0,Math.min(100,n));
 if(enabled!==true||!candidate?.candidate_id||initial?.candidate_id!==candidate.candidate_id||initial.mode!=="fictional_test_only"||initial.reviewed!==true||!int(initial.minute)||!int(clockMinute,initial.minute)||!int(initial.energy,0,100)||!int(initial.social_need,0,100)||!Array.isArray(initial.interests)||!Array.isArray(events))return fail("not_ready");
 const interests=new Map();
 for(const i of initial.interests){if(typeof i?.topic!=="string"||!i.topic||interests.has(i.topic)||!int(i.weight,0,100))return fail("invalid_interests");interests.set(i.topic,i.weight);}
 let energy=initial.energy,need=initial.social_need,last=initial.minute,socialCount=0;const seen=new Set();
 const ordered=[...events].sort((a,b)=>(a?.start_minute??0)-(b?.start_minute??0)||String(a?.id).localeCompare(String(b?.id)));
 // Fractional changes are retained during replay; round only the output.
 for(const e of ordered){
  if(!e||typeof e.id!=="string"||!e.id||seen.has(e.id)||e.candidate_id!==candidate.candidate_id||e.mode!=="fictional_test_only"||e.completed!==true||e.reviewed!==true||!int(e.start_minute,last)||!int(e.end_minute,e.start_minute+1,clockMinute)||!["rest","work","social","hobby","sleep","meal","travel"].includes(e.kind))return fail("invalid_event");
  seen.add(e.id);need=clamp(need+(e.start_minute-last)/240);
  const duration=e.end_minute-e.start_minute;
  if(e.kind==="rest"){energy=clamp(energy+duration/10);need=clamp(need+duration/240);}
  if(e.kind==="work"){energy=clamp(energy-duration/15);need=clamp(need+duration/240);}
  if(e.kind==="sleep"){energy=clamp(energy+duration/10);need=clamp(need+duration/240);}
  if(e.kind==="meal"){energy=clamp(energy+Math.min(5,duration/10));need=clamp(need+duration/240);}
  if(e.kind==="travel"){energy=clamp(energy-duration/30);need=clamp(need+duration/240);}
  if(e.kind==="hobby"||e.kind==="social"){
   if(!interests.has(e.topic)||!["positive","neutral","negative"].includes(e.outcome))return fail("unreviewed_experience");
   energy=clamp(energy-duration/20);
   if(e.kind==="social"){socialCount++;need=clamp(need-(e.outcome==="positive"?Math.min(20,5+duration/6):e.outcome==="neutral"?2:0));}
   interests.set(e.topic,clamp(interests.get(e.topic)+(e.outcome==="positive"?3:e.outcome==="negative"?-3:0)));
  }
  last=e.end_minute;
 }
 need=clamp(need+(clockMinute-last)/240);
 return {ok:true,candidate_id:candidate.candidate_id,clockMinute,energy:Math.round(energy),social_need:Math.round(need),interests:[...interests].map(([topic,weight])=>({topic,weight})),social_count:socialCount,event_count:seen.size,initiative:energy<35?"rest_first":need>=65?"seek_contact":"balanced",mode:"fictional_test_only",live_activation:false,persist:false};
}
/** @param {any} input */
function needsPreferences(input){
 const {preferences,needs}=input||{};
 if(!needs?.ok||needs.mode!=="fictional_test_only"||needs.live_activation!==false||preferences?.reviewed!==true||needs.candidate_id!==preferences.candidate_id||!Number.isSafeInteger(preferences.leisure_minutes)||preferences.leisure_minutes<0||!Array.isArray(needs.interests)||!Array.isArray(preferences.interests)||!Number.isInteger(needs.energy)||needs.energy<0||needs.energy>100||!Number.isInteger(needs.social_need)||needs.social_need<0||needs.social_need>100)return null;
 const weights=new Map(needs.interests.map(r=>[r.topic,r.weight]));
 if(weights.size!==needs.interests.length||preferences.interests.some(r=>!Number.isInteger(weights.get(r.topic))||weights.get(r.topic)<0||weights.get(r.topic)>100))return null;
 // Rest limits are hard constraints. Social motivation cannot override them.
 const cap=needs.energy<35||needs.initiative==="meal_first"?0:needs.energy<55?90:preferences.leisure_minutes;
 return {...preferences,leisure_minutes:Math.min(preferences.leisure_minutes,cap),interests:preferences.interests.map(r=>({topic:r.topic,weight:Math.min(100,weights.get(r.topic)+(needs.social_need>=65?5:0))}))};
}
/** @param {any} input */
function rehearsalNeeds(input){
 const {population,cyclingCircle,clockMinute,anchor,enabled}=input||{};
 const id="candidate_public_b05_009";
 if(enabled!==true||anchor!=="2026-12-13"||!Array.isArray(population)||!Number.isSafeInteger(clockMinute)||clockMinute<41015||!cyclingCircle?.ok||!Array.isArray(cyclingCircle.interactions)||cyclingCircle.interactions.length!==2)return null;
 const candidate=population.find(p=>p.candidate_id===id);
 const events=cyclingCircle.interactions.map(e=>({id:e.id,candidate_id:id,mode:e.mode,completed:e.completed,reviewed:e.availability_reviewed,start_minute:e.start_minute,end_minute:e.end_minute,kind:"social",topic:e.topic,outcome:e.response==="reply"?"positive":"neutral"}));
 // Authored baseline, not inferred from occupation or personality. No fabricated sleep/work history.
 return projectNeeds({candidate,initial:{candidate_id:id,mode:"fictional_test_only",reviewed:true,minute:30930,energy:70,social_need:40,interests:[{topic:"sykling",weight:90},{topic:"poesi",weight:75}]},events,clockMinute,enabled});
}
/** @param {any} input */
function dailyRhythm(input){
 const {candidate,initial,plan,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,journal:[],live_activation:false});
 const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(enabled!==true||!candidate?.candidate_id||plan?.candidate_id!==candidate.candidate_id||plan.mode!=="fictional_test_only"||plan.reviewed!==true||!int(plan.day_start)||plan.day_start%1440!==0||!int(clockMinute,plan.day_start,plan.day_start+1440)||!Array.isArray(plan.activities)||!int(initial?.hunger,0,100)||initial.minute!==plan.day_start)return fail("not_ready");
 const allowed=["sleep","meal","travel","work","rest","hobby","social"];
 const seen=new Set(),journal=[];let previous=plan.day_start;
 for(const e of plan.activities){
  if(!e||typeof e.id!=="string"||!e.id||seen.has(e.id)||e.reviewed!==true||!allowed.includes(e.kind)||!int(e.start_minute,previous,plan.day_start+1439)||!int(e.end_minute,e.start_minute+1,plan.day_start+1440))return fail("invalid_plan");
  if(["hobby","social"].includes(e.kind)&&(!initial.interests?.some(i=>i.topic===e.topic)||!["positive","neutral","negative"].includes(e.outcome)))return fail("unreviewed_experience");
  seen.add(e.id);previous=e.end_minute;
  journal.push({...e,status:clockMinute>=e.end_minute?"simulated_completed":clockMinute>=e.start_minute?"in_progress":"planned",candidate_id:candidate.candidate_id,player_required:false});
 }
 const events=journal.filter(e=>e.status==="simulated_completed").map(e=>({...e,mode:"fictional_test_only",completed:true}));
 const needs=projectNeeds({candidate,initial,events,clockMinute,enabled});
 if(!needs.ok||!("energy" in needs)||!("social_need" in needs)||!("interests" in needs))return fail("invalid_needs_projection");
 let hunger=initial.hunger,last=plan.day_start;
 const clamp=n=>Math.max(0,Math.min(100,n));
 for(const e of events){hunger=clamp(hunger+(e.end_minute-last)/12);if(e.kind==="meal")hunger=clamp(hunger-35);last=e.end_minute;}
 hunger=clamp(hunger+(clockMinute-last)/12);
 const current=journal.find(e=>e.status==="in_progress")||null;
 const totals={sleep:0,meal:0,travel:0,work:0,rest:0,hobby:0,social:0};
 for(const e of events)totals[e.kind]+=e.end_minute-e.start_minute;
 return {ok:true,candidate_id:candidate.candidate_id,day_start:plan.day_start,journal,completed_count:events.length,current,totals,hunger:Math.round(hunger),needs:{...needs,initiative:hunger>=75?"meal_first":needs.initiative},mode:"fictional_test_only",live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function rehearsalDailyRhythm(input){
 const {population,timeline,anchor,clockMinute,cyclingCircle,enabled}=input||{};
 const id="candidate_public_b05_009",day=30,dayStart=41760;
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<dayStart||clockMinute>dayStart+1440||!Array.isArray(population)||typeof timeline?.occurrences!=="function")return null;
 const candidate=population.find(p=>p.candidate_id===id);
 const before=rehearsalNeeds({...input,clockMinute:dayStart});
 if(!candidate||!before?.ok)return null;
 try{
  // A specifically authored fictional Monday, not a real work or sleep record.
  // The candidate's canonical leisure commitments are not silently displaced.
  if(timeline.occurrences([candidate],anchor,day,day).some(o=>o.start_absolute_minute<dayStart+1440&&o.end_absolute_minute>dayStart))return null;
  const activities=[
   ["sleep",0,420,"Søvn"],["meal",420,450,"Frokost"],["travel",450,480,"Reise til jobb"],["work",480,720,"Arbeid"],["meal",720,750,"Lunsj"],["work",750,990,"Arbeid"],["travel",990,1020,"Reise hjem"],["meal",1020,1050,"Middag"],["hobby",1050,1110,"Lesing"],["rest",1110,1380,"Egentid"],["sleep",1380,1440,"Søvn"]
  ].map(([kind,start,end,label],i)=>({id:"fixture_sunniva_day30_"+i,kind,label,start_minute:dayStart+Number(start),end_minute:dayStart+Number(end),reviewed:true,...(kind==="hobby"?{topic:"poesi",outcome:"positive"}:{})}));
  return dailyRhythm({candidate,initial:{candidate_id:id,mode:"fictional_test_only",reviewed:true,minute:dayStart,energy:before.energy,social_need:before.social_need,interests:before.interests,hunger:30},plan:{candidate_id:id,mode:"fictional_test_only",reviewed:true,day_start:dayStart,activities},clockMinute,enabled});
 }catch(e){return null;}
}
/** @param {any} input */
function weeklyRhythm(input){
 const {candidate,initial,plans,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,days:[],live_activation:false});
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 if(enabled!==true||!candidate?.candidate_id||!Array.isArray(plans)||plans.length!==7||!valid(initial?.minute)||initial.minute%1440!==0||!valid(initial.balance_ore)||!valid(clockMinute)||clockMinute<initial.minute||clockMinute>initial.minute+10080)return fail("not_ready");
 const ids=new Set();let plannedCost=0;
 for(const [i,p] of plans.entries()){
  if(p?.day_start!==initial.minute+i*1440||p.candidate_id!==candidate.candidate_id||!Array.isArray(p.activities))return fail("invalid_day");
  let last=p.day_start;
  for(const e of p.activities){
   if(!e||ids.has(e.id)||e.start_minute!==last||!valid(e.cost_ore)||!valid(e.end_minute)||e.end_minute<=last||(!["meal","travel"].includes(e.kind)&&e.cost_ore!==0))return fail("invalid_week_journal");
   ids.add(e.id);last=e.end_minute;plannedCost+=e.cost_ore;
   if(!valid(plannedCost))return fail("invalid_cost");
  }
  if(last!==p.day_start+1440)return fail("incomplete_day");
 }
 if(plannedCost>initial.balance_ore)return fail("insufficient_week_budget");
 const days=[],totals={sleep:0,meal:0,travel:0,work:0,rest:0,hobby:0,social:0};let state=initial,spent=0;
 for(const plan of plans){
  const r=dailyRhythm({candidate,initial:{...state,minute:plan.day_start},plan,clockMinute:Math.min(Math.max(clockMinute,plan.day_start),plan.day_start+1440),enabled});
  if(!r.ok||!("needs" in r)||!("hunger" in r))return fail("invalid_day_projection");
  if(clockMinute<plan.day_start)continue;
  const cost=r.journal.filter(e=>e.status==="simulated_completed").reduce((n,e)=>n+e.cost_ore,0);spent+=cost;
  for(const k of Object.keys(totals))totals[k]+=r.totals[k];
  days.push({...r,spent_ore:cost,balance_ore:initial.balance_ore-spent});
  state={...state,minute:plan.day_start+1440,energy:r.needs.energy,social_need:r.needs.social_need,interests:r.needs.interests,hunger:r.hunger};
 }
 return {ok:true,candidate_id:candidate.candidate_id,name:candidate.name,days,totals,planned_cost_ore:plannedCost,spent_ore:spent,balance_ore:initial.balance_ore-spent,needs:days[days.length-1].needs,hunger:days[days.length-1].hunger,mode:"fictional_test_only",live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function rehearsalWeek(input){
 const {population,timeline,anchor,clockMinute,enabled}=input||{};
 const start=41760;
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<start||clockMinute>start+10080||!Array.isArray(population)||typeof timeline?.occurrences!=="function")return null;
 const before=rehearsalNeeds({...input,clockMinute:start});
 if(!before?.ok)return null;
 const specs=[
  {id:"candidate_public_b05_009",workStart:480,workEnd:990,mealCosts:[3500,6500,9000],balance:180000,energy:before.energy,need:before.social_need,interests:before.interests},
  {id:"candidate_private_b02_015",workStart:510,workEnd:1020,mealCosts:[4000,7500,10000],balance:220000,energy:75,need:50,interests:[{topic:"poesi",weight:85},{topic:"styrketrening",weight:80}]}
 ];
 try{
  const rows=[];
  for(const spec of specs){
   const candidate=population.find(p=>p.candidate_id===spec.id);
   if(!candidate)return null;
   const plans=[];
   for(let i=0;i<7;i++){
    const dayStart=start+i*1440,weekend=i>=5;
    const blocks=[];
    const add=(kind,s,e,label,cost=0,extra={})=>blocks.push({kind,start_minute:dayStart+s,end_minute:dayStart+e,label,cost_ore:cost,reviewed:true,...extra});
    add("sleep",0,weekend?480:420,"Søvn");add("meal",weekend?480:420,weekend?510:450,"Frokost",spec.mealCosts[0]);
    if(!weekend){
     add("travel",spec.workStart-30,spec.workStart,"Reise til jobb");
     add("work",spec.workStart,720,"Arbeid");add("meal",720,750,"Lunsj",spec.mealCosts[1]);
     add("work",750,spec.workEnd,"Arbeid");add("travel",spec.workEnd,spec.workEnd+30,"Reise hjem");
    }else add("meal",720,750,"Lunsj",spec.mealCosts[1]);
    const dinner=weekend?1020:spec.workEnd+30;add("meal",dinner,dinner+30,"Middag",spec.mealCosts[2]);
    add("sleep",1380,1440,"Søvn");
    const occurrences=timeline.occurrences([candidate],anchor,30+i,30+i);
    for(const o of occurrences){
     const topic=spec.interests.find(t=>o.activity===t.topic||o.activity.startsWith(t.topic)||(t.topic==="styrketrening"&&o.activity==="styrkeøkt"))?.topic;
     if(!topic||o.start_absolute_minute<dayStart||o.end_absolute_minute>dayStart+1440)return null;
     add("hobby",o.start_absolute_minute-dayStart,o.end_absolute_minute-dayStart,"Fiktiv egenaktivitet: "+o.activity,0,{topic,outcome:"neutral",routine_id:o.routine_id,venue_confirmed:false});
    }
    if(spec.id==="candidate_public_b05_009"&&i===0)add("hobby",1050,1110,"Lesing",0,{topic:"poesi",outcome:"positive"});
    blocks.sort((a,b)=>a.start_minute-b.start_minute);
    const filled=[];let cursor=dayStart;
    for(const b of blocks){
     if(b.start_minute<cursor)return null;
     if(b.start_minute>cursor)filled.push({kind:"rest",label:"Egentid",start_minute:cursor,end_minute:b.start_minute,cost_ore:0,reviewed:true});
     filled.push(b);cursor=b.end_minute;
    }
    if(cursor!==dayStart+1440)return null;
    plans.push({candidate_id:spec.id,mode:"fictional_test_only",reviewed:true,day_start:dayStart,activities:filled.map((e,j)=>({...e,id:"fixture_week_"+spec.id+"_"+i+"_"+j}))});
   }
   const result=weeklyRhythm({candidate,initial:{candidate_id:spec.id,mode:"fictional_test_only",reviewed:true,minute:start,energy:spec.energy,social_need:spec.need,hunger:30,interests:spec.interests,balance_ore:spec.balance},plans,clockMinute,enabled});
   if(!result.ok)return null;rows.push(result);
  }
  return {ok:true,rows,mode:"fictional_test_only",live_activation:false,charge_player:false};
 }catch(e){return null;}
}
/** @param {any} input */
function householdReferences(input){
 const {config,calculator,candidate,selection,enabled}=input||{};
 const fail=reason=>({ok:false,reason,live_activation:false});
 if(enabled!==true||!candidate?.candidate_id||typeof candidate.occupation!=="string"||selection?.reviewed!==true||selection.candidate_id!==candidate.candidate_id||config?.currency?.nokPerPC!==1||!Array.isArray(config.shopMeals)||!Array.isArray(config.shopProducts))return fail("not_ready");
 const cents=n=>typeof n==="number"&&Number.isSafeInteger(Math.round(n*100))&&n>=0&&Math.abs(n*100-Math.round(n*100))<0.000001?Math.round(n*100):null;
 try{
  const refs=calculator.costOfLivingScenario(config,{areaId:selection.areaId,rooms:selection.rooms,householdId:selection.householdId});
  const electricity=calculator.getElectricityProfile(config),transport=config.budget?.transport;
  if(!refs.ok||!electricity||cents(transport?.monthlyNok)===null||typeof transport.source!=="string"||!transport.source.startsWith("https://"))return fail("reference_unavailable");
  const meals=[],ids=new Set();
  for(const meal of config.shopMeals){
   if(!meal?.id||ids.has(meal.id)||!Array.isArray(meal.ingredients)||!meal.ingredients.length)return fail("invalid_recipe");
   ids.add(meal.id);let cost=0;const evidence=[];
   for(const ingredient of meal.ingredients){
    const matches=config.shopProducts.filter(p=>p.id===ingredient.productId),product=matches[0],price=cents(product?.priceNok);
    if(matches.length!==1||price===null||product.priceKind!=="dated_retail_reference_not_live_quote"||product.baseUnit!==ingredient.baseUnit||!Number.isSafeInteger(product.packageQuantity)||product.packageQuantity<=0||!Number.isSafeInteger(ingredient.amount)||ingredient.amount<=0||typeof product.sourceId!=="string"||!product.sourceId.startsWith("https://")||!Number.isFinite(Date.parse(product.checkedOn)))return fail("invalid_ingredient_reference");
    cost+=price*ingredient.amount/product.packageQuantity;
    evidence.push({product_id:product.id,source:product.sourceId,checked_on:product.checkedOn});
   }
   if(!Number.isSafeInteger(Math.round(cost)))return fail("invalid_cost");
   meals.push({meal_id:meal.id,title:meal.title,portion_cost_ore:Math.round(cost),evidence,kind:"ingredient_consumption_estimate_not_purchase"});
  }
  const rent=cents(refs.monthlyRentNok),food=cents(refs.monthlyFoodNok),power=cents(electricity.monthlyNok),transit=cents(transport.monthlyNok);
  if(rent===null||food===null||power===null||transit===null)return fail("invalid_reference");
  const total=rent+food+power+transit;
  if(!Number.isSafeInteger(total))return fail("invalid_total");
  const job=calculator.resolveSalaryJob(config,{roleTitle:candidate.occupation});
  const salary=job?calculator.preview(config,{employed:true,employmentPercent:100,jobId:job.id}):null;
  const net=salary?cents(salary.monthlyNet):null;
  return {ok:true,candidate_id:candidate.candidate_id,name:candidate.name,currency:"NOK",monthly:{rent_ore:rent,food_reference_ore:food,electricity_ore:power,transport_equivalent_ore:transit,partial_total_ore:total,net_salary_ore:net,partial_remainder_ore:net===null?null:net-total},salary_status:net===null?"exact_role_reference_missing":"reference_estimate",sources:{rent:refs.rentSource,food:refs.foodSource,electricity:electricity.source,transport:transport.source},meals,selection,excludes_other_costs:true,restaurant_prices_confirmed:false,mode:"fictional_test_only",live_activation:false,charge_player:false,persist:false};
 }catch(e){return fail("reference_unavailable");}
}
/** @param {any} input */
function restaurantPriceOption(input){
 const {response,restaurantId,dishName,nowMs,budgetOre,enabled}=input||{};
 if(enabled!==true||response?.status!=="DOCUMENTED_PUBLIC_MENUS"||response.realtimeAvailability!==false||response.city!=="Oslo"||!Array.isArray(response.results)||!Number.isFinite(nowMs)||!Number.isSafeInteger(budgetOre)||budgetOre<0)return null;
 const matches=response.results.filter(r=>r.restaurant?.id===restaurantId&&r.restaurant?.city==="Oslo"&&r.dish?.name===dishName&&r.dish.currency==="NOK"&&r.dish.priceKind==="exact"&&Number.isSafeInteger(r.dish.priceMinor)&&r.dish.priceMinor>0&&r.dish.priceMinor<=5000000&&typeof r.menu?.sourceUrl==="string"&&r.menu.sourceUrl.startsWith("https://")&&Date.parse(r.menu.observedAt)<=Date.parse(r.menu.lastCheckedAt)&&Date.parse(r.menu.lastCheckedAt)<=nowMs&&Date.parse(r.menu.freshUntil)>nowMs);
 if(matches.length!==1)return null;
 const r=matches[0];
 return {restaurant_id:restaurantId,dish_name:dishName,price_ore:r.dish.priceMinor,source_url:r.menu.sourceUrl,observed_at:r.menu.observedAt,within_budget:r.dish.priceMinor<=budgetOre,status:"price_review_only",availability_confirmed:false,send_invitation:false,charge_player:false,live_activation:false};
}
/** @param {any} input */
function rehearsalHouseholds(input){
 const {source,config,calculator,weeklyRhythm,enabled}=input||{};
 if(enabled!==true||!weeklyRhythm?.ok||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people),rows=[];
 for(const row of weeklyRhythm.rows){
  const candidate=people.find(p=>p.candidate_id===row.candidate_id);
  const result=householdReferences({config,calculator,candidate,enabled,selection:{candidate_id:row.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:row.candidate_id==="candidate_public_b05_009"?1:2,householdId:"one_adult"}});
  if(!result.ok)return null;rows.push(result);
 }
 return {ok:true,rows,live_activation:false,charge_player:false};
}
/** @param {any} input */
function monthlyHousehold(input){
 const {candidate,household,config,calculator,profile,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,entries:[],live_activation:false});
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 const start=27360,end=72000;
 if(enabled!==true||!candidate?.candidate_id||!household?.ok||household.candidate_id!==candidate.candidate_id||profile?.candidate_id!==candidate.candidate_id||profile.role!==candidate.occupation||profile.reviewed!==true||profile.mode!=="fictional_test_only"||!int(clockMinute)||clockMinute<start||clockMinute>end||!int(profile.opening_ore)||!int(profile.gross_monthly_nok)||profile.gross_monthly_nok===0||!int(profile.pay_day)||profile.pay_day<1||profile.pay_day>31||!((profile.source==="https://www.ssb.no/statbank/table/11418/"&&profile.reference_year===2025&&["occupation_group_median","broader_occupation_proxy_median"].includes(profile.reference_kind))||(profile.reference_kind==="conditional_tariff_scenario"&&profile.reference_year===2026&&candidate.candidate_id==="candidate_private_b02_011"&&candidate.occupation==="Butikkmedarbeider"&&config?.job?.id==="retail_assistant_tariff_1"&&config.job.roleTitle==="Ekspeditør / butikkmedarbeider"&&config.job.employmentPercent===100&&profile.source==="https://www.virke.no/tariff-og-lonn/finn-tariffavtale/landsoverenskomsten-hk/"&&profile.source===config.job.source&&profile.gross_monthly_nok===config.job.grossMonthlyNok))||typeof calculator?.preview!=="function")return fail("not_ready");
 try{
  // NPC-only calculator input; does not mutate shared job catalogue or player wallet.
  const job={id:"npc_salary_"+candidate.candidate_id,careerId:"npc_reference",roleTitle:candidate.occupation,grossMonthlyNok:profile.gross_monthly_nok,source:profile.source};
  const estimate=calculator.preview({...config,job,jobs:[]},{employed:true,employmentPercent:100,jobId:job.id});
  const salary=Math.round(estimate.monthlyNet*100),tax=Math.round(estimate.monthlyTax*100);
  const m=household.monthly,transport=Math.round(config.budget.transport.priceNok*100);
  if(![salary,tax,m.rent_ore,m.electricity_ore,m.food_reference_ore,transport].every(int)||salary+tax!==profile.gross_monthly_nok*100)return fail("invalid_amount");
  // Food is a reserved envelope, not a second debit for the existing weekly meal journal.
  // Opening balance, due dates and employment are authored simulation assumptions.
  const at=(day,hour=9)=>start+(day-1)*1440+hour*60;
  const schedule=[
   {id:"rent",kind:"bill",label:"Husleie",minute:at(1),amount_ore:m.rent_ore},
   {id:"transport",kind:"bill",label:"30-dagers transportbillett",minute:at(1,10),amount_ore:transport},
   {id:"salary",kind:"income",label:"Modellert nettolønn",minute:at(profile.pay_day,8),amount_ore:salary},
   {id:"electricity",kind:"bill",label:"Strømreferanse",minute:at(20),amount_ore:m.electricity_ore}
  ].sort((a,b)=>a.minute-b.minute||a.id.localeCompare(b.id));
  let balance=profile.opening_ore,received=0,paid=0,unpaid=0;
  const entries=[];
  for(const e of schedule){
   let status="planned";
   if(e.minute<=clockMinute){
    if(e.kind==="income"){balance+=e.amount_ore;received+=e.amount_ore;status="simulated_received";}
    else if(e.amount_ore<=balance){balance-=e.amount_ore;paid+=e.amount_ore;status="simulated_paid";}
    else{unpaid+=e.amount_ore;status="unpaid";}
   }
   if(![balance,received,paid,unpaid].every(int))return fail("invalid_balance");
   entries.push({...e,id:candidate.candidate_id+":2027-01:"+e.id,status});
  }
  const futureBills=entries.filter(e=>e.kind==="bill"&&e.status==="planned").reduce((s,e)=>s+e.amount_ore,0);
  const protected_ore=m.food_reference_ore+futureBills+unpaid;
  if(!int(protected_ore))return fail("invalid_reserve");
  return {ok:true,candidate_id:candidate.candidate_id,name:candidate.name,month:"2027-01",profile,opening_ore:profile.opening_ore,gross_salary_ore:profile.gross_monthly_nok*100,estimated_tax_ore:tax,net_salary_ore:salary,received_ore:received,paid_ore:paid,unpaid_ore:unpaid,balance_ore:balance,food_reserved_ore:m.food_reference_ore,future_bills_ore:futureBills,discretionary_ceiling_ore:Math.max(0,balance-protected_ore),entries,reference_tax_year:config.referenceYear,mode:"fictional_test_only",live_activation:false,persist:false,charge_player:false};
 }catch(e){return fail("month_unavailable");}
}
/** @param {any} input */
function rehearsalMonth(input){
 const {source,config,calculator,clockMinute,anchor,enabled}=input||{};
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<27360||clockMinute>72000||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people);
 const common={reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025};
 const specs=[
  {...common,candidate_id:"candidate_public_b05_009",role:"Politisk rådgiver",occupation_code:"2422",reference_label:"Høyere saksbehandlere i offentlig og privat virksomhet",reference_kind:"broader_occupation_proxy_median",gross_monthly_nok:61630,pay_day:12,opening_ore:1800000,rooms:1},
  {...common,candidate_id:"candidate_private_b02_015",role:"Advokat",occupation_code:"2611",reference_label:"Jurister og advokater",reference_kind:"occupation_group_median",gross_monthly_nok:80830,pay_day:25,opening_ore:2200000,rooms:2}
 ];
 const rows=[];
 for(const profile of specs){
  const candidate=people.find(p=>p.candidate_id===profile.candidate_id);
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:profile.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:profile.rooms,householdId:"one_adult"}});
  const r=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!r.ok)return null;rows.push(r);
 }
 return {ok:true,rows,mode:"fictional_test_only",live_activation:false,charge_player:false};
}
/** @param {any} input */
function foodLedger(input){
 const {config,monthly,requests,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,live_activation:false});
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 if(enabled!==true||monthly?.ok!==true||monthly.mode!=="fictional_test_only"||monthly.live_activation!==false||!int(monthly.opening_ore)||!int(monthly.food_reserved_ore)||!Array.isArray(monthly.entries)||!Array.isArray(requests)||!int(clockMinute)||clockMinute<27360||clockMinute>72000||!Array.isArray(config?.shopProducts)||!Array.isArray(config?.shopMeals))return fail("not_ready");
 const products=new Map(),recipes=new Map(),seen=new Set();
 for(const p of config.shopProducts){
  const price=Math.round(p.priceNok*100);
  if(typeof p.id!=="string"||products.has(p.id)||!int(price)||price<=0||Math.abs(p.priceNok*100-price)>0.000001||!int(p.packageQuantity)||p.packageQuantity===0||!["g","ml"].includes(p.baseUnit)||p.priceKind!=="dated_retail_reference_not_live_quote"||typeof p.sourceId!=="string"||!p.sourceId.startsWith("https://")||!Number.isFinite(Date.parse(p.checkedOn)))return fail("invalid_product");
  products.set(p.id,{...p,price_ore:price});
 }
 for(const m of config.shopMeals){
  if(typeof m.id!=="string"||recipes.has(m.id)||!Array.isArray(m.ingredients)||!m.ingredients.length||new Set(m.ingredients.map(i=>i.productId)).size!==m.ingredients.length||m.ingredients.some(i=>!products.has(i.productId)||products.get(i.productId).baseUnit!==i.baseUnit||!int(i.amount)||i.amount===0))return fail("invalid_recipe");
  recipes.set(m.id,m);
 }
 const events=[];
 for(const e of monthly.entries){
  if(typeof e.id!=="string"||seen.has(e.id)||!["bill","income"].includes(e.kind)||!int(e.amount_ore)||!int(e.minute)||e.minute<27360||e.minute>=72000)return fail("invalid_month_entry");
  seen.add(e.id);events.push(e);
 }
 const slots=new Set();
 for(const r of requests){
  if(r?.candidate_id!==monthly.candidate_id||r.mode!=="fictional_test_only"||r.reviewed!==true||typeof r.id!=="string"||seen.has(r.id)||!int(r.minute)||r.minute<27360||r.minute>=72000||slots.has(r.minute)||!Array.isArray(r.recipe_ids)||!r.recipe_ids.length||new Set(r.recipe_ids).size!==r.recipe_ids.length||r.recipe_ids.some(id=>!recipes.has(id)))return fail("invalid_meal_request");
  seen.add(r.id);slots.add(r.minute);events.push({...r,kind:"meal"});
 }
 events.sort((a,b)=>a.minute-b.minute||(a.kind==="meal"?1:0)-(b.kind==="meal"?1:0)||a.id.localeCompare(b.id));
 let balance=monthly.opening_ore,received=0,bills=0,unpaid=0,spent=0,completed=0;
 const stock=new Map(),journal=[],purchases=[];
 for(const e of events){
  if(e.minute>clockMinute)break;
  if(e.kind==="income"){balance+=e.amount_ore;received+=e.amount_ore;continue;}
  if(e.kind==="bill"){if(balance>=e.amount_ore){balance-=e.amount_ore;bills+=e.amount_ore;}else unpaid+=e.amount_ore;continue;}
  const protectedBills=unpaid+events.filter(x=>x.kind==="bill"&&x.minute>e.minute).reduce((s,x)=>s+x.amount_ore,0);
  const available=Math.max(0,Math.min(monthly.food_reserved_ore-spent,balance-protectedBills));
  let selected=null;
  for(const id of e.recipe_ids){
   const recipe=recipes.get(id),basket=[];let price=0;
   for(const i of recipe.ingredients){
    const p=products.get(i.productId),quantity=Math.ceil(Math.max(0,i.amount-(stock.get(p.id)||0))/p.packageQuantity);
    if(quantity){price+=quantity*p.price_ore;basket.push({product_id:p.id,title:p.title,packages:quantity,amount:quantity*p.packageQuantity,base_unit:p.baseUnit,cost_ore:quantity*p.price_ore,source:p.sourceId,checked_on:p.checkedOn});}
   }
   if(!int(price))return fail("invalid_purchase");
   if(price<=available){selected={recipe,basket,price};break;}
  }
  if(!selected){journal.push({id:e.id,minute:e.minute,status:"held_insufficient_food_budget",purchase_ore:0});continue;}
  // All-or-nothing basket: no debit or inventory mutation before affordability.
  for(const b of selected.basket){stock.set(b.product_id,(stock.get(b.product_id)||0)+b.amount);purchases.push({...b,meal_request_id:e.id,minute:e.minute});}
  for(const i of selected.recipe.ingredients)stock.set(i.productId,stock.get(i.productId)-i.amount);
  balance-=selected.price;spent+=selected.price;completed++;
  if(!int(balance)||!int(spent)||[...stock.values()].some(n=>!int(n)))return fail("invalid_state");
  journal.push({id:e.id,minute:e.minute,status:"simulated_completed",recipe_id:selected.recipe.id,title:selected.recipe.title,purchase_ore:selected.price});
 }
 const futureBills=events.filter(e=>e.kind==="bill"&&e.minute>clockMinute).reduce((s,e)=>s+e.amount_ore,0);
 const remaining=monthly.food_reserved_ore-spent;
 if(![balance,received,bills,unpaid,spent,remaining].every(int)||balance!==monthly.opening_ore+received-bills-spent)return fail("invalid_balance");
 return {ok:true,candidate_id:monthly.candidate_id,name:monthly.name,clockMinute,opening_ore:monthly.opening_ore,balance_ore:balance,received_ore:received,bills_paid_ore:bills,unpaid_ore:unpaid,food_spent_ore:spent,food_remaining_ore:remaining,food_available_ore:Math.max(0,Math.min(remaining,balance-unpaid-futureBills)),discretionary_ceiling_ore:Math.max(0,balance-unpaid-futureBills-remaining),completed_count:completed,request_count:requests.length,journal,purchases,stock:[...stock].filter(([id,n])=>n>0).map(([id,n])=>({product_id:id,title:products.get(id).title,amount:n,base_unit:products.get(id).baseUnit})),mode:"fictional_test_only",live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function rehearsalFood(input){
 const {config,monthlyHouseholds,clockMinute,enabled}=input||{};
 if(enabled!==true||!monthlyHouseholds?.ok||!Number.isSafeInteger(clockMinute)||clockMinute<41760||clockMinute>72000)return null;
 const rows=[];
 for(const monthly of monthlyHouseholds.rows){
  const sunniva=monthly.candidate_id==="candidate_public_b05_009";
  if(!sunniva&&monthly.candidate_id!=="candidate_private_b02_015")return null;
  const requests=[];
  for(let d=0;d<7;d++){
   const start=41760+d*1440;
   const recipes=[sunniva?"oats-with-milk":"oats-milk-banana",d%2===0?"pasta-lentils-carrot":"rice-lentils-tomato-onion",d%2===0?"rice-lentils-tomato-onion":"pasta-tomato-onion"];
   for(const [i,offset] of [(d>=5?510:450),750,(sunniva||d>=5?1050:1080)].entries())requests.push({id:monthly.candidate_id+":meal:"+d+":"+i,candidate_id:monthly.candidate_id,mode:"fictional_test_only",reviewed:true,minute:start+offset,recipe_ids:[recipes[i]]});
  }
  const r=foodLedger({config,monthly,requests,clockMinute,enabled});
  if(!r.ok)return null;rows.push(r);
 }
 return {ok:true,rows,mode:"fictional_test_only",live_activation:false,charge_player:false};
}
/** @param {any} input */
function compareFoodQuote(input){
 const {ledger,response,restaurantId,dishName,nowMs,homeCostOre,enabled}=input||{};
 if(enabled!==true||!ledger?.ok||ledger.mode!=="fictional_test_only"||ledger.live_activation!==false||!Number.isSafeInteger(homeCostOre)||homeCostOre<0)return null;
 const quote=restaurantPriceOption({response,restaurantId,dishName,nowMs,budgetOre:ledger.food_available_ore,enabled});
 if(!quote)return null;
 return {ok:true,home_ingredient_cost_ore:homeCostOre,restaurant:quote,preference:quote.within_budget&&quote.price_ore<=homeCostOre?"restaurant_review_only":"home_review_only",live_activation:false,charge_player:false,send_invitation:false};
}
/** @param {any} input */
function restaurantMeeting(input){
 const {storage,anchor,clockMinute,population,timeline,network,food,enabled,menu}=input||{};
 const fail=reason=>({ok:false,reason,interactions:[],payments:[],live_activation:false,send_invitation:false});
 const ids=["candidate_private_b02_015","candidate_public_b05_009"],decision=51840,start=57240,end=57300;
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<decision||clockMinute>72000||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function"||!Array.isArray(population)||typeof timeline?.occurrences!=="function"||!network?.ok||network.live_activation!==false||!food?.ok||!Array.isArray(food.rows))return fail("not_ready");
 try{
  const members=ids.map(id=>population.find(p=>p.candidate_id===id));
  const relation=network.relations.find(r=>r.members?.map(m=>m.candidate_id).sort().join("|")===ids.join("|")&&r.relationshipLevel>=2&&r.historyCount>=2);
  if(members.some(m=>!m)||!relation)return fail("relationship_missing");
  const slots=timeline.occurrences(members,anchor,40,40);
  if(slots.some(o=>o.start_absolute_minute<end+30&&o.end_absolute_minute>start-30))return fail("routine_conflict");
  // Explicit authored consent and availability for this fictional visit only.
  // Fixture amounts are NOT Fysen quotes or an actual venue menu.
  const orders=ids.map((id,i)=>({candidate_id:id,dish_name:i===0?"Testrett A":"Testrett B",price_ore:i===0?31500:28500}));
  const plan={schema:"npc_restaurant_meeting_v1",id:"fixture_restaurant_20270121",mode:"fictional_test_only",price_kind:"synthetic_test_only",place_id:"cafe_engebret",members:ids,initiator_id:ids[0],consenting_ids:ids,start_minute:start,end_minute:end,orders,live_activation:false,send_invitation:false};
  if(menu!=="explicit_fixture_only")return fail("documented_menu_required");
  const key="hg_civi_population_restaurant_v1:"+anchor,doneKey=key+":completed",serialized=JSON.stringify(plan);
  const payments=orders.map(o=>({id:plan.id+":"+o.candidate_id,candidate_id:o.candidate_id,amount_ore:o.price_ore,minute:end,mode:"fictional_test_only",charge_player:false}));
  const interactions=[{id:plan.id,members:ids,mode:"fictional_test_only",initiator_id:ids[0],respondent_id:ids[1],start_minute:start,end_minute:end,location_id:"place:cafe_engebret",topic:"poesi",response:"reply",completed:true,availability_reviewed:true,player_required:false}];
  const completion=JSON.stringify({payments,interactions});
  let raw=storage.getItem(key),done=storage.getItem(doneKey);
  const affordable=orders.every(o=>{const rows=food.rows.filter(r=>r.candidate_id===o.candidate_id);return rows.length===1&&rows[0].ok&&rows[0].mode==="fictional_test_only"&&rows[0].clockMinute===clockMinute&&Number.isSafeInteger(rows[0].food_available_ore)&&rows[0].food_available_ore>=o.price_ore;});
  if(raw===null){
   if(done!==null||clockMinute>=start-30)return fail("no_prior_agreement");
   if(!affordable)return fail("insufficient_budget");
   storage.setItem(key,serialized);raw=storage.getItem(key);
  }
  if(raw!==serialized)return fail("agreement_invalid");
  if(done!==null){
   if(done!==completion||clockMinute<end)return fail("completion_invalid");
   return {ok:true,status:"completed",plan,payments,interactions,live_activation:false,send_invitation:false};
  }
  if(clockMinute<end)return {ok:true,status:clockMinute<start?"agreed":"in_progress",plan,payments:[],interactions:[],live_activation:false,send_invitation:false};
  if(clockMinute>=end+5)return fail("missed_visit");
  if(!affordable)return fail("insufficient_budget");
  if(storage.getItem(doneKey)!==null)return fail("storage_changed");
  storage.setItem(doneKey,completion);
  if(storage.getItem(doneKey)!==completion)return fail("write_failed");
  return {ok:true,status:"completed",plan,payments,interactions,live_activation:false,send_invitation:false};
 }catch(e){return fail("restaurant_unavailable");}
}
/** @param {any} input */
function restaurantFoodProjection(input){
 const {food,visit,enabled}=input||{};
 if(enabled!==true||!food?.ok||!Array.isArray(food.rows)||!visit?.ok||visit.status!=="completed"||visit.plan?.mode!=="fictional_test_only"||!Array.isArray(visit.payments)||visit.payments.length!==visit.plan.members.length)return null;
 const ids=new Set(),rows=[];
 for(const payment of visit.payments){
  if(!payment||ids.has(payment.candidate_id)||!visit.plan.members.includes(payment.candidate_id)||!Number.isSafeInteger(payment.amount_ore)||payment.amount_ore<=0||payment.minute!==visit.plan.end_minute||payment.charge_player!==false)return null;
  ids.add(payment.candidate_id);
 }
 for(const r of food.rows){
  const payment=visit.payments.find(p=>p.candidate_id===r.candidate_id);
  if(!payment){rows.push(r);continue;}
  if(r.clockMinute<payment.minute||payment.amount_ore>r.food_available_ore||payment.amount_ore>r.food_remaining_ore||payment.amount_ore>r.balance_ore)return null;
  rows.push({...r,balance_ore:r.balance_ore-payment.amount_ore,food_remaining_ore:r.food_remaining_ore-payment.amount_ore,food_available_ore:r.food_available_ore-payment.amount_ore,restaurant_spent_ore:payment.amount_ore,food_spent_total_ore:r.food_spent_ore+payment.amount_ore});
 }
 if([...ids].some(id=>rows.filter(r=>r.candidate_id===id).length!==1))return null;
 return {ok:true,rows,live_activation:false,charge_player:false,persist:false};
}
/** @param {any} input */
function restaurantChoices(input){
 const {population,groups,menus,preferences,enabled}=input||{};
 const fail=reason=>({ok:false,reason,groups:[],live_activation:false});
 if(enabled!==true||!Array.isArray(population)||!Array.isArray(groups)||!Array.isArray(menus)||!Array.isArray(preferences))return fail("not_ready");
 const int=n=>Number.isSafeInteger(n)&&n>=0,people=new Map(),prefs=new Map(),venues=new Map(),groupIds=new Set();
 for(const p of population){if(typeof p?.candidate_id!=="string"||people.has(p.candidate_id))return fail("invalid_population");people.set(p.candidate_id,p);}
 for(const p of preferences){
  if(!people.has(p?.candidate_id)||prefs.has(p.candidate_id)||p.reviewed!==true||!int(p.max_ore)||!Array.isArray(p.ranked_tags)||!p.ranked_tags.length||new Set(p.ranked_tags).size!==p.ranked_tags.length||p.ranked_tags.some(t=>typeof t!=="string"||!t))return fail("invalid_preference");
  prefs.set(p.candidate_id,p);
 }
 for(const m of menus){
  if(typeof m?.venue_id!=="string"||venues.has(m.venue_id)||typeof m.name!=="string"||m.evidence_kind!=="seasonal_source_reference"||typeof m.source_url!=="string"||!m.source_url.startsWith("https://")||!Number.isFinite(Date.parse(m.reviewed_on))||typeof m.menu_period!=="string"||!Array.isArray(m.dishes)||!m.dishes.length)return fail("invalid_menu");
  const ids=new Set();
  for(const d of m.dishes){if(typeof d.id!=="string"||ids.has(d.id)||typeof d.name!=="string"||!int(d.price_ore)||d.price_ore<=0||d.currency!=="NOK"||d.price_kind!=="exact"||!Array.isArray(d.tags)||!d.tags.length||d.tags.some(t=>typeof t!=="string"||!t))return fail("invalid_dish");ids.add(d.id);}
  venues.set(m.venue_id,m);
 }
 const results=[];
 for(const g of groups){
  if(typeof g?.id!=="string"||groupIds.has(g.id)||g.mode!=="fictional_test_only"||g.reviewed!==true||!Array.isArray(g.member_ids)||g.member_ids.length<2||new Set(g.member_ids).size!==g.member_ids.length||g.member_ids.some(id=>!prefs.has(id)))return fail("invalid_group");
  groupIds.add(g.id);
  const candidates=[],held=[];
  for(const m of venues.values()){
   const orders=[];
   for(const id of g.member_ids){
    const p=prefs.get(id);
    const options=m.dishes.filter(d=>d.price_ore<=p.max_ore).map(d=>({d,rank:p.ranked_tags.findIndex(t=>d.tags.includes(t))})).filter(x=>x.rank>=0).sort((a,b)=>a.rank-b.rank||a.d.price_ore-b.d.price_ore||a.d.id.localeCompare(b.d.id));
    if(!options.length)break;
    const {d,rank}=options[0];orders.push({candidate_id:id,name:people.get(id).name,dish_id:d.id,dish_name:d.name,price_ore:d.price_ore,preference_rank:rank});
   }
   if(orders.length!==g.member_ids.length){held.push({venue_id:m.venue_id,reason:"no_affordable_preferred_dish_for_every_member"});continue;}
   const total=orders.reduce((s,o)=>s+o.price_ore,0),rank=orders.reduce((s,o)=>s+o.preference_rank,0);
   if(!int(total)||!int(rank))return fail("invalid_total");
   candidates.push({venue_id:m.venue_id,name:m.name,source_url:m.source_url,menu_period:m.menu_period,orders,total_ore:total,preference_penalty:rank,availability_confirmed:false,price_current:false});
  }
  candidates.sort((a,b)=>a.preference_penalty-b.preference_penalty||a.total_ore-b.total_ore||a.venue_id.localeCompare(b.venue_id));
  results.push({id:g.id,member_ids:g.member_ids,preferred:candidates[0]||null,candidates,held,status:"historical_price_review_only"});
 }
 return {ok:true,groups:results,live_activation:false,send_invitation:false,charge_player:false,persist:false};
}
/** @param {any} input */
function rehearsalRestaurantChoices(input){
 const {population,network,food,clockMinute,enabled}=input||{};
 if(enabled!==true||!network?.ok||network.live_activation!==false||!Array.isArray(network.relations)||!food?.ok||!Array.isArray(food.rows)||!Number.isSafeInteger(clockMinute)||clockMinute<51840||clockMinute>72000)return null;
 const ids=["candidate_private_b02_015","candidate_public_b05_009"];
 if(!network.relations.some(r=>r.members?.map(m=>m.candidate_id).sort().join("|")===ids.join("|")&&r.relationshipLevel>=2&&r.historyCount>=2))return null;
 const caps=ids.map((id,i)=>{const r=food.rows.find(r=>r.candidate_id===id);return r?.ok&&r.clockMinute===clockMinute&&Number.isSafeInteger(r.food_available_ore)?Math.min(r.food_available_ore,i===0?45000:30000):null;});
 if(caps.some(c=>c===null))return null;
 // Hand-reviewed historic menu snapshots, not Fysen responses or current January prices.
 // Preferences are authored fictional test choices; not dietary or allergy claims.
 const menus=[
  {venue_id:"cafe_engebret",name:"Café Engebret",source_url:"https://kristian-andaur-nldw-engebret.squarespace.com/lunsj-meny",reviewed_on:"2026-12-13",menu_period:"Oktober 2026 – lunsj",evidence_kind:"seasonal_source_reference",dishes:[
   {id:"fish_soup",name:"Fisk- og skalldyrsuppe",price_ore:28500,tags:["fish","seafood"]},
   {id:"shrimp",name:"Rekesmørbrød",price_ore:31500,tags:["seafood"]},
   {id:"steak",name:"Biffsmørbrød",price_ore:34500,tags:["meat"]}
  ]},
  {venue_id:"lorry",name:"Lorry",source_url:"https://lorry.no/meny/julelunsj",reviewed_on:"2026-12-13",menu_period:"Julelunsj 2026",evidence_kind:"seasonal_source_reference",dishes:[
   {id:"salmon",name:"Røkelaks",price_ore:29000,tags:["fish"]},
   {id:"skagen",name:"Skagensmørbrød",price_ore:29000,tags:["seafood"]},
   {id:"vegetarian",name:"Vegetarisk juletallerken",price_ore:43500,tags:["vegetarian"]}
  ]}
 ].map(m=>({...m,dishes:m.dishes.map(d=>({...d,currency:"NOK",price_kind:"exact"}))}));
 const groups=[{id:"poetry_pair_lunch_review",member_ids:ids,reviewed:true,mode:"fictional_test_only"}];
 const preferences=ids.map((id,i)=>({candidate_id:id,reviewed:true,max_ore:caps[i],ranked_tags:i===0?["vegetarian","seafood","fish"]:["fish","seafood"]}));
 const birdIds=["candidate_academic_b03_011","candidate_health_b04_007"];
 if(input.expandedFood?.ok&&network.relations.some(r=>r.members?.map(m=>m.candidate_id).sort().join("|")===birdIds.join("|")&&r.relationshipLevel>=2&&r.historyCount>=2)){
  const birdCaps=birdIds.map((id,i)=>{const row=input.expandedFood.rows.find(r=>r.candidate_id===id);return row?.ok&&row.clockMinute===clockMinute&&Number.isSafeInteger(row.food_available_ore)?Math.min(row.food_available_ore,i===0?30000:35000):null;});
  if(birdCaps.every(c=>c!==null)){
   groups.push({id:"bird_pair_lunch_review",member_ids:birdIds,reviewed:true,mode:"fictional_test_only"});
   preferences.push(...birdIds.map((id,i)=>({candidate_id:id,reviewed:true,max_ore:birdCaps[i],ranked_tags:i===0?["fish","seafood"]:["meat","fish"]})));
  }
 }
 return restaurantChoices({population,groups,menus,preferences,enabled});
}
/** @param {any} input */
function expandedMonth(input){
 const {source,config,calculator,clockMinute,anchor,enabled}=input||{};
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<27360||clockMinute>72000||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people);
 const common={reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025};
 const specs=[
  {...common,candidate_id:"candidate_private_b02_003",role:"Regnskapsfører",occupation_code:"3313",reference_label:"Regnskapsførere",reference_kind:"occupation_group_median",gross_monthly_nok:61500,pay_day:15,opening_ore:1800000,rooms:2},
  {...common,candidate_id:"candidate_health_b04_006",role:"Fysioterapeut",occupation_code:"2264",reference_label:"Fysioterapeuter",reference_kind:"occupation_group_median",gross_monthly_nok:54350,pay_day:12,opening_ore:1200000,rooms:1},
  {...common,candidate_id:"candidate_academic_b03_011",role:"Professor",occupation_code:"2310",reference_label:"Universitets- og høyskolelektorer/-lærere",reference_kind:"broader_occupation_proxy_median",gross_monthly_nok:62740,pay_day:12,opening_ore:2000000,rooms:2},
  {...common,candidate_id:"candidate_health_b04_007",role:"Fastlege",occupation_code:"2211",reference_label:"Allmennpraktiserende leger",reference_kind:"broader_occupation_proxy_median",gross_monthly_nok:83080,pay_day:25,opening_ore:2400000,rooms:2}
 ];
 const rows=[];
 for(const profile of specs){
  const matches=people.filter(p=>p.candidate_id===profile.candidate_id);
  if(matches.length!==1)return null;
  const candidate=matches[0];
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:profile.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:profile.rooms,householdId:"one_adult"}});
  const r=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!r.ok)return null;rows.push(r);
 }
 return {ok:true,rows,mode:"fictional_test_only",live_activation:false,charge_player:false};
}
/** @param {any} input */
function expandedFood(input){
 const {config,expanded,clockMinute,enabled}=input||{};
 if(enabled!==true||!expanded?.ok||!Array.isArray(expanded.rows)||!Number.isSafeInteger(clockMinute)||clockMinute<41760||clockMinute>72000)return null;
 const rows=[];
 for(const monthly of expanded.rows){
  const preference={
   candidate_private_b02_003:["oats-with-milk","pasta-tomato-onion","rice-lentils-tomato-onion"],
   candidate_health_b04_006:["oats-with-milk","pasta-lentils-carrot","pasta-tomato-onion"],
   candidate_academic_b03_011:["oats-milk-banana","rice-lentils-tomato-onion","pasta-lentils-carrot"],
   candidate_health_b04_007:["oats-milk-banana","pasta-lentils-carrot","rice-lentils-tomato-onion"]
  }[monthly.candidate_id];
  if(!preference)return null;
  const requests=[];
  // Separate bounded food-budget rehearsal, not a verified work/attendance schedule.
  for(let d=0;d<7;d++)for(const [i,offset] of [480,780,1140].entries()){
   const first=preference[i],fallback=i===0?"oats-with-milk":"pasta-tomato-onion";
   requests.push({id:monthly.candidate_id+":expanded_meal:"+d+":"+i,candidate_id:monthly.candidate_id,mode:"fictional_test_only",reviewed:true,minute:41760+d*1440+offset,recipe_ids:[...new Set([first,fallback])]});
  }
  const r=foodLedger({config,monthly,requests,clockMinute,enabled});
  if(!r.ok)return null;rows.push(r);
 }
 return {ok:true,rows,mode:"fictional_test_only",live_activation:false,charge_player:false};
}
/** @param {number} annualNok */
function pensionOnly2026(annualNok){
 // Annualised 2026 pension-only illustration, full-year/full-degree tax credit,
 // ordinary mainland taxation; no other income, assets or special deductions.
 const deduction=Math.min(annualNok*0.40,75400);
 const ordinary=Math.max(0,annualNok-deduction-114540)*0.22;
 const insurance=Math.min(annualNok*0.051,Math.max(0,annualNok-99650)*0.25);
 const bands=[[226100,0.017],[318300,0.04],[725050,0.137],[980100,0.168],[1467200,0.178]];
 const bracket=bands.reduce((sum,[floor,rate],i)=>sum+Math.max(0,Math.min(annualNok,bands[i+1]?.[0]??annualNok)-floor)*rate,0);
 const credit=Math.max(0,39100-Math.max(0,Math.min(annualNok,437100)-294200)*0.191-Math.max(0,annualNok-437100)*0.06);
 const tax=Math.round(Math.max(0,ordinary+insurance+bracket-credit)*100);
 return {annual_gross_ore:annualNok*100,annual_tax_ore:tax,annual_net_ore:annualNok*100-tax,monthly_net_equivalent_ore:Math.round((annualNok*100-tax)/12)};
}
/** @param {any} input */
function conditionalEducationPensionBudgets(input){
 const {source,config,calculator,enabled}=input||{};
 if(enabled!==true||config?.referenceYear!==2026||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people);
 const specs=[
  {id:"candidate_private_b02_009",role:"Masterstudent i geografi",age:25,kind:"student_loan"},
  {id:"candidate_private_b02_021",role:"Student i sosialt arbeid",age:23,kind:"student_loan"},
  {id:"candidate_private_b02_020",role:"Pensjonert mekaniker",age:67,kind:"pension",rates:[[1958,277425],[1959,272697]]},
  {id:"candidate_private_b02_023",role:"Pensjonert forsker",age:70,kind:"pension",rates:[[1955,291607],[1956,286880]]}
 ];
 const rows=[];
 for(const spec of specs){
  const matches=people.filter(p=>p.candidate_id===spec.id&&p.occupation===spec.role&&p.age===spec.age);
  if(matches.length!==1)return null;
  const candidate=matches[0];
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.id,reviewed:true,areaId:"oslo_baerum",rooms:1,householdId:"one_adult"}});
  if(!household.ok)return null;
  const cost=household.monthly.partial_total_ore;
  const base={candidate_id:spec.id,name:candidate.name,kind:spec.kind,partial_cost_ore:cost,household_sources:household.sources,household_assumption:"fictional_one_adult_one_room_oslo_baerum",mode:"conditional_budget_only",eligibility_confirmed:false,live_activation:false,persist:false,charge_player:false};
  if(spec.kind==="student_loan"){
   const annual=17036800,average=Math.round(annual/12);
   rows.push({...base,study_year:"2026-2027",loan_ore:annual,support_months:11,average_budget_month_ore:average,partial_remainder_ore:average-cost,grant_booked_ore:0,debt_if_no_conversion_ore:annual,actual_disbursement_schedule:null,source:"https://lanekassen.no/nb-NO/regelverk/tildeling/del3-kapittel11/voksen-student-i-norge/",schedule_source:"https://lanekassen.no/nb-NO/hjelp-og-kontakt/nar-kommer-pengene/",conditions:["full_time","approved_application","no_grant_assumed"]});
  }else{
   const alternatives=spec.rates.map(([birth_year,annual])=>({...pensionOnly2026(annual),birth_year,partial_remainder_ore:pensionOnly2026(annual).monthly_net_equivalent_ore-cost}));
   rows.push({...base,alternatives,rate_effective:"2026-05-01",tax_reference_year:2026,source:"https://www.nav.no/alderspensjon",tax_source:"https://www.skatteetaten.no/satser/skattefradrag-for-pensjonsinntekt/?year=2026",deduction_source:"https://www.skatteetaten.no/satser/minstefradrag/?year=2026",insurance_source:"https://www.skatteetaten.no/satser/trygdeavgift/?year=2026",conditions:["single","full_insurance_period","full_pension","only_pension_income","annualised_current_rate_not_actual_2026_payout"]});
  }
 }
 const liv=people.find(p=>p.candidate_id==="candidate_private_b02_007"&&p.occupation==="Pensjonert lærer"&&p.age===61);
 if(!liv)return null;
 return {rows,held:[{candidate_id:liv.candidate_id,name:liv.name,reason:"age_61_retirement_status_not_pension_entitlement"}],live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function conditionalBusinessBenefitBudgets(input){
 const {source,config,calculator,enabled}=input||{};
 if(enabled!==true||config?.referenceYear!==2026||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people);
 // Illustrative sensitivity inputs only, not market rates, booked orders or real earnings.
 // Amounts are VAT-exclusive; no registration status, VAT liability or actual tax is assumed.
 const specs=[
  {id:"candidate_private_b02_006",role:"Selvstendig illustratør",stream:"illustration_commissions",values:[[12000,6000,4000],[35000,30000,6000],[60000,55000,10000]]},
  {id:"candidate_culture_b06_001",role:"Billedkunstner",stream:"art_sales",values:[[5000,5000,8000],[30000,20000,10000],[65000,65000,15000]]},
  {id:"candidate_culture_b06_009",role:"Utøvende musiker",stream:"performance_fees",values:[[10000,5000,6000],[32000,27000,8000],[55000,50000,12000]]},
  {id:"candidate_culture_b06_011",role:"Forfatter",stream:"royalties_and_commissions",values:[[0,0,3000],[25000,15000,5000],[55000,45000,8000]]}
 ];
 const rows=[];
 for(const spec of specs){
  const matches=people.filter(p=>p.candidate_id===spec.id&&p.occupation===spec.role);
  if(matches.length!==1)return null;
  const candidate=matches[0];
  const house=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.id,reviewed:true,areaId:"oslo_baerum",rooms:1,householdId:"one_adult"}});
  if(!house.ok)return null;
  const partial=house.monthly.partial_total_ore;
  const alternatives=spec.values.map(([invoiced,received,cost],i)=>{
   const invoiced_ore=invoiced*100,received_ore=received*100,cost_ore=cost*100;
   const profit_ore=invoiced_ore-cost_ore,cash_after_cost_ore=received_ore-cost_ore;
   const reserve_ore=Math.round(Math.max(0,profit_ore)*0.40);
   const cash_after_reserve_ore=cash_after_cost_ore-reserve_ore;
   return {scenario:["low","middle","high"][i],invoiced_ore,received_ore,cost_ore,receivable_ore:invoiced_ore-received_ore,profit_ore,cash_after_cost_ore,tax_reserve_ore:reserve_ore,cash_after_reserve_ore,private_withdrawal_ceiling_ore:Math.max(0,cash_after_reserve_ore),business_cash_shortfall_ore:Math.max(0,-cash_after_reserve_ore),household_gap_ore:Math.max(0,partial-Math.max(0,cash_after_reserve_ore))};
  });
  rows.push({candidate_id:spec.id,name:candidate.name,kind:"business_cash_sensitivity",stream:spec.stream,partial_cost_ore:partial,alternatives,source:"https://info.altinn.no/starte-og-drive/skatt-og-avgift/skatt/skatt-for-enkeltpersonforetak/",tax_source:"https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/forskuddsskatt/forskuddsskatt-for-enkeltpersonforetak/",reserve_rate:0.40,assumptions:["hypothetical_sole_proprietorship_not_confirmed","synthetic_amounts_not_market_references","costs_paid_in_period","no_opening_cash","vat_excluded_no_vat_model","reserve_not_calculated_tax"],actual_income_ore:null,actual_tax_ore:null,booked_income_ore:0,mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false});
 }
 const matches=people.filter(p=>p.candidate_id==="candidate_private_b02_016"&&p.occupation==="Arbeidssøker"&&p.age===32);
 if(matches.length!==1)return null;
 const candidate=matches[0];
 const house=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:candidate.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:1,householdId:"one_adult"}});
 if(!house.ok)return null;
 const alternatives=[0,300000,500000,1000000].map(annual=>{
  const basis=Math.min(annual,819294);
  const gross=Math.round(basis*100*0.624);
  return {hypothetical_prior_annual_ore:annual*100,capped_basis_ore:basis*100,annual_gross_equivalent_ore:gross,monthly_gross_equivalent_ore:Math.round(gross/12),income_threshold_12m_met:annual>=204824};
 });
 rows.push({candidate_id:candidate.candidate_id,name:candidate.name,kind:"benefit_sensitivity",alternatives,partial_cost_ore:house.monthly.partial_total_ore,source:"https://www.nav.no/dagpenger",calculator_source:"https://www.nav.no/dagpenger/kalkulator",rates_effective:"2026-05-01",minimum_12m_ore:20482400,minimum_36m_ore:40964700,cap_ore:81929400,compensation_rate:0.624,required_work_loss_percent:50,prior_income_confirmed:false,eligibility_confirmed:false,approved_payment_ore:0,actual_net_ore:null,assumptions:["hypothetical_qualifying_12m_income","full_unemployment","no_child_supplement","annualised_gross_not_payment_schedule","other_eligibility_conditions_unverified"],mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false});
 return {rows,mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function conditionalPublicOfficeBudgets(input){
 const {source,config,calculator,enabled}=input||{};
 if(enabled!==true||config?.referenceYear!==2026||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people);
 const parliament="https://www.stortinget.no/no/Saker-og-publikasjoner/Vedtak/Vedtak/Sak/?p=109130";
 const government="https://www.regjeringen.no/no/om-regjeringa/arsgodtgjorelse-for-politisk-ledelse/id3053568/";
 const municipal="https://www.oslo.kommune.no/politikk/reglement-for-folkevalgte/lonn-og-godtgjorelse/";
 const specs=[
  {id:"candidate_public_b05_011",role:"Stortingsrepresentant",scope:"politikk_parlamentarisk_arbeid",annual:1272209,source:parliament,kind:"national_fixed_rate",effective:"2026-05-01"},
  {id:"candidate_public_b05_012",role:"Stortingsrepresentant",scope:"politikk_parlamentarisk_arbeid",annual:1272209,source:parliament,kind:"national_fixed_rate",effective:"2026-05-01"},
  {id:"candidate_public_b05_013",role:"Stortingsrepresentant",scope:"politikk_parlamentarisk_arbeid",annual:1272209,source:parliament,kind:"national_fixed_rate",effective:"2026-05-01"},
  {id:"candidate_public_b05_014",role:"Ordfører",scope:"politikk_kommunal_ledelse",annual:1815703,source:municipal,kind:"municipal_oslo_comparison",effective:"2026-05-01"},
  {id:"candidate_public_b05_015",role:"Ordfører",scope:"politikk_kommunal_ledelse",annual:1815703,source:municipal,kind:"municipal_oslo_comparison",effective:"2026-05-01"},
  {id:"candidate_public_b05_016",role:"Statssekretær",scope:"politikk_regjeringsledelse",annual:1280709,source:government,kind:"ordinary_state_secretary_scenario",effective:null},
  {id:"candidate_public_b05_017",role:"Statsråd (minister)",scope:"politikk_regjeringsledelse",annual:1815703,source:parliament,kind:"national_fixed_rate",effective:"2026-05-01"},
  {id:"candidate_public_b05_018",role:"Statsminister",scope:"politikk_regjeringsledelse",annual:2234978,source:parliament,kind:"national_fixed_rate",effective:"2026-05-01"}
 ];
 const rows=[];
 for(const spec of specs){
  const matches=people.filter(p=>p.candidate_id===spec.id&&p.occupation===spec.role&&p.role_scope===spec.scope);
  if(matches.length!==1)return null;
  const candidate=matches[0];
  const house=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.id,reviewed:true,areaId:"oslo_baerum",rooms:2,householdId:"one_adult"}});
  if(!house.ok)return null;
  const annual=spec.annual*100;
  // A published annual office rate is not evidence of actual office tenure,
  // municipality, net pay, pension membership, allowances or another income.
  rows.push({candidate_id:spec.id,name:candidate.name,role:spec.role,kind:spec.kind,annual_reference_ore:annual,monthly_gross_equivalent_ore:Math.round(annual/12),source:spec.source,effective_from:spec.effective,checked_on:"2026-12-14",municipality_confirmed:false,comparison_municipality:spec.kind==="municipal_oslo_comparison"?"Oslo":null,office_tenure_confirmed:false,net_ore:null,booked_income_ore:0,partial_household_cost_ore:house.monthly.partial_total_ore,household_assumption:"fictional_one_adult_two_rooms_oslo_baerum",mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false});
 }
 return {rows,mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function conditionalSportBudgets(input){
 const {source,config,calculator,enabled}=input||{};
 if(enabled!==true||config?.referenceYear!==2026||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people);
 const ssb="https://www.ssb.no/statbank/table/11418?sq=30119550";
 const tax="https://www.skatteetaten.no/person/skatt/hjelp-til-riktig-skatt/arbeid-trygd-og-pensjon/hobby-ekstrainntekt-og-smajobber/mottar-du-lonn-fra-en-frivillig-eller-veldedig-organisasjon/";
 const stipend="https://olympiatoppen.no/for-stipendutovere/stotteordninger/generell-informasjon-om-stipendstotte/";
 // All cost scenarios are authored sensitivity inputs, not quotes or actual expenditure.
 // Employee medians are conditional group comparisons, never individual contracts.
 /** @type {Array<[string,string,string,string,string,number|null,string|null,number[]]>} */
 const specs=[
  ["001","Mosjonist","sport_utover","Løping","recreation_cost_only",null,null,[300,800,1600]],
  ["002","Klubbspiller","sport_utover","Fotball","club_contract_unknown",null,null,[400,1000,2500]],
  ["003","Konkurranseutøver","sport_utover","Svømming","competition_income_unknown",null,null,[800,2000,5000]],
  ["004","Eliteseriespiller","sport_utover","Fotball","employee_group_comparison",42030,"3421",[800,2000,5000]],
  ["005","Landslagsutøver","sport_utover","Langrenn","stipend_review",null,null,[1000,3000,8000]],
  ["006","Profesjonell utøver","sport_utover","Svømming","employee_group_comparison",42030,"3421",[1000,3000,8000]],
  ["007","Kaptein","sport_kaptein","Fotball","captain_contract_unknown",null,null,[500,1500,4000]],
  ["008","Trener","sport_trener","Langrenn og løping","coach_group_comparison",47000,"3422",[0,500,1500]],
  ["009","Hovedtrener","sport_trener","Fotball","coach_group_comparison",47000,"3422",[0,500,1500]],
  ["010","Sportssjef","sport_sportsledelse","Fotball","management_contract_unknown",null,null,[0,500,1500]],
  ["011","Idrettsstjerne","sport_legende","Langrenn","sponsor_and_appearance_review",null,null,[500,2000,6000]],
  ["012","Idrettslegende","sport_legende","Svømming","career_transition_review",null,null,[300,1000,3000]]
 ];
 const rows=[];
 for(const [suffix,role,scope,discipline,kind,median,code,costs] of specs){
  const id="candidate_sport_b07_"+suffix;
  const matches=people.filter(p=>p.candidate_id===id&&p.occupation===role&&p.role_scope===scope&&p.discipline===discipline);
  if(matches.length!==1)return null;
  const candidate=matches[0];
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:id,reviewed:true,areaId:"oslo_baerum",rooms:1,householdId:"one_adult"}});
  if(!household.ok)return null;
  const partial=household.monthly.partial_total_ore;
  const reference=median===null?null:{gross_monthly_ore:median*100,occupation_code:code,reference_year:2025,source:ssb,kind:"conditional_employee_group_median",contract_confirmed:false};
  const scenarios=costs.map((cost,i)=>({scenario:["low","middle","high"][i],sport_cost_ore:cost*100,household_and_sport_cost_ore:partial+cost*100,unfunded_if_no_confirmed_income_ore:partial+cost*100}));
  rows.push({candidate_id:id,name:candidate.name,role,discipline,kind,reference,scenarios,partial_household_cost_ore:partial,actual_sport_income_ore:null,other_income_ore:null,booked_income_ore:0,booked_stipend_ore:0,booked_sponsor_ore:0,booked_prize_ore:0,booked_reimbursement_ore:0,contract_confirmed:false,tax_status_confirmed:false,stipend_eligibility_confirmed:false,tax_source:tax,stipend_source:stipend,conditional_nonprofit_annual_threshold_ore:1000000,assumptions:["fictional_cost_scenarios_not_market_quotes","no_automatic_income_or_reimbursement","no_assumed_tax_exemption","no_confirmed_club_or_contract"],mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false});
 }
 return {rows,mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function conditionalTrainingBudgets(input){
 const {source,config,calculator,enabled}=input||{};
 if(enabled!==true||config?.referenceYear!==2026||!Array.isArray(source?.batches))return null;
 const people=source.batches.flatMap(b=>b.people);
 const tariff="https://www.regjeringen.no/no/dokumenter/hovedtariffavtalene-i-staten-2026-2028/id3168033/?ch=10";
 const postings="https://www.jobbnorge.no/apps/Joblist/JobListBuilder.ashx?id=1e1f1447-9567-4e79-8d0e-b08f5566151f";
 const specs=[
  {id:"candidate_private_b02_004",role:"Lærling i medieproduksjon",kind:"apprentice_progression",code:null,range:null,source:"https://utdanning.no/tema/hva_far_jeg_i_lonn_som_laerling"},
  {id:"candidate_academic_b03_001",role:"Studentassistent",kind:"hourly_contract",code:null,range:null,source:"https://www.uio.no/for-ansatte/arbeidsstotte/lonnsadministrasjon/bilagslonn/toa/opprette-kontrakt/timekontrakt/index.html"},
  {id:"candidate_academic_b03_004",role:"Stipendiat (PhD)",kind:"doctoral_posting_comparison",code:"1017",range:[565000,620000],source:postings},
  {id:"candidate_academic_b03_005",role:"Stipendiat (PhD)",kind:"doctoral_posting_comparison",code:"1017",range:[565000,620000],source:postings},
  {id:"candidate_academic_b03_006",role:"Postdoktor",kind:"postdoctoral_posting_comparison",code:"1352",range:[595000,679000],source:postings}
 ];
 const rows=[];
 for(const spec of specs){
  const matches=people.filter(p=>p.candidate_id===spec.id&&p.occupation===spec.role);
  if(matches.length!==1)return null;
  const candidate=matches[0];
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.id,reviewed:true,areaId:"oslo_baerum",rooms:1,householdId:"one_adult"}});
  if(!household.ok)return null;
  const range=spec.range;
  const comparison=range?[50,75,100].map(percent=>({employment_percent:percent,min_monthly_gross_ore:Math.round(range[0]*percent/12),max_monthly_gross_ore:Math.round(range[1]*percent/12)})):[];
  rows.push({candidate_id:spec.id,name:candidate.name,role:spec.role,kind:spec.kind,position_code:spec.code,source:spec.source,tariff_source:spec.code?tariff:null,reference_year:2026,checked_on:"2026-12-14",full_time_annual_range_ore:range?range.map(n=>n*100):null,comparison,apprentice_percent_by_halfyear:spec.kind==="apprentice_progression"?[30,40,50,80]:null,apprentice_qualified_start_salary_ore:null,apprentice_halfyear:null,hourly_rate_ore:null,approved_hours:null,hourly_hours_scenarios:spec.kind==="hourly_contract"?[10,20,40]:null,doctoral_annual_progression_percent:spec.code==="1017"?3:null,doctoral_progression_max_years:spec.code==="1017"?4:null,actual_employment_percent:null,actual_contract_confirmed:false,actual_net_ore:null,booked_income_ore:0,partial_household_cost_ore:household.monthly.partial_total_ore,mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false});
 }
 return {rows,mode:"conditional_budget_only",live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function populationActivityBudgets(input){
 const {rows,config,first,second,clockMinute,enabled}=input||{};
 if(enabled!==true||!Array.isArray(rows)||!first?.ok||!second?.ok||!Number.isSafeInteger(clockMinute)||clockMinute<27360||clockMinute>72000)return null;
 // Reuse the established six meal rehearsals exactly; do not debit them a second time.
 const prior=new Map();
 if(clockMinute>=41760){
  const a=rehearsalFood({config,monthlyHouseholds:first,clockMinute,enabled});
  const b=expandedFood({config,expanded:second,clockMinute,enabled});
  if(!a?.ok||!b?.ok)return null;
  for(const l of [...a.rows,...b.rows])prior.set(l.candidate_id,l);
 }
 const result=[];
 for(const row of rows){
  const monthly=row.monthly;
  if(!monthly){
   result.push({candidate_id:row.candidate_id,name:row.name,kind:"funding_unresolved",food_ceiling_ore:null,leisure_ceiling_ore:null,transport_ticket_paid:null,food:null,live_activation:false,persist:false,charge_player:false});
   continue;
  }
  let ledger=prior.get(row.candidate_id);
  if(!ledger){
   const requests=[];
   // Bounded authored seven-day meal rehearsal, not an inferred diet or full month.
   for(let d=0;d<7;d++)for(const [i,offset] of [480,780,1140].entries()){
    const recipe=i===0?"oats-with-milk":i===1?"pasta-lentils-carrot":"rice-lentils-tomato-onion";
    requests.push({id:row.candidate_id+":activity_meal:"+d+":"+i,candidate_id:row.candidate_id,mode:"fictional_test_only",reviewed:true,minute:41760+d*1440+offset,recipe_ids:[...new Set([recipe,i===0?"oats-with-milk":"pasta-tomato-onion"])]});
   }
   ledger=foodLedger({config,monthly,requests,clockMinute,enabled});
  }
  if(!ledger?.ok||ledger.candidate_id!==row.candidate_id||ledger.clockMinute!==clockMinute)return null;
  result.push({candidate_id:row.candidate_id,name:row.name,kind:"simulated_cash",food_ceiling_ore:ledger.food_available_ore,leisure_ceiling_ore:ledger.discretionary_ceiling_ore,transport_ticket_paid:monthly.entries.some(e=>e.id.endsWith(":transport")&&e.status==="simulated_paid"),food:ledger,live_activation:false,persist:false,charge_player:false});
 }
 return {rows:result,mode:"fictional_test_only",clockMinute,live_activation:false,persist:false,charge_player:false};
}
/** @param {any} input */
function activityAffordability(input){
 const {budget,category,priceOre,priceReviewed,enabled}=input||{};
 if(enabled!==true||!budget||budget.live_activation!==false||!["restaurant","culture","social","transport","free"].includes(category))return null;
 const base={candidate_id:budget.candidate_id,category,live_activation:false,persist:false,charge_player:false,send_invitation:false,booking_confirmed:false};
 if(priceReviewed!==true||!Number.isSafeInteger(priceOre)||priceOre<0)return {...base,status:"price_unverified"};
 if(category==="free"&&priceOre!==0)return {...base,status:"price_unverified"};
 if(priceOre===0)return {...base,status:"no_price_barrier",price_ore:0};
 if(budget.kind!=="simulated_cash")return {...base,status:"funding_unresolved",price_ore:priceOre};
 const ceiling=category==="restaurant"?budget.food_ceiling_ore:budget.leisure_ceiling_ore;
 if(!Number.isSafeInteger(ceiling)||ceiling<0)return null;
 return {...base,status:priceOre<=ceiling?"within_simulated_budget":"insufficient_simulated_budget",price_ore:priceOre,ceiling_ore:ceiling};
}
/** @param {any} input */
function documentedCulturePriceReview(input){
 const {activityBudgets,review,observations,firstReview,enabled}=input||{};
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 if(enabled!==true||activityBudgets?.mode!=="fictional_test_only"||activityBudgets.live_activation!==false||!Array.isArray(activityBudgets.rows)||review?.schema!=="civication_population_culture_event_review_v1"||!Array.isArray(review.rows)||observations?.schema!=="civication_culture_source_observations_v1"||!Array.isArray(observations.observations)||firstReview?.schema!=="civication_culture_first_activity_review_v1"||firstReview.runtime_activation!==false)return null;
 const budgets=new Map(activityBudgets.rows.map(b=>[b.candidate_id,b]));
 if(budgets.size!==activityBudgets.rows.length)return null;
 const refs=[];
 const film=firstReview.event_observation;
 if(firstReview.place_id==="cinemateket_oslo"&&int(film?.general_ordinary_ticket_nok)&&/^https:\/\//.test(film?.price_source||"")){
  refs.push({id:"cinemateket_ordinary_reference",place_id:firstReview.place_id,title:"Ordinær kinobillett",price_ore:film.general_ordinary_ticket_nok*100,source_url:film.price_source,observed_on:firstReview.reviewed_on,kind:"general_admission_reference",event_specific:false});
 }
 const seen=new Set();
 for(const o of observations.observations){
  if(o.status!=="source_review_only"||o.eligible_for_runtime!==false||!/^https:\/\//.test(o.source_url||"")||typeof o.title!=="string"||typeof o.place_id!=="string")continue;
  const price=int(o.published_price_nok)?o.published_price_nok:int(o.published_ordinary_price_nok)?o.published_ordinary_price_nok:null;
  if(price===null)continue;
  const id=o.place_id+":"+o.title;
  if(seen.has(id)){
   const r=refs.find(x=>x.id===id);
   if(!r||r.price_ore!==price*100||r.source_url!==o.source_url)return null;
   continue;
  }
  seen.add(id);refs.push({id,place_id:o.place_id,title:o.title,price_ore:price*100,source_url:o.source_url,observed_on:o.observed_on,kind:"published_historical_event_reference",event_specific:true});
 }
 const rows=[],routineIds=new Set();
 for(const r of review.rows){
  if(typeof r.routine_id!=="string"||routineIds.has(r.routine_id)||!budgets.has(r.candidate_id)||!Array.isArray(r.place_options))return null;
  routineIds.add(r.routine_id);
  const budget=budgets.get(r.candidate_id);
  const alternatives=refs.filter(x=>r.place_options.includes(x.place_id)).map(ref=>{
   const affordability=activityAffordability({budget,category:"culture",priceOre:ref.price_ore,priceReviewed:true,enabled});
   return {...ref,affordability:affordability?.status||"funding_unresolved",transport_cost_ore:null,total_cost_ore:null,price_current:false,access_confirmed:false,event_binding_confirmed:false};
  }).sort((a,b)=>a.price_ore-b.price_ore||a.id.localeCompare(b.id));
  // A venue match is not a confirmed interest match to an event or a current quote.
  rows.push({routine_id:r.routine_id,candidate_id:r.candidate_id,name:r.name,activity:r.activity,alternatives,status:alternatives.length?"historical_price_comparison":"price_reference_missing",booking_confirmed:false,send_invitation:false,charge_player:false,persist:false,live_activation:false});
 }
 return {ok:true,rows,references:refs,matched_count:rows.filter(r=>r.alternatives.length).length,unmatched_count:rows.filter(r=>!r.alternatives.length).length,mode:"historical_reference_review_only",live_activation:false,persist:false,charge_player:false,send_invitation:false};
}
/** @param {any} input */
function populationAgentMemory(input){
 const {source,activityBudgets,network,storage,anchor,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,rows:[],live_activation:false});
 const txt=x=>typeof x==="string"&&x.length>0&&x.length<=500;
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(enabled!==true||anchor!=="2026-12-13"||!int(clockMinute)||!Array.isArray(source?.batches)||activityBudgets?.mode!=="fictional_test_only"||activityBudgets.live_activation!==false||activityBudgets.clockMinute!==clockMinute||!Array.isArray(activityBudgets.rows)||!network?.ok||network.live_activation!==false||!Array.isArray(network.memory_events)||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return fail("not_ready");
 const ids=new Set(source.batches.flatMap(b=>b.people.map(p=>p.candidate_id)));
 if(ids.size!==108||activityBudgets.rows.length!==108||new Set(activityBudgets.rows.map(b=>b.candidate_id)).size!==108||activityBudgets.rows.some(b=>!ids.has(b.candidate_id)))return fail("population_invalid");
 // Canonical journal schema, never store a conversation's invented sentiment or private biography.
 const normalize=e=>{
  if(!e||!ids.has(e.candidate_id)||!txt(e.source_id)||!int(e.minute))return null;
  const base={id:e.kind+":"+e.candidate_id+":"+e.source_id,kind:e.kind,candidate_id:e.candidate_id,source_id:e.source_id,minute:e.minute};
  if(e.id!==base.id)return null;
  if(e.kind==="social"&&ids.has(e.other_id)&&e.other_id!==e.candidate_id&&txt(e.topic)&&txt(e.location_id)&&["reply","ignore","decline"].includes(e.response)&&["initiator","respondent"].includes(e.role))return {...base,other_id:e.other_id,topic:e.topic,location_id:e.location_id,response:e.response,role:e.role};
  if(e.kind==="meal"&&["simulated_completed","held_insufficient_food_budget"].includes(e.status)&&int(e.purchase_ore)&&((e.status==="simulated_completed"&&txt(e.recipe_id))||(e.status==="held_insufficient_food_budget"&&e.recipe_id===null&&e.purchase_ore===0)))return {...base,status:e.status,recipe_id:e.recipe_id,purchase_ore:e.purchase_ore};
  return null;
 };
 const fresh=[];
 for(const e of network.memory_events){
  if(!Array.isArray(e.members)||e.members.length!==2||new Set(e.members).size!==2||!e.members.every(id=>ids.has(id))||e.initiator_id===e.respondent_id||!e.members.includes(e.initiator_id)||!e.members.includes(e.respondent_id))return fail("social_memory_invalid");
  for(const id of e.members)fresh.push({id:"social:"+id+":"+e.id,kind:"social",candidate_id:id,source_id:e.id,minute:e.minute,other_id:e.members.find(x=>x!==id),topic:e.topic,location_id:e.location_id,response:e.response,role:id===e.initiator_id?"initiator":"respondent"});
 }
 for(const b of activityBudgets.rows){
  if(b.live_activation!==false||!["simulated_cash","funding_unresolved"].includes(b.kind))return fail("budget_invalid");
  if(b.kind!=="simulated_cash")continue;
  if(!b.food?.ok||b.food.candidate_id!==b.candidate_id||b.food.clockMinute!==clockMinute||!Array.isArray(b.food.journal))return fail("meal_memory_invalid");
  for(const e of b.food.journal)fresh.push({id:"meal:"+b.candidate_id+":"+e.id,kind:"meal",candidate_id:b.candidate_id,source_id:e.id,minute:e.minute,status:e.status,recipe_id:e.recipe_id??null,purchase_ore:e.purchase_ore});
 }
 const key="hg_civi_agent_memory_v1:"+anchor,cap=10000;
 try{
  const raw=storage.getItem(key),previous=raw===null?{schema:"civication_agent_memory_v1",anchor,events:[]}:JSON.parse(raw);
  if(previous?.schema!=="civication_agent_memory_v1"||previous.anchor!==anchor||!Array.isArray(previous.events)||previous.events.length>cap)return fail("snapshot_invalid");
  const all=new Map();
  for(const e of previous.events){const v=normalize(e);if(!v||all.has(v.id))return fail("snapshot_event_invalid");all.set(v.id,v);}
  const freshIds=new Set();
  for(const e of fresh){
   const v=normalize(e);
   if(!v||v.minute>clockMinute||freshIds.has(v.id))return fail("source_event_invalid");
   freshIds.add(v.id);
   if(all.has(v.id)&&JSON.stringify(all.get(v.id))!==JSON.stringify(v))return fail("event_conflict");
   all.set(v.id,v);
  }
  if(all.size>cap)return fail("memory_capacity_reached");
  const events=[...all.values()].sort((a,b)=>a.minute-b.minute||a.id.localeCompare(b.id));
  const serialized=JSON.stringify({schema:"civication_agent_memory_v1",anchor,events});
  if(serialized!==raw){storage.setItem(key,serialized);if(storage.getItem(key)!==serialized)return fail("storage_unavailable");}
  // Rewind hides later experiences without erasing them; read-only projection at the requested clock.
  const visible=events.filter(e=>e.minute<=clockMinute),rows=[];
  for(const id of ids){
   const own=visible.filter(e=>e.candidate_id===id),social=own.filter(e=>e.kind==="social"),meals=own.filter(e=>e.kind==="meal");
   const contacts=new Map();
   for(const e of social){
    if(e.role!=="initiator")continue;
    const prev=contacts.get(e.other_id)||{other_id:e.other_id,replies:0,declines:0,ignored:0,last_response:null,last_minute:null};
    if(e.response==="reply")prev.replies++;
    if(e.response==="decline")prev.declines++;
    if(e.response==="ignore")prev.ignored++;
    prev.last_response=e.response;prev.last_minute=e.minute;contacts.set(e.other_id,prev);
   }
   rows.push({candidate_id:id,episode_count:own.length,social_count:social.length,meal_count:meals.filter(e=>e.status==="simulated_completed").length,held_meal_count:meals.filter(e=>e.status==="held_insufficient_food_budget").length,recent_episodes:own.slice(-12).reverse(),contact_feedback:[...contacts.values()]});
  }
  return {ok:true,rows,clockMinute,visible_event_count:visible.length,stored_event_count:events.length,mode:"fictional_test_only",storage_scope:"isolated_browser_rehearsal",live_activation:false,charge_player:false,send_invitation:false};
 }catch(error){return fail("storage_unavailable");}
}
/** @param {any} input */
function populationAgentActionHistory(input){
 const {source,storage,anchor,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,rows:[],live_activation:false});
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 const txt=x=>typeof x==="string"&&x.length>0&&x.length<=1000;
 if(enabled!==true||anchor!=="2026-12-13"||!int(clockMinute)||clockMinute<27360||clockMinute>72000||!Array.isArray(source?.batches)||typeof storage?.getItem!=="function")return fail("not_ready");
 const people=source.batches.flatMap(b=>b.people),profiles=new Map(people.map(p=>[p.candidate_id,p]));
 if(people.length!==108||profiles.size!==108)return fail("population_invalid");
 const kinds=["goal_planning","interest_planning","finance_review"];
 const held=["rest","meal_review","routine_review","contact_review","culture_price_review"];
 const gate={rest:"private_time_and_needs_clearance",meal_review:"meal_ledger_and_time_clearance",routine_review:"verified_activity_and_private_time",contact_review:"mutual_availability_and_consent",culture_price_review:"current_price_transport_and_access"};
 try{
  const raw=storage.getItem("hg_civi_agent_daily_plans_v1:"+anchor),snap=raw===null?{schema:"civication_agent_daily_plans_v1",anchor,records:[],high_water:null}:JSON.parse(raw);
  if(snap?.schema!=="civication_agent_daily_plans_v1"||snap.anchor!==anchor||!Array.isArray(snap.records)||snap.records.length>14000||(snap.high_water!==null&&(!int(snap.high_water)||snap.high_water<27360||snap.high_water>72000)))return fail("snapshot_invalid");
  const events=[],seen=new Set();
  for(const r of snap.records){
   const p=profiles.get(r?.candidate_id);
   if(!p||!int(r.minute)||r.minute<27360||r.minute>72000||snap.high_water===null||r.minute>snap.high_water||!txt(r.subject)||seen.has(r.id))return fail("record_invalid");
   const day=Math.floor(r.minute/1440)+1,period=Math.floor(r.minute%1440/360);
   if(r.day!==day||r.period!==period||r.id!=="plan:"+r.candidate_id+":"+day+":"+period)return fail("record_invalid");
   seen.add(r.id);
   if(held.includes(r.kind)){
    if(r.status!=="awaiting_action_clearance"||r.required_clearance!==gate[r.kind])return fail("record_invalid");
    continue;
   }
   if(!kinds.includes(r.kind)||r.status!=="internal_plan_recorded"||r.required_clearance!==null)return fail("record_invalid");
   if(r.kind==="goal_planning"&&r.subject!==p.personal_goal)return fail("goal_invalid");
   if(r.kind==="interest_planning"&&!p.interests.includes(r.subject))return fail("interest_invalid");
   if(r.kind==="finance_review"&&r.subject!=="Avklare disponibel inntekt før betalte aktiviteter")return fail("finance_invalid");
   if(r.minute>clockMinute)continue;
   // Executed internal work produces a bounded notebook entry, never an external activity or real progress claim.
   const artifact=r.kind==="goal_planning"?{kind:"goal_next_step",goal:p.personal_goal,next_step:"Identifisere én gjennomførbar deloppgave for målet",requires_review:true}:r.kind==="interest_planning"?{kind:"interest_next_step",interest:r.subject,next_step:"Undersøke et gjennomførbart alternativ for interessen",requires_review:true}:{kind:"finance_checklist",items:["inntektsgrunnlag","disponible midler","faste utgifter"],requires_review:true};
   events.push({id:"action:"+r.id,plan_id:r.id,candidate_id:r.candidate_id,minute:r.minute,kind:r.kind,artifact,status:"internal_action_completed",cost_ore:0,external_action:false,live_activation:false,charge_player:false,send_invitation:false});
  }
  events.sort((a,b)=>a.minute-b.minute||a.id.localeCompare(b.id));
  const cutoff=Math.floor(clockMinute/360)*360;
  const rows=people.map(p=>{
   const own=events.filter(e=>e.candidate_id===p.candidate_id),prior=own.filter(e=>e.minute<cutoff),last=prior[prior.length-1]||null;
   return {candidate_id:p.candidate_id,name:p.name,completed_count:own.length,recent_actions:own.slice(-5).reverse(),prior_period_last_kind:last?.kind??null,prior_period_last_minute:last?.minute??null,prior_interest:last?.kind==="interest_planning"?last.artifact.interest:null};
  });
  return {ok:true,rows,clockMinute,completed_count:events.length,active_agents:rows.filter(r=>r.completed_count>0).length,mode:"fictional_test_only",source:"durable_agent_plan_journal",live_activation:false,charge_player:false,send_invitation:false};
 }catch(error){return fail("storage_unavailable");}
}
/** @param {any} input */
function populationAgentIntelligence(input){
 const {source,activityBudgets,network,occurrences,needs=[],culturePriceReview,agentMemory,actionHistory,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,agents:[],live_activation:false});
 const txt=x=>typeof x==="string"&&x.trim().length>0;
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(enabled!==true||!int(clockMinute)||!Array.isArray(source?.batches)||!Array.isArray(occurrences)||!Array.isArray(needs)||activityBudgets?.mode!=="fictional_test_only"||activityBudgets.live_activation!==false||activityBudgets.clockMinute!==clockMinute||!Array.isArray(activityBudgets.rows)||!network?.ok||network.live_activation!==false||!Array.isArray(network.relations))return fail("not_ready");
 const people=source.batches.flatMap(b=>b.people),ids=new Set(people.map(p=>p.candidate_id));
 if(people.length!==108||ids.size!==108||people.some(p=>!txt(p.candidate_id)||!txt(p.name)||!txt(p.personality)||!txt(p.personal_goal)||!txt(p.private_constraint)||!Array.isArray(p.interests)||!p.interests.length||p.interests.some(x=>!txt(x))))return fail("profile_invalid");
 const budgets=new Map(activityBudgets.rows.map(b=>[b.candidate_id,b]));
 if(budgets.size!==108||activityBudgets.rows.length!==108||people.some(p=>!budgets.has(p.candidate_id)))return fail("budget_partition_invalid");
 const seen=new Set();
 for(const o of occurrences){if(!ids.has(o?.candidate_id)||!txt(o.occurrence_id)||seen.has(o.occurrence_id)||!txt(o.activity)||!int(o.start_absolute_minute)||!int(o.end_absolute_minute)||o.end_absolute_minute<=o.start_absolute_minute)return fail("timeline_invalid");seen.add(o.occurrence_id);}
 const observed=new Map();
 for(const n of needs){
  if(!n?.ok||n.mode!=="fictional_test_only"||n.live_activation!==false||!ids.has(n.candidate_id)||n.clockMinute!==clockMinute||observed.has(n.candidate_id)||![n.energy,n.social_need].every(v=>int(v)&&v<=100))return fail("needs_invalid");
  observed.set(n.candidate_id,n);
 }
 const episodic=new Map();
 if(agentMemory!==undefined){
  if(!agentMemory?.ok||agentMemory.clockMinute!==clockMinute||agentMemory.live_activation!==false||!Array.isArray(agentMemory.rows)||agentMemory.rows.length!==108)return fail("agent_memory_unavailable");
  for(const m of agentMemory.rows){if(!ids.has(m.candidate_id)||episodic.has(m.candidate_id)||!Array.isArray(m.contact_feedback))return fail("agent_memory_invalid");episodic.set(m.candidate_id,m);}
 }
 const actions=new Map();
 if(actionHistory!==undefined){
  if(!actionHistory?.ok||actionHistory.clockMinute!==clockMinute||actionHistory.live_activation!==false||!Array.isArray(actionHistory.rows)||actionHistory.rows.length!==108)return fail("action_history_invalid");
  for(const h of actionHistory.rows){if(!ids.has(h.candidate_id)||actions.has(h.candidate_id))return fail("action_history_invalid");actions.set(h.candidate_id,h);}
 }
 const agents=[];
 for(const p of people){
  const b=budgets.get(p.candidate_id);
  if(b.live_activation!==false||!["simulated_cash","funding_unresolved"].includes(b.kind))return fail("budget_invalid");
  const n=observed.get(p.candidate_id);
  const memory=network.relations.filter(r=>r.members?.length===2&&r.members.some(m=>m.candidate_id===p.candidate_id)).map(r=>{
   const other=r.members.find(m=>m.candidate_id!==p.candidate_id);
   return {other_id:other.candidate_id,other_name:other.name,relationship_level:r.relationshipLevel,trust:r.trust,history_count:r.historyCount,topics:r.topics,last_interaction_minute:r.last_interaction_minute,initiative_eligible:r.initiative_eligible===true};
  }).sort((a,b)=>b.relationship_level-a.relationship_level||b.last_interaction_minute-a.last_interaction_minute||a.other_id.localeCompare(b.other_id));
  const own=occurrences.filter(o=>o.candidate_id===p.candidate_id&&o.end_absolute_minute>clockMinute).sort((a,b)=>a.start_absolute_minute-b.start_absolute_minute||a.occurrence_id.localeCompare(b.occurrence_id));
  const current=own.find(o=>o.start_absolute_minute<=clockMinute)||null,next=own.find(o=>o.start_absolute_minute>clockMinute)||null;
  const options=[];
  const add=(kind,score,reason,detail={})=>options.push({kind,score,reason,...detail,status:"intent_review_only",execute:false});
  // Missing observations remain unknown, never silently become numerical personality traits.
  if(n?.energy<35)add("rest",100,"observed_low_energy");
  if(n?.initiative==="meal_first")add("meal_review",105,"observed_meal_need");
  if(current)add("routine_review",95,"planned_window_now",{activity:current.activity,occurrence_id:current.occurrence_id});
  else if(next)add("routine_review",next.start_absolute_minute-clockMinute<=120?75:40,"upcoming_routine",{activity:next.activity,occurrence_id:next.occurrence_id});
  const episodes=episodic.get(p.candidate_id);
  const contact=memory.find(m=>{
   const feedback=episodes?.contact_feedback.find(f=>f.other_id===m.other_id);
   const cooling=feedback&&["decline","ignore"].includes(feedback.last_response)&&clockMinute-feedback.last_minute<3*1440;
   return m.initiative_eligible&&m.history_count>0&&!cooling;
  });
  if(contact)add("contact_review",n?.social_need>=65?85:55,"prior_simulated_contact",{other_id:contact.other_id,topics:contact.topics,requires_mutual_availability:true});
  const prices=culturePriceReview?.ok?culturePriceReview.rows.filter(x=>x.candidate_id===p.candidate_id).flatMap(x=>x.alternatives):[];
  const affordable=prices.find(x=>["within_simulated_budget","no_price_barrier"].includes(x.affordability));
  if(affordable)add("culture_price_review",45,"historical_entry_price_comparison",{title:affordable.title,price_ore:affordable.price_ore,requires_current_price_and_access:true});
  const action=actions.get(p.candidate_id);
  // A completed internal review changes the next period's priorities, not the facts of the world.
  if(b.kind==="funding_unresolved")add("finance_review",action?.prior_period_last_kind==="finance_review"?25:50,"unconfirmed_disposable_income");
  add("goal_planning",action?.prior_period_last_kind==="goal_planning"?25:35,"individual_personal_goal",{goal:p.personal_goal});
  const interest=p.interests.find(x=>x!==action?.prior_interest)||p.interests[0];
  add("interest_planning",30,"individual_interest",{interest});
  options.sort((a,b)=>b.score-a.score||a.kind.localeCompare(b.kind));
  agents.push({candidate_id:p.candidate_id,name:p.name,identity:{occupation:p.occupation,personality:p.personality,goal:p.personal_goal,interests:p.interests.slice(),private_constraint:p.private_constraint},state:{energy:n?.energy??null,social_need:n?.social_need??null,needs_observed:!!n,funding:b.kind,food_ceiling_ore:b.food_ceiling_ore,leisure_ceiling_ore:b.leisure_ceiling_ore},memory:{source:"existing_simulation_journals",relations:memory,meal_count:b.food?.completed_count??null,episodic:episodes??null,prior_action_kind:action?.prior_period_last_kind??null},options,selected:options[0],policy:"individual_intention_v1",live_activation:false,persist:false,charge_player:false,send_invitation:false});
 }
 return {ok:true,agents,clockMinute,mode:"fictional_test_only",live_activation:false,persist:false,charge_player:false,send_invitation:false};
}
/** @param {any} input */
function populationAgentDailyPlans(input){
 const {source,intelligence,occurrences,storage,anchor,clockMinute,enabled}=input||{};
 const fail=reason=>({ok:false,reason,rows:[],live_activation:false});
 const txt=x=>typeof x==="string"&&x.length>0&&x.length<=1000;
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 if(enabled!==true||anchor!=="2026-12-13"||!int(clockMinute)||clockMinute<27360||clockMinute>72000||!Array.isArray(source?.batches)||intelligence?.ok!==true||intelligence.mode!=="fictional_test_only"||intelligence.live_activation!==false||intelligence.clockMinute!==clockMinute||!Array.isArray(intelligence.agents)||!Array.isArray(occurrences)||typeof storage?.getItem!=="function"||typeof storage?.setItem!=="function")return fail("not_ready");
 const people=source.batches.flatMap(b=>b.people),profiles=new Map(people.map(p=>[p.candidate_id,p]));
 const agents=new Map(intelligence.agents.map(a=>[a.candidate_id,a]));
 if(people.length!==108||profiles.size!==108||agents.size!==108||intelligence.agents.length!==108||people.some(p=>!agents.has(p.candidate_id)))return fail("population_invalid");
 const day=Math.floor(clockMinute/1440)+1,period=Math.floor((clockMinute%1440)/360);
 const kinds=["rest","meal_review","routine_review","contact_review","culture_price_review","finance_review","goal_planning","interest_planning"];
 // Store only internal planning decisions. No physical activity, time reservation, payment or message is executed.
 const internal=["goal_planning","interest_planning","finance_review"];
 const gates={rest:"private_time_and_needs_clearance",meal_review:"meal_ledger_and_time_clearance",routine_review:"verified_activity_and_private_time",contact_review:"mutual_availability_and_consent",culture_price_review:"current_price_transport_and_access"};
 const normalize=r=>{
  if(!r||!profiles.has(r.candidate_id)||!int(r.minute)||r.minute<27360||r.minute>72000||!kinds.includes(r.kind)||!txt(r.subject))return null;
  const d=Math.floor(r.minute/1440)+1,slot=Math.floor(r.minute%1440/360);
  const id="plan:"+r.candidate_id+":"+d+":"+slot;
  const status=internal.includes(r.kind)?"internal_plan_recorded":"awaiting_action_clearance";
  const gate=internal.includes(r.kind)?null:gates[r.kind];
  if(r.id!==id||r.day!==d||r.period!==slot||r.status!==status||r.required_clearance!==gate)return null;
  return {id,candidate_id:r.candidate_id,minute:r.minute,day:d,period:slot,kind:r.kind,subject:r.subject,status,required_clearance:gate};
 };
 const timeline=new Map();
 for(const o of occurrences){if(!profiles.has(o?.candidate_id)||!txt(o.occurrence_id)||timeline.has(o.occurrence_id)||!int(o.start_absolute_minute)||!int(o.end_absolute_minute)||o.end_absolute_minute<=o.start_absolute_minute)return fail("timeline_invalid");timeline.set(o.occurrence_id,o);}
 const proposals=[];
 for(const p of people){
  const a=agents.get(p.candidate_id),o=a.selected;
  if(a.live_activation!==false||a.identity?.goal!==p.personal_goal||!o||o.execute!==false||o.status!=="intent_review_only"||!kinds.includes(o.kind))return fail("intent_invalid");
  let subject;
  if(o.kind==="goal_planning")subject=p.personal_goal;
  else if(o.kind==="interest_planning"){if(!p.interests.includes(o.interest))return fail("interest_invalid");subject=o.interest;}
  else if(o.kind==="finance_review")subject="Avklare disponibel inntekt før betalte aktiviteter";
  else if(o.kind==="rest")subject="Vurdere hvile";
  else if(o.kind==="meal_review")subject="Vurdere måltid";
  else if(o.kind==="routine_review"){const t=timeline.get(o.occurrence_id);if(!t||t.candidate_id!==p.candidate_id||t.activity!==o.activity||t.end_absolute_minute<=clockMinute)return fail("routine_invalid");subject=t.activity;}
  else if(o.kind==="contact_review"){if(!profiles.has(o.other_id)||o.other_id===p.candidate_id||!a.memory?.relations?.some(r=>r.other_id===o.other_id&&r.initiative_eligible))return fail("contact_invalid");subject=profiles.get(o.other_id).name;}
  else {if(!txt(o.title)||o.requires_current_price_and_access!==true)return fail("culture_invalid");subject=o.title;}
  const r=normalize({id:"plan:"+p.candidate_id+":"+day+":"+period,candidate_id:p.candidate_id,minute:clockMinute,day,period,kind:o.kind,subject,status:internal.includes(o.kind)?"internal_plan_recorded":"awaiting_action_clearance",required_clearance:internal.includes(o.kind)?null:gates[o.kind]});
  if(!r)return fail("plan_invalid");proposals.push(r);
 }
 // One immutable decision per character per six-hour game-time period. No catch-up of unobserved periods.
 // The bounded pilot covers at most 32 days; this is separate from the episodic memory journal.
 const key="hg_civi_agent_daily_plans_v1:"+anchor,cap=14000;
 try{
  const raw=storage.getItem(key),snapshot=raw===null?{schema:"civication_agent_daily_plans_v1",anchor,records:[],high_water:null}:JSON.parse(raw);
  if(snapshot?.schema!=="civication_agent_daily_plans_v1"||snapshot.anchor!==anchor||!Array.isArray(snapshot.records)||snapshot.records.length>cap||(snapshot.high_water!==null&&(!int(snapshot.high_water)||snapshot.high_water<27360||snapshot.high_water>72000)))return fail("snapshot_invalid");
  const records=new Map();
  for(const r of snapshot.records){const v=normalize(r);if(!v||records.has(v.id)||snapshot.high_water===null||v.minute>snapshot.high_water)return fail("snapshot_record_invalid");records.set(v.id,v);}
  const rewind=snapshot.high_water!==null&&clockMinute<snapshot.high_water;
  if(!rewind)for(const r of proposals){if(!records.has(r.id))records.set(r.id,r);}
  if(records.size>cap)return fail("capacity_reached");
  const all=[...records.values()].sort((a,b)=>a.minute-b.minute||a.id.localeCompare(b.id));
  const high=rewind?snapshot.high_water:clockMinute;
  const serialized=JSON.stringify({schema:"civication_agent_daily_plans_v1",anchor,records:all,high_water:high});
  // Repeated polling within a period with no new decisions must not write just to advance a clock.
  if(!rewind&&(raw===null||records.size!==snapshot.records.length)){storage.setItem(key,serialized);if(storage.getItem(key)!==serialized)return fail("storage_unavailable");}
  const visible=all.filter(r=>r.minute<=clockMinute);
  const rows=proposals.map(p=>{
   const saved=records.get(p.id);
   const record=saved&&saved.minute<=clockMinute?saved:null;
   return {candidate_id:p.candidate_id,name:profiles.get(p.candidate_id).name,current_intent:p.kind,record,changed_since_plan:!!record&&record.kind!==p.kind,recorded:!!record,live_activation:false,send_invitation:false,charge_player:false};
  });
  return {ok:true,rows,clockMinute,day,period,visible_record_count:visible.length,stored_record_count:all.length,recorded_count:rows.filter(r=>r.recorded).length,internal_count:rows.filter(r=>r.record?.status==="internal_plan_recorded").length,held_count:rows.filter(r=>r.record?.status==="awaiting_action_clearance").length,mode:"fictional_test_only",storage_scope:"isolated_browser_rehearsal",live_activation:false,send_invitation:false,charge_player:false};
 }catch(error){return fail("storage_unavailable");}
}
/** @param {any} input */
function populationEconomicRegistry(input){
 const {source,config,calculator,clockMinute,anchor,enabled}=input||{};
 const fail=reason=>({ok:false,reason,rows:[],live_activation:false});
 if(enabled!==true||anchor!=="2026-12-13"||!Number.isSafeInteger(clockMinute)||clockMinute<27360||clockMinute>72000||!Array.isArray(source?.batches))return fail("not_ready");
 const people=source.batches.flatMap(b=>b.people);
 if(people.length!==108||new Set(people.map(p=>p.candidate_id)).size!==108||people.some(p=>typeof p.occupation!=="string"||!p.occupation||typeof p.candidate_id!=="string"))return fail("invalid_population");
 const first=rehearsalMonth(input),second=expandedMonth(input);
 if(!first?.ok||!second?.ok)return fail("existing_profiles_unavailable");
 const established=[...first.rows,...second.rows],profiles=new Map(established.map(r=>[r.candidate_id,r]));
 const additions=[
  {id:"candidate_academic_b03_012",from:"candidate_academic_b03_011",opening:1900000,pay:12,rooms:2},
  {id:"candidate_public_b05_008",from:"candidate_public_b05_009",opening:1600000,pay:12,rooms:1},
  {id:"candidate_public_b05_010",from:"candidate_public_b05_009",opening:1700000,pay:15,rooms:1}
 ];
 for(const spec of additions){
  const candidate=people.find(p=>p.candidate_id===spec.id),base=profiles.get(spec.from);
  if(!candidate||!base||candidate.occupation!==base.profile.role)return fail("role_mismatch");
  const profile={...base.profile,candidate_id:spec.id,opening_ore:spec.opening,pay_day:spec.pay,rooms:spec.rooms};
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.id,reviewed:true,areaId:"oslo_baerum",rooms:spec.rooms,householdId:"one_adult"}});
  const row=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!row.ok)return fail("reused_profile_unavailable");
  profiles.set(spec.id,row);
 }
 const candidate=people.find(p=>p.candidate_id==="candidate_private_b02_011"),job=config?.job;
 if(!candidate||candidate.occupation!=="Butikkmedarbeider"||job?.id!=="retail_assistant_tariff_1"||job.roleTitle!=="Ekspeditør / butikkmedarbeider"||job.employmentPercent!==100||job.source!=="https://www.virke.no/tariff-og-lonn/finn-tariffavtale/landsoverenskomsten-hk/"||!Number.isSafeInteger(job.grossMonthlyNok)||job.grossMonthlyNok<=0)return fail("tariff_unavailable");
 const profile={candidate_id:candidate.candidate_id,role:candidate.occupation,reference_label:job.label,reference_kind:"conditional_tariff_scenario",reference_year:2026,source:job.source,gross_monthly_nok:job.grossMonthlyNok,pay_day:15,opening_ore:1500000,rooms:1,reviewed:true,mode:"fictional_test_only"};
 const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:candidate.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:1,householdId:"one_adult"}});
 const retail=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
 if(!retail.ok)return fail("tariff_projection_unavailable");profiles.set(candidate.candidate_id,retail);
 // Phase 74: SSB table 11418, 2025 median monthly earnings, both sexes.
 // Source selection checked 2026-12-13; identical household assumptions are scenarios, not biographical facts.
 const phase74=[
  {"candidate_id":"candidate_private_b02_001","role":"Bibliotekar","occupation_code":"2622","reference_label":"Bibliotekarer og andre informasjonsarbeidere","gross_monthly_nok":53360,"rooms":1},
  {"candidate_id":"candidate_private_b02_002","role":"Elektriker","occupation_code":"7411","reference_label":"Elektrikere","gross_monthly_nok":54930,"rooms":1},
  {"candidate_id":"candidate_private_b02_005","role":"Sykepleier","occupation_code":"2223","reference_label":"Sykepleiere","gross_monthly_nok":57830,"rooms":1},
  {"candidate_id":"candidate_private_b02_014","role":"Kokk","occupation_code":"5120","reference_label":"Kokker","gross_monthly_nok":41610,"rooms":1},
  {"candidate_id":"candidate_health_b04_001","role":"Helsefagarbeider","occupation_code":"5321","reference_label":"Helsefagarbeidere","gross_monthly_nok":51430,"rooms":1},
  {"candidate_id":"candidate_health_b04_002","role":"Helsefagarbeider","occupation_code":"5321","reference_label":"Helsefagarbeidere","gross_monthly_nok":51430,"rooms":1},
  {"candidate_id":"candidate_health_b04_003","role":"Sykepleier","occupation_code":"2223","reference_label":"Sykepleiere","gross_monthly_nok":57830,"rooms":1},
  {"candidate_id":"candidate_health_b04_004","role":"Spesialsykepleier","occupation_code":"2221","reference_label":"Spesialsykepleiere","gross_monthly_nok":63810,"rooms":2},
  {"candidate_id":"candidate_health_b04_014","role":"Psykolog","occupation_code":"2634","reference_label":"Psykologer","gross_monthly_nok":66270,"rooms":2},
  {"candidate_id":"candidate_health_b04_015","role":"Psykolog","occupation_code":"2634","reference_label":"Psykologer","gross_monthly_nok":66270,"rooms":2}
 ];
 for(const spec of phase74){
  const candidate=people.find(p=>p.candidate_id===spec.candidate_id);
  if(!candidate||candidate.occupation!==spec.role||profiles.has(spec.candidate_id))return fail("phase74_role_mismatch");
  const profile={...spec,reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025,reference_kind:"occupation_group_median",pay_day:15,opening_ore:spec.rooms===1?1500000:2000000};
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:spec.rooms,householdId:"one_adult"}});
  const row=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!row.ok)return fail("phase74_projection_unavailable");
  profiles.set(spec.candidate_id,row);
 }
 // Phase 75: both-sex, all-sector 2025 SSB medians; broad proxies are explicitly labelled.
 // Evidence URLs are retained separately from the canonical statistics table.
 const phase75=[
  {"candidate_id":"candidate_private_b02_008","role":"Logistikkplanlegger","occupation_code":"4322","reference_label":"Logistikkmedarbeidere","gross_monthly_nok":56200,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/logistikkmedarbeidere"},
  {"candidate_id":"candidate_private_b02_010","role":"Bussjåfør","occupation_code":"8331","reference_label":"Bussjåfører og trikkeførere","gross_monthly_nok":47270,"rooms":1,"reference_kind":"occupation_group_median","evidence_url":"https://www.ssb.no/arbeid-og-lonn/lonn-og-arbeidskraftkostnader/artikler/hva-er-vanlig-lonn-i-norge"},
  {"candidate_id":"candidate_private_b02_017","role":"Butikksjef","occupation_code":"1420","reference_label":"Varehandelssjefer","gross_monthly_nok":55390,"rooms":1,"reference_kind":"occupation_group_median","evidence_url":"https://lonnsstatistikk.no/yrke/varehandelssjefer"},
  {"candidate_id":"candidate_private_b02_019","role":"Barnehagelærer","occupation_code":"2342","reference_label":"Førskole-/barnehagelærere","gross_monthly_nok":53550,"rooms":1,"reference_kind":"occupation_group_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_private_b02_024","role":"Grafisk designer","occupation_code":"2166","reference_label":"Grafiske- og multimediadesignere","gross_monthly_nok":60520,"rooms":2,"reference_kind":"occupation_group_median","evidence_url":"https://lonnsstatistikk.no/yrke/grafiske-og-multimediadesignere"},
  {"candidate_id":"candidate_health_b04_005","role":"Bioingeniør","occupation_code":"3212","reference_label":"Bioingeniører","gross_monthly_nok":56270,"rooms":1,"reference_kind":"occupation_group_median","evidence_url":"https://www.ssb.no/statbank/table/11418/?rxid=2811a876-7d7f-4164-90e6-2ce23a645f50"},
  {"candidate_id":"candidate_health_b04_009","role":"Overlege","occupation_code":"2212","reference_label":"Legespesialister","gross_monthly_nok":107160,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/legespesialister"},
  {"candidate_id":"candidate_health_b04_016","role":"Spesialistpsykolog","occupation_code":"2634","reference_label":"Psykologer","gross_monthly_nok":66270,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"}
 ];
 for(const spec of phase75){
  const candidate=people.find(p=>p.candidate_id===spec.candidate_id);
  if(!candidate||candidate.occupation!==spec.role||profiles.has(spec.candidate_id))return fail("phase75_role_mismatch");
  const profile={...spec,reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025,checked_on:"2026-12-14",pay_day:15,opening_ore:spec.rooms===1?1500000:2000000};
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:spec.rooms,householdId:"one_adult"}});
  const row=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!row.ok)return fail("phase75_projection_unavailable");
  profiles.set(spec.candidate_id,row);
 }
 // Phase 76: verified 2025 both-sex occupation medians (SSB 11418).
 // Seniority, discipline, individual employment contract and actual household are not inferred.
 const phase76=[
  {"candidate_id":"candidate_academic_b03_010","role":"Førsteamanuensis","occupation_code":"2310","reference_label":"Universitets- og høyskolelektorer/-lærere","gross_monthly_nok":62740,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418?loadedQueryId=10001951&timeType=top&timeValue=2"},
  {"candidate_id":"candidate_academic_b03_013","role":"Forskningsleder","occupation_code":"1223","reference_label":"Forsknings- og utviklingsledere","gross_monthly_nok":96010,"rooms":2,"reference_kind":"occupation_group_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_academic_b03_014","role":"Forskningsleder","occupation_code":"1223","reference_label":"Forsknings- og utviklingsledere","gross_monthly_nok":96010,"rooms":2,"reference_kind":"occupation_group_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_academic_b03_015","role":"Forskningsleder","occupation_code":"1223","reference_label":"Forsknings- og utviklingsledere","gross_monthly_nok":96010,"rooms":2,"reference_kind":"occupation_group_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_academic_b03_016","role":"Instituttleder","occupation_code":"1345","reference_label":"Ledere av utdanning og undervisning","gross_monthly_nok":75610,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_academic_b03_017","role":"Instituttleder","occupation_code":"1345","reference_label":"Ledere av utdanning og undervisning","gross_monthly_nok":75610,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_academic_b03_018","role":"Dekan","occupation_code":"1345","reference_label":"Ledere av utdanning og undervisning","gross_monthly_nok":75610,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_public_b05_002","role":"Saksbehandler (plan/bygg)","occupation_code":"2422","reference_label":"Høyere saksbehandlere i offentlig og privat virksomhet","gross_monthly_nok":61630,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418/?rxid=104778ee-46e7-4bdd-8f1e-f64b4328d2c6"},
  {"candidate_id":"candidate_public_b05_004","role":"Rådgiver","occupation_code":"2422","reference_label":"Høyere saksbehandlere i offentlig og privat virksomhet","gross_monthly_nok":61630,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418/?rxid=104778ee-46e7-4bdd-8f1e-f64b4328d2c6"},
  {"candidate_id":"candidate_public_b05_005","role":"Seniorrådgiver","occupation_code":"2422","reference_label":"Høyere saksbehandlere i offentlig og privat virksomhet","gross_monthly_nok":61630,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418/?rxid=104778ee-46e7-4bdd-8f1e-f64b4328d2c6"}
 ];
 for(const spec of phase76){
  const candidate=people.find(p=>p.candidate_id===spec.candidate_id);
  if(!candidate||candidate.occupation!==spec.role||profiles.has(spec.candidate_id))return fail("phase76_role_mismatch");
  const profile={...spec,reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025,checked_on:"2026-12-14",pay_day:15,opening_ore:spec.rooms===1?1500000:2000000};
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:spec.rooms,householdId:"one_adult"}});
  const row=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!row.ok)return fail("phase76_projection_unavailable");
  profiles.set(spec.candidate_id,row);
 }
 // Phase 82: 2025 SSB occupational medians, with seniority and assistant/management proxies explicitly marked.
 const phase82=[
  {"candidate_id":"candidate_health_b04_010","role":"Avdelingssykepleier","occupation_code":"1342","reference_label":"Ledere av helsetjenester","gross_monthly_nok":71330,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/ledere-av-helsetjenester"},
  {"candidate_id":"candidate_health_b04_011","role":"Miljøassistent","occupation_code":"3412","reference_label":"Miljøarbeidere innen sosiale fagfelt","gross_monthly_nok":52680,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418/?rxid=2811a876-7d7f-4164-90e6-2ce23a645f50"},
  {"candidate_id":"candidate_health_b04_012","role":"Miljøarbeider","occupation_code":"3412","reference_label":"Miljøarbeidere innen sosiale fagfelt","gross_monthly_nok":52680,"rooms":1,"reference_kind":"occupation_group_median","evidence_url":"https://www.ssb.no/statbank/table/11418/?rxid=2811a876-7d7f-4164-90e6-2ce23a645f50"},
  {"candidate_id":"candidate_health_b04_018","role":"Klinikkleder","occupation_code":"1342","reference_label":"Ledere av helsetjenester","gross_monthly_nok":71330,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/ledere-av-helsetjenester"},
  {"candidate_id":"candidate_public_b05_001","role":"Førstekonsulent","occupation_code":"2422","reference_label":"Høyere saksbehandlere i offentlig og privat virksomhet","gross_monthly_nok":61630,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/hoyere-saksbehandlere-i-offentlig-og-privat-virksomhet"},
  {"candidate_id":"candidate_public_b05_003","role":"Førstekonsulent","occupation_code":"2422","reference_label":"Høyere saksbehandlere i offentlig og privat virksomhet","gross_monthly_nok":61630,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/hoyere-saksbehandlere-i-offentlig-og-privat-virksomhet"},
  {"candidate_id":"candidate_culture_b06_004","role":"Kuratorassistent","occupation_code":"2621","reference_label":"Arkivarer og kuratorer","gross_monthly_nok":56080,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/arkivarer-og-kuratorer"},
  {"candidate_id":"candidate_culture_b06_005","role":"Senior kurator","occupation_code":"2621","reference_label":"Arkivarer og kuratorer","gross_monthly_nok":56080,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/arkivarer-og-kuratorer"},
  {"candidate_id":"candidate_culture_b06_010","role":"Fast musiker (band/ensemble)","occupation_code":"2652","reference_label":"Dirigenter, komponister, musikere og sangere","gross_monthly_nok":61710,"rooms":1,"reference_kind":"occupation_group_median","evidence_url":"https://lonnsstatistikk.no/yrke/dirigenter-komponister-musikere-og-sangere"},
  {"candidate_id":"candidate_culture_b06_018","role":"Regissør","occupation_code":"2654","reference_label":"Regissører","gross_monthly_nok":62500,"rooms":2,"reference_kind":"occupation_group_median","evidence_url":"https://lonnsstatistikk.no/yrke/regissorer"},
  {"candidate_id":"candidate_academic_b03_008","role":"Seniorforsker","occupation_code":"2631","reference_label":"Rådgivere/forskere, samfunnsøkonomi","gross_monthly_nok":71120,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/radgivere-forskere-samfunnsokonomi"}
 ];
 for(const spec of phase82){
  const candidate=people.find(p=>p.candidate_id===spec.candidate_id);
  if(!candidate||candidate.occupation!==spec.role||profiles.has(spec.candidate_id))return fail("phase82_role_mismatch");
  const profile={...spec,reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025,checked_on:"2026-12-14",pay_day:15,opening_ore:spec.rooms===1?1500000:2000000};
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:spec.rooms,householdId:"one_adult"}});
  const row=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!row.ok)return fail("phase82_projection_unavailable");
  profiles.set(spec.candidate_id,row);
 }
 // Phase 83: broad occupation comparisons, not exact job-title or individual salaries.
 const phase83=[
  {"candidate_id":"candidate_private_b02_018","role":"Lydtekniker","occupation_code":"3521","reference_label":"Teknikere innen radio og tv","gross_monthly_nok":57920,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/teknikere-innen-radio-og-tv"},
  {"candidate_id":"candidate_public_b05_006","role":"Organisasjonssekretær","occupation_code":"2421","reference_label":"Organisasjonsrådgivere mv.","gross_monthly_nok":70310,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/artikler/lonnsvekst-siste-10-ar"},
  {"candidate_id":"candidate_public_b05_007","role":"Organisasjonssekretær","occupation_code":"2421","reference_label":"Organisasjonsrådgivere mv.","gross_monthly_nok":70310,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/artikler/lonnsvekst-siste-10-ar"},
  {"candidate_id":"candidate_culture_b06_006","role":"Museumsdirektør","occupation_code":"1431","reference_label":"Sports-, rekreasjons- og kultursenterledere","gross_monthly_nok":62500,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/sports-rekreasjons-og-kultursenterledere"},
  {"candidate_id":"candidate_culture_b06_007","role":"Sceneassistent","occupation_code":"3439","reference_label":"Andre yrker innen estetiske fag","gross_monthly_nok":53750,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrkesgruppe/yrker-innen-estetiske-fag-343"},
  {"candidate_id":"candidate_culture_b06_008","role":"Tekniker (lys/lyd)","occupation_code":"3521","reference_label":"Teknikere innen radio og tv","gross_monthly_nok":57920,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/teknikere-innen-radio-og-tv"},
  {"candidate_id":"candidate_culture_b06_014","role":"Skuespiller / danser","occupation_code":"2655","reference_label":"Skuespillere (profilens fagområde er skuespill)","gross_monthly_nok":53840,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://www.ssb.no/statbank/table/11418?sq=30119550"},
  {"candidate_id":"candidate_culture_b06_015","role":"Dramaturg","occupation_code":"2641","reference_label":"Forfattere mv.","gross_monthly_nok":66300,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/forfattere-mv"},
  {"candidate_id":"candidate_culture_b06_016","role":"Teatersjef","occupation_code":"1431","reference_label":"Sports-, rekreasjons- og kultursenterledere","gross_monthly_nok":62500,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/sports-rekreasjons-og-kultursenterledere"},
  {"candidate_id":"candidate_culture_b06_017","role":"Manusmedarbeider","occupation_code":"2641","reference_label":"Forfattere mv.","gross_monthly_nok":66300,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/forfattere-mv"}
 ];
 for(const spec of phase83){
  const candidate=people.find(p=>p.candidate_id===spec.candidate_id);
  if(!candidate||candidate.occupation!==spec.role||profiles.has(spec.candidate_id))return fail("phase83_role_mismatch");
  const profile={...spec,reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025,checked_on:"2026-12-14",pay_day:15,opening_ore:spec.rooms===1?1500000:2000000};
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:spec.rooms,householdId:"one_adult"}});
  const row=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!row.ok)return fail("phase83_projection_unavailable");
  profiles.set(spec.candidate_id,row);
 }
 // Phase 84: remaining defensible broad comparisons; unknown employment terms remain explicit.
 const phase84=[
  {"candidate_id":"candidate_private_b02_012","role":"Ingeniør","occupation_code":"3119","reference_label":"Andre ingeniører","gross_monthly_nok":68780,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/andre-ingeniorer"},
  {"candidate_id":"candidate_private_b02_022","role":"Bygningsarbeider","occupation_code":"9313","reference_label":"Hjelpearbeidere i bygg (lavere kompetansescenario)","gross_monthly_nok":43690,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/hjelpearbeidere-i-bygg"},
  {"candidate_id":"candidate_academic_b03_003","role":"Forskningsassistent","occupation_code":"2633","reference_label":"Rådgivere/forskere, humanistiske fag","gross_monthly_nok":58380,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/radgivere-forskere-humanistiske-fag"},
  {"candidate_id":"candidate_academic_b03_009","role":"Seniorforsker","occupation_code":"2632","reference_label":"Rådgivere/forskere, samfunnsvitenskap (samfunnsgeografi som scenario)","gross_monthly_nok":68360,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/radgivere-forskere-samfunnsvitenskap"},
  {"candidate_id":"candidate_health_b04_013","role":"Aktivitetsleder (omsorgsarbeid)","occupation_code":"3412","reference_label":"Miljøarbeidere innen sosiale fagfelt","gross_monthly_nok":52680,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/miljoarbeidere-innen-sosiale-fagfelt"},
  {"candidate_id":"candidate_culture_b06_003","role":"Formidler","occupation_code":"2355","reference_label":"Andre lærere i estetiske fag (kunstpedagogisk sammenligning)","gross_monthly_nok":50970,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrkesgruppe/undervisningsyrker-23"},
  {"candidate_id":"candidate_culture_b06_012","role":"Redaksjonsmedarbeider","occupation_code":"2641","reference_label":"Forfattere mv. (manusarbeid som sammenligning)","gross_monthly_nok":66300,"rooms":1,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/forfattere-mv"},
  {"candidate_id":"candidate_culture_b06_013","role":"Redaktør (bok)","occupation_code":"2641","reference_label":"Forfattere mv. (bokredaksjon som sammenligning)","gross_monthly_nok":66300,"rooms":2,"reference_kind":"broader_occupation_proxy_median","evidence_url":"https://lonnsstatistikk.no/yrke/forfattere-mv"}
 ];
 for(const spec of phase84){
  const candidate=people.find(p=>p.candidate_id===spec.candidate_id);
  if(!candidate||candidate.occupation!==spec.role||profiles.has(spec.candidate_id))return fail("phase84_role_mismatch");
  const profile={...spec,reviewed:true,mode:"fictional_test_only",source:"https://www.ssb.no/statbank/table/11418/",reference_year:2025,checked_on:"2026-12-14",pay_day:15,opening_ore:spec.rooms===1?1500000:2000000};
  const household=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.candidate_id,reviewed:true,areaId:"oslo_baerum",rooms:spec.rooms,householdId:"one_adult"}});
  const row=monthlyHousehold({candidate,household,config,calculator,profile,clockMinute,enabled});
  if(!row.ok)return fail("phase84_projection_unavailable");
  profiles.set(spec.candidate_id,row);
 }
 const conditionalBudgets=conditionalEducationPensionBudgets(input);
 if(!conditionalBudgets)return fail("conditional_budget_unavailable");
 const variableBudgets=conditionalBusinessBenefitBudgets(input);
 if(!variableBudgets)return fail("variable_budget_unavailable");
 const officeBudgets=conditionalPublicOfficeBudgets(input);
 if(!officeBudgets)return fail("office_budget_unavailable");
 const sportBudgets=conditionalSportBudgets(input);
 if(!sportBudgets)return fail("sport_budget_unavailable");
 const trainingBudgets=conditionalTrainingBudgets(input);
 if(!trainingBudgets)return fail("training_budget_unavailable");
 const conditionalIds=new Set([...conditionalBudgets.rows,...variableBudgets.rows,...officeBudgets.rows,...sportBudgets.rows,...trainingBudgets.rows].map(r=>r.candidate_id));
 const reviewSpecs=[{"id":"candidate_private_b02_013","role":"Prosjektleder","reason":"Bransje, prosjektansvar og stillingsnivå må fastsettes.","source":null},{"id":"candidate_academic_b03_002","role":"Laboratorieassistent","reason":"Kjemilaboratorium: kvalifikasjonsnivå, teknikeroppgaver og stillingskode må fastsettes.","source":null},{"id":"candidate_academic_b03_007","role":"Forsker","reason":"Informatikk: forskerstilling, institusjon og stillingskode må fastsettes.","source":null},{"id":"candidate_health_b04_008","role":"Lege i spesialisering","reason":"Helseforetak og gjennomført spesialiseringstid må fastsettes; lokale minstelønnssatser varierer.","source":"https://www.legeforeningen.no/jus-og-arbeidsliv/avtaler-for/leger-ansatt-pa-sykehus/offentlige-sykehus/minimumslonn-sykehus/"},{"id":"candidate_health_b04_017","role":"Fagansvarlig","reason":"Grunnutdanning, fagansvar og eventuell lederfunksjon må fastsettes.","source":null},{"id":"candidate_culture_b06_002","role":"Gallerimedarbeider","reason":"Publikumsservice, salg eller kuratoroppgaver og stillingsprosent må fastsettes.","source":null},{"id":"candidate_private_b02_007","role":"Pensjonert lærer","reason":"61 år: faktisk finansieringsgrunnlag, opptjening og fødselsdato må avklares; ingen alderspensjon antas.","source":"https://www.nav.no/alderspensjon"}];
 const reviewHolds=[];
 for(const spec of reviewSpecs){
  const candidate=people.find(p=>p.candidate_id===spec.id&&p.occupation===spec.role);
  if(!candidate||profiles.has(spec.id)||conditionalIds.has(spec.id))return fail("review_hold_mismatch");
  const house=householdReferences({candidate,config,calculator,enabled,selection:{candidate_id:spec.id,reviewed:true,areaId:"oslo_baerum",rooms:1,householdId:"one_adult"}});
  if(!house.ok)return fail("review_hold_household_unavailable");
  reviewHolds.push({candidate_id:spec.id,name:candidate.name,role:spec.role,reason:spec.reason,source:spec.source,partial_household_cost_ore:house.monthly.partial_total_ore,actual_income_ore:null,booked_income_ore:0,mode:"review_hold_only",live_activation:false,persist:false,charge_player:false});
 }
 const reviewIds=new Set(reviewHolds.map(x=>x.candidate_id));
 if(people.some(p=>Number(profiles.has(p.candidate_id))+Number(conditionalIds.has(p.candidate_id))+Number(reviewIds.has(p.candidate_id))!==1))return fail("coverage_partition_mismatch");
 const counts={};
 const rows=people.map(p=>{
  const role=p.occupation,projected=profiles.get(p.candidate_id);
  const category=p.candidate_id.startsWith("candidate_sport_")?"sport_income_review":/^Pensjonert /.test(role)?"pension_review":/^(Masterstudent|Student i )/.test(role)?"student_finance_review":role==="Arbeidssøker"?"benefit_eligibility_review":/^(Selvstendig |Billedkunstner$|Utøvende musiker$|Forfatter$)/.test(role)?"self_employment_review":/^(Stortingsrepresentant|Ordfører|Statssekretær|Statsråd|Statsminister)/.test(role)?"public_office_review":/^(Lærling|Studentassistent|Stipendiat|Postdoktor)/.test(role)?"training_contract_review":"employment_reference_review";
  const status=projected?"projected_reference":"unresolved";
  counts[category]=(counts[category]||0)+1;
  return {candidate_id:p.candidate_id,name:p.name,occupation:role,category,status,monthly:projected||null,reason:projected?null:reviewHolds.find(x=>x.candidate_id===p.candidate_id)?.reason||"conditional_reference_not_booked"};
 });
 const activityBudgets=populationActivityBudgets({rows,config,first,second,clockMinute,enabled});
 if(!activityBudgets)return fail("activity_budget_unavailable");
 return {ok:true,rows,counts,activity_budgets:activityBudgets,conditional_budgets:conditionalBudgets,variable_budgets:variableBudgets,office_budgets:officeBudgets,sport_budgets:sportBudgets,training_budgets:trainingBudgets,review_holds:reviewHolds,modeled_count:profiles.size+conditionalIds.size,conditional_count:conditionalIds.size,review_hold_count:reviewHolds.length,total:rows.length,projected_count:profiles.size,unresolved_count:rows.length-profiles.size,new_monthly:rows.filter(r=>r.monthly&&!established.some(e=>e.candidate_id===r.candidate_id)).map(r=>r.monthly),mode:"fictional_test_only",live_activation:false,charge_player:false,persist:false};
}
return Object.freeze({project,opportunities,cyclingCircle,membershipIndex,prioritizeAppointments,populationEconomicRegistry,activityAffordability,documentedCulturePriceReview,populationAgentMemory,populationAgentIntelligence,populationAgentDailyPlans,populationAgentActionHistory,expandedMonth,expandedFood,restaurantChoices,rehearsalRestaurantChoices,restaurantMeeting,restaurantFoodProjection,foodLedger,rehearsalFood,compareFoodQuote,monthlyHousehold,rehearsalMonth,householdReferences,restaurantPriceOption,rehearsalHouseholds,weeklyRhythm,rehearsalWeek,dailyRhythm,rehearsalDailyRhythm,projectNeeds,needsPreferences,rehearsalNeeds,rehearsalPriorities:input=>rehearsalPriorities(input,prioritizeAppointments),replayRehearsal:input=>replayRehearsal(input,project),planMeetings:input=>planMeetings(input,opportunities),reviewWindows,gardenInteraction,repeatGarden,interestCircles,additionalArrivalInteractions,groupPlans:input=>groupPlans(input,opportunities),introducePoetryGroup:input=>introducePoetryGroup(input,x=>groupPlans(x,opportunities)),poetryCircle:input=>poetryCircle(input,x=>introducePoetryGroup(x,y=>groupPlans(y,opportunities)))});
});
