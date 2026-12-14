// Read-only directory of actually met fictional characters. Uses existing relationship, calendar and mail stores.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationDirectory=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isCandidate=x=>typeof x==="string"&&/^candidate_[a-z0-9_]+$/.test(x);
function contextFor(input,id){
 if(!input||!isCandidate(id)||!Array.isArray(input.reconciledIds)||!input.reconciledIds.includes(id)||!input.relationships||!input.card?.build)return null;
 const friendId="npc:"+id,relationship=input.relationships[friendId];
 if(!relationship||relationship.friendId!==friendId||!Number.isInteger(relationship.relationshipLevel)||relationship.relationshipLevel<1||relationship.relationshipLevel>5||!Array.isArray(relationship.socialHistory)||!relationship.socialHistory.some(h=>h.responseId==="reply"&&typeof h.messageId==="string"&&h.messageId.trim()))return null;
 return {...input,candidateId:id,relationship};
}
function detail(input,friendId){
 if(typeof friendId!=="string"||!friendId.startsWith("npc:"))return null;
 const ctx=contextFor(input,friendId.slice(4));
 return ctx?input.card.build(ctx):null;
}
function list(input,query=""){
 if(!Array.isArray(input?.population)||!Array.isArray(input.reconciledIds))return [];
 const q=String(query||"").trim().toLocaleLowerCase("nb-NO"),seen=new Set(),out=[];
 for(const p of input.population){
  if(seen.has(p.candidate_id))continue;
  seen.add(p.candidate_id);
  const c=detail(input,"npc:"+p.candidate_id);
  if(!c)continue;
  const row={friendId:c.friendId,name:c.profile.name,occupation:c.profile.occupation,relationshipLevel:c.relationship.level,relationshipLabel:c.relationship.label,sharedMemories:c.memories.length,upcomingAppointments:c.shared.length};
  if(q&&![row.name,row.occupation,row.relationshipLabel].some(s=>String(s??"").toLocaleLowerCase("nb-NO").includes(q)))continue;
  out.push(row);
 }
 return out.sort((a,b)=>b.relationshipLevel-a.relationshipLevel||a.name.localeCompare(b.name,"nb")||a.friendId.localeCompare(b.friendId));
}
function render(rows){
 if(!Array.isArray(rows)||!rows.length)return '<section aria-label="Bekjentskaper"><h3>Bekjentskaper</h3><p>Ingen nye bekjentskaper ennå. Bli kjent med personer gjennom møter i spillet.</p></section>';
 return '<section aria-label="Bekjentskaper"><h3>Bekjentskaper</h3><p>Personer du har møtt i spillet.</p><ul>'+rows.map(r=>'<li><button type="button" class="civi-btn secondary" data-civi-population-friend="'+esc(r.friendId)+'">'+esc(r.name)+'</button><small> '+esc(r.occupation||"")+" · "+esc(r.relationshipLabel)+' · '+esc(r.sharedMemories)+' felles minner</small></li>').join("")+'</ul></section>';
}
// Runtime is supplied by a trusted simulation adapter. Never load staging
// profiles or infer a reconciled identity in the presentation layer.
function liveContext(w){
 if(w?.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return null;
 const adapter=w.CivicationPopulationRuntimeAdapter,raw=adapter?.getCharacterDirectoryData?.();
 if(!raw||!Array.isArray(raw.reconciledIds)||!Array.isArray(raw.population)||!raw.source||!w.CivicationPopulationCharacterCard||!w.CivicationPopulationTimeline||!w.CivicationRelationshipEngine)return null;
 const relationships={};
 for(const id of raw.reconciledIds){
  if(!isCandidate(id))continue;
  const fid="npc:"+id,r=w.CivicationFriendMessages?.getSocialRelationship?.(fid);
  if(r?.friendId===fid)relationships[fid]=r;
 }
 return {source:raw.source,population:raw.population,reconciledIds:raw.reconciledIds,placeNames:raw.placeNames||{},card:w.CivicationPopulationCharacterCard,timeline:w.CivicationPopulationTimeline,engine:w.CivicationRelationshipEngine,clock:w.CivicationCalendar?.getClock?.(),relationships,receipts:w.CivicationMailEngine?.getPopulationActivityReceipts?.()||[],appointments:w.CivicationMailEngine?.getPopulationUpcomingAppointments?.()||[]};
}
return Object.freeze({list,detail,render,liveContext});
});
