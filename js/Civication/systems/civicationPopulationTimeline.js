// Pure staging timeline in game time. NPC plans are independent of player participation. No persistence, presence, booking or payment.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationTimeline=api;})(typeof window!=="undefined"?window:null,function factory(){
  "use strict";
  const DAYS=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"],DAY=1440,MS=86400000;
  function dateOf(iso){
    if(typeof iso!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(iso))throw new TypeError("Expected ISO game start date");
    const n=Date.parse(iso+"T00:00:00Z");
    if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==iso)throw new TypeError("Invalid game date");
    return n;
  }
  function dayIndex(n){if(!Number.isSafeInteger(n)||n<1||n>365000)throw new RangeError("Invalid game day");return n;}
  function minute(n){if(!Number.isInteger(n)||n<0||n>=DAY)throw new RangeError("Invalid minute of game day");return n;}
  function asMinute(s){const [h,m]=s.split(":").map(Number);return h*60+m;}
  function occurrences(population,startDateISO,fromDay,throughDay){
    const epoch=dateOf(startDateISO),from=dayIndex(fromDay),to=dayIndex(throughDay);
    if(to<from||to-from>=31)throw new RangeError("Invalid game day range");
    const out=[];
    // Include a previous-day occurrence only if it overlaps the requested window.
    for(let d=Math.max(1,from-1);d<=to;d++){
      const weekday=DAYS[new Date(epoch+(d-1)*MS).getUTCDay()];
      for(const person of population)for(const r of person.routines){
        if(r.weekday!==weekday)continue;
        const start=(d-1)*DAY+asMinute(r.start),end=start+r.duration_minutes;
        if(end<=(from-1)*DAY)continue;
        out.push(Object.freeze({occurrence_id:`population:${startDateISO}:${d}:${r.routine_id}`,candidate_id:person.candidate_id,routine_id:r.routine_id,activity:r.activity,location_category_id:r.location_category_id,day_index:d,game_date:new Date(epoch+(d-1)*MS).toISOString().slice(0,10),start_absolute_minute:start,end_absolute_minute:end,duration_minutes:r.duration_minutes,location_confirmed:false,status:"planned",player_required:false}));
      }
    }
    return Object.freeze(out.sort((a,b)=>a.start_absolute_minute-b.start_absolute_minute||a.occurrence_id.localeCompare(b.occurrence_id)));
  }
  function viewAt(population,clock){
    const d=dayIndex(clock?.dayIndex),now=(d-1)*DAY+minute(clock?.currentMinutes);
    return Object.freeze(occurrences(population,clock.startDateISO,d,d).map(o=>Object.freeze({...o,status:now<o.start_absolute_minute?"upcoming":now<o.end_absolute_minute?"within_planned_window":"elapsed_unconfirmed",visible_on_map:false,completion_confirmed:false})));
  }
  function participationWindows(occurrence,crosswalk,request){
    if(!occurrence||crosswalk?.schema!=="civication_population_activity_crosswalk_v1"||!Array.isArray(crosswalk.rows)||!request||typeof request.placeId!=="string"||request.partialParticipationAccepted!==true)return [];
    const matches=crosswalk.rows.filter(r=>r.routine_id===occurrence.routine_id&&r.candidate_id===occurrence.candidate_id&&r.activity===occurrence.activity&&r.duration_minutes===occurrence.duration_minutes);
    if(matches.length!==1)return [];
    const r=matches[0],duration=r.target_duration_minutes;
    if(!["duration_mismatch","requires_runtime_validation"].includes(r.reason)||!r.reviewed_venue_options.includes(request.placeId)||!Number.isInteger(duration)||duration<1||duration>occurrence.duration_minutes)return [];
    const start=request.earliestAbsoluteMinute,end=request.latestAbsoluteMinute;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start||start<0)return [];
    const earliest=Math.max(start,occurrence.start_absolute_minute),latest=Math.min(end,occurrence.end_absolute_minute)-duration;
    if(earliest>latest)return [];
    // A window is an option, never a reservation or a claim of presence.
    return [Object.freeze({occurrence_id:occurrence.occurrence_id,routine_id:r.routine_id,kind:r.proposed_kind,place_id:request.placeId,earliest_start_absolute_minute:earliest,latest_start_absolute_minute:latest,duration_minutes:duration,npc_duration_minutes:occurrence.duration_minutes,status:"review_only",runtime_validation_required:true,send_invitation:false,charge_player:false})];
  }
  return Object.freeze({occurrences,viewAt,participationWindows});
});
