// Pure, opt-in staging simulation. No map, persistence, real-world tracking or invitations.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationSchedule=api;})(typeof window!=="undefined"?window:null,function factory(){
  "use strict";
  const DAYS=["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
  const WEEK=10080;
  function minutes(value){
    if(typeof value!=="string"||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))throw new TypeError("Invalid local game time");
    const [h,m]=value.split(":").map(Number);return h*60+m;
  }
  function weekday(value){const i=DAYS.indexOf(value);if(i<0)throw new TypeError("Invalid game weekday");return i;}
  function buildPopulation(source,locations){
    if(source?.kind!=="civication_character_editorial_collection"||!Array.isArray(source.batches)||!Array.isArray(locations?.phaseLocations))throw new TypeError("Expected staging profiles and location catalog");
    const locationIds=new Set(locations.phaseLocations.map(x=>x.id));
    const ids=new Set();
    const rows=[];
    for(const batch of source.batches){
      for(const p of batch.people){
        if(typeof p.candidate_id!=="string"||!p.candidate_id.startsWith("candidate_")||ids.has(p.candidate_id)||p.initial_relationship!=="unmet"||!Array.isArray(p.weekly_routine))throw new TypeError("Invalid staging identity");
        ids.add(p.candidate_id);
        const routines=p.weekly_routine.map((r,index)=>{
          const start=weekday(r.weekday)*1440+minutes(r.start);
          if(!Number.isInteger(r.duration_minutes)||r.duration_minutes<1||r.duration_minutes>1440||!locationIds.has(r.location_category_id)||typeof r.activity!=="string"||!r.activity.trim())throw new TypeError("Invalid routine");
          return Object.freeze({routine_id:p.candidate_id+":"+index,weekday:r.weekday,start:r.start,start_minute:start,duration_minutes:r.duration_minutes,location_category_id:r.location_category_id,activity:r.activity});
        });
        for(let a=0;a<routines.length;a++)for(let b=a+1;b<routines.length;b++){
          const x=routines[a],y=routines[b];
          if([0,-WEEK,WEEK].some(offset=>x.start_minute<y.start_minute+offset+y.duration_minutes&&y.start_minute+offset<x.start_minute+x.duration_minutes))throw new RangeError("Overlapping candidate routines: "+p.candidate_id);
        }
        rows.push(Object.freeze({candidate_id:p.candidate_id,name:p.name,scope:batch.scope,initial_relationship:"unmet",private_constraint:p.private_constraint??null,routines:Object.freeze(routines)}));
      }
    }
    return Object.freeze(rows);
  }
  function activitiesAt(population,day,time){
    const now=weekday(day)*1440+minutes(time);
    return Object.freeze(population.flatMap(person=>person.routines.filter(r=>((now-r.start_minute+WEEK)%WEEK)<r.duration_minutes).map(r=>Object.freeze({candidate_id:person.candidate_id,routine_id:r.routine_id,location_category_id:r.location_category_id,activity:r.activity,status:"planned_not_confirmed",visible_on_map:false}))));
  }
  /** @param {{person?: any, routine?: any, context?: any}} [options] */
  function assessInvitation({person,routine,context}={}){
    const reasons=[];
    if(!person||!routine||!person.routines?.some(r=>r===routine))reasons.push("unknown_routine");
    if(context?.acquaintanceConfirmed!==true)reasons.push("not_acquainted");
    if(context?.mutualAvailabilityConfirmed!==true)reasons.push("availability_unconfirmed");
    if(context?.privateConstraintsCleared!==true)reasons.push("private_constraints_unconfirmed");
    if(!routine||typeof context?.verifiedActivityId!=="string"||!context.verifiedActivityId.trim()||context?.verifiedRoutineId!==routine.routine_id)reasons.push("activity_binding_unverified");
    if(context?.identityReconciled!==true)reasons.push("identity_unreconciled");
    return Object.freeze({eligible_for_review:reasons.length===0,reasons:Object.freeze(reasons),send_invitation:false});
  }
  return Object.freeze({buildPopulation,activitiesAt,assessInvitation});
});
