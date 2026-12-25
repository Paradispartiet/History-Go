// Phase 8A: read-only staging preflight. Never activates characters or writes player state.
(function(root,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(root)root.CivicationAIIntegrationPreflight=api;})(typeof window!=="undefined"?window:null,function(){
"use strict";
const check=(ok,message)=>{if(!ok)throw Error(message);};
const normalize=x=>String(x??"").normalize("NFKC").trim().toLocaleLowerCase("nb-NO");
const str=x=>typeof x==="string"&&x.trim().length>0;
function inspect(source,bindings,existing=[]){
 check(source?.kind==="civication_character_editorial_collection"&&source.version===1&&Array.isArray(source.batches),"Invalid candidate source");
 check(bindings?.schema==="civication_candidate_actor_bindings_v1"&&Array.isArray(bindings.bindings)&&Array.isArray(bindings.held),"Invalid bindings");
 const people=source.batches.flatMap(b=>{check(Array.isArray(b.people),"Invalid batch");return b.people;});
 const identities=new Map(),names=new Set(),occupied=new Set(existing.flatMap(p=>[normalize(p.id),normalize(p.name)]));
 for(const p of people){check(str(p.candidate_id)&&str(p.name)&&Array.isArray(p.interests)&&p.interests.every(str)&&p.initial_relationship==="unmet","Invalid candidate");const name=normalize(p.name);check(!identities.has(p.candidate_id)&&!names.has(name),"Duplicate candidate");identities.set(p.candidate_id,p);names.add(name);}
 check(people.length===source.total_candidates&&people.length===bindings.counts?.candidates,"Candidate count mismatch");
 const assigned=new Set(),actors=new Set(),rows=[];
 for(const b of bindings.bindings){const p=identities.get(b.candidate_id),a=b.actor_spec;check(p&&!assigned.has(b.candidate_id)&&a?.actor_type==="fictional_npc"&&a.actor_id==="npc:"+b.candidate_id&&str(a.role_ref?.category)&&str(a.role_ref?.role_scope)&&b.initial_relationship==="unmet","Invalid actor binding");check(!actors.has(a.actor_id),"Duplicate actor");assigned.add(b.candidate_id);actors.add(a.actor_id);const collision=occupied.has(normalize(p.name))||occupied.has(normalize(p.candidate_id))||occupied.has(normalize(a.actor_id));rows.push({candidateId:p.candidate_id,actorId:a.actor_id,name:p.name,interests:p.interests.slice(),roleRef:{...a.role_ref},status:collision?"identity_collision":"pending_reconciliation",activationAllowed:false});}
 for(const h of bindings.held){const p=identities.get(h.candidate_id);check(p&&!assigned.has(h.candidate_id)&&!h.actor_spec,"Invalid held candidate");assigned.add(h.candidate_id);rows.push({candidateId:p.candidate_id,actorId:null,name:p.name,interests:p.interests.slice(),roleRef:null,status:"held",activationAllowed:false});}
 check(assigned.size===people.length&&bindings.bindings.length===bindings.counts.bound_specs&&bindings.held.length===bindings.counts.held,"Invalid partition");
 return {version:1,total:rows.length,bound:actors.size,held:bindings.held.length,collisions:rows.filter(r=>r.status==="identity_collision").length,activated:0,rows};
}
function project(snapshot,report){check(snapshot?.authority==="minute-calendar"&&Number.isSafeInteger(snapshot.calendar?.minute)&&snapshot.calendar.minute>=0&&snapshot.calendar.agents&&report?.version===1&&Array.isArray(report.rows),"Invalid snapshot");return report.rows.filter(r=>r.actorId&&r.status==="pending_reconciliation"&&Object.prototype.hasOwnProperty.call(snapshot.calendar.agents,r.actorId)).map(r=>{const a=snapshot.calendar.agents[r.actorId];check(str(a.placeId)&&Number.isSafeInteger(a.balanceOre)&&a.balanceOre>=0,"Invalid actor state");return {actorId:r.actorId,name:r.name,placeId:a.placeId,minute:snapshot.calendar.minute,balanceOre:a.balanceOre,simulated:true,readOnly:true};});}
return Object.freeze({inspect,project});
});
