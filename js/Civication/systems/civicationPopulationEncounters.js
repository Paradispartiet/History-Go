// Staging-only adapter. Explicit simulated venue/occurrence confirmations; existing relationship engine owns all progression. No IO or automatic activation.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationEncounters=api;})(typeof window!=="undefined"?window:null,function factory(){
  "use strict";
  const DAYS=["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
  const PHASES=new Set(["morning","work","leisure","evening","reflection"]);
  const WEEK=10080;
  const text=x=>typeof x==="string"?x.trim():"";
  const key=(candidateId,day,routineId)=>`population-encounter:${candidateId}:${day}:${routineId}`;
  function opportunitiesAt(schedule,population,context,engine,relationships={}){
    if(!Number.isSafeInteger(context?.dayIndex)||context.dayIndex<1||!PHASES.has(context.phase)||!text(context.locationId)||context.playerPresent!==true||context.locationVerified!==true||!Array.isArray(context.verifiedBindings)||!Array.isArray(context.reconciledIds))return [];
    const day=DAYS.indexOf(context.weekday);
    if(day<0||typeof context.time!=="string"||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(context.time))return [];
    const [h,m]=context.time.split(":").map(Number),now=day*1440+h*60+m;
    const ready=new Set(context.reconciledIds);
    return schedule.activitiesAt(population,context.weekday,context.time).flatMap(activity=>{
      if(!ready.has(activity.candidate_id))return [];
      const person=population.find(x=>x.candidate_id===activity.candidate_id);
      const routine=person?.routines.find(x=>x.routine_id===activity.routine_id);
      if(!routine)return [];
      const elapsed=(now-routine.start_minute+WEEK)%WEEK;
      const occurrenceDay=context.dayIndex-Math.floor((elapsed+1439-(h*60+m))/1440);
      if(occurrenceDay<1)return [];
      const verified=context.verifiedBindings.filter(b=>b.routine_id===routine.routine_id&&b.occurrence_day_index===occurrenceDay&&b.status==="confirmed"&&b.contact_allowed===true&&text(b.activity_id)&&b.location_id===context.locationId&&b.location_category_id===routine.location_category_id);
      if(verified.length!==1)return [];
      const friendId="npc:"+person.candidate_id;
      const previous=relationships[friendId];
      if(previous&&previous.friendId!==friendId)return [];
      if(!engine.shouldShowFriendAsSocialEncounter(friendId,context.phase,context.locationId,previous))return [];
      const eventId=key(person.candidate_id,occurrenceDay,routine.routine_id);
      if(previous?.socialHistory?.some(x=>x.messageId===eventId))return [];
      return [{eventId,friendId,candidateId:person.candidate_id,name:person.name,routineId:routine.routine_id,activityId:verified[0].activity_id,locationId:context.locationId,phase:context.phase,status:"encounter_available",automaticFriendship:false}];
    });
  }
  /** @param {{schedule?: any, population?: any, context?: any, engine?: any, relationships?: any, eventId?: any, playerApproached?: any, npcResponse?: any}} [options] */
  function applyEncounter({schedule,population,context,engine,relationships={},eventId,playerApproached,npcResponse}={}){
    if(playerApproached!==true||!["reply","ignore","decline"].includes(npcResponse)||!text(eventId))return {ok:false,reason:"no_confirmed_interaction"};
    const event=opportunitiesAt(schedule,population,context,engine,relationships).find(x=>x.eventId===eventId);
    if(!event)return {ok:false,reason:"encounter_not_available"};
    const base=relationships[event.friendId]??{friendId:event.friendId,relationshipLevel:0,trust:0,familiarity:0,socialHistory:[]};
    const message={id:event.eventId,friendId:event.friendId,phase:event.phase,locationId:event.locationId,actionId:"approach"};
    const response={messageId:event.eventId,friendId:event.friendId,phase:event.phase,locationId:event.locationId,actionId:"approach",responseId:npcResponse};
    const relationship=engine.updateRelationshipFromSocialResponse(message,response,base);
    return {ok:true,relationship,summary:engine.buildRelationshipSummary(relationship),persisted:false,invitationSent:false};
  }
  return Object.freeze({opportunitiesAt,applyEncounter});
});
