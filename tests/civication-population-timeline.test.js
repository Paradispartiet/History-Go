const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const schedule = require("../js/Civication/systems/civicationPopulationSchedule.js");
const timeline = require("../js/Civication/systems/civicationPopulationTimeline.js");
const read = p => JSON.parse(fs.readFileSync(path.join(__dirname,"..",p),"utf8"));
const source = read("docs/civication/character-candidates-108.json");
const locations = read("data/Civication/map/phaseLocations.json");
const crosswalk = read("docs/civication/character-candidates-108.activity-crosswalk.json");
const population = schedule.buildPopulation(source,locations);
const anchor = "2026-01-05";
const week = timeline.occurrences(population,anchor,1,7);
const nora = week.find(x=>x.routine_id==="candidate_private_b02_001:0");
const request = {placeId:"deichman_bjorvika",partialParticipationAccepted:true,earliestAbsoluteMinute:nora.start_absolute_minute,latestAbsoluteMinute:nora.end_absolute_minute};

test("two weeks contain distinct occurrences of all independent candidate routines",()=>{
  const next=timeline.occurrences(population,anchor,8,14);
  assert.equal(week.length,216);
  assert.equal(next.length,216);
  assert.equal(new Set([...week,...next].map(x=>x.occurrence_id)).size,432);
  assert.ok(week.every(x=>!x.player_required&&!x.location_confirmed));
  assert.deepEqual(week,timeline.occurrences(population,anchor,1,7));
});
test("every reviewed duration mismatch offers a bounded window without changing the NPC's activity",()=>{
  const rows=crosswalk.rows.filter(r=>r.reason==="duration_mismatch");
  assert.equal(rows.length,37);
  for(const r of rows){
    const o=week.find(x=>x.routine_id===r.routine_id);
    const options=timeline.participationWindows(o,crosswalk,{placeId:r.reviewed_venue_options[0],partialParticipationAccepted:true,earliestAbsoluteMinute:o.start_absolute_minute,latestAbsoluteMinute:o.end_absolute_minute});
    assert.equal(options.length,1);
    const option=options[0];
    assert.equal(option.npc_duration_minutes,o.duration_minutes);
    assert.equal(option.duration_minutes,r.target_duration_minutes);
    assert.ok(option.latest_start_absolute_minute+option.duration_minutes<=o.end_absolute_minute);
    assert.equal(option.runtime_validation_required,true);
    assert.equal(option.send_invitation,false);
    assert.equal(option.charge_player,false);
  }
});
test("partial participation fails closed on missing consent, wrong location or insufficient time",()=>{
  assert.equal(timeline.participationWindows(nora,crosswalk,request)[0].duration_minutes,45);
  assert.equal(nora.duration_minutes,60);
  for(const changes of [{partialParticipationAccepted:false},{placeId:"unknown"},{latestAbsoluteMinute:request.earliestAbsoluteMinute+44}]){
    assert.deepEqual(timeline.participationWindows(nora,crosswalk,{...request,...changes}),[]);
  }
});
test("a planned activity is not actual presence or confirmed completion",()=>{
  const at=m=>timeline.viewAt(population,{startDateISO:anchor,dayIndex:2,currentMinutes:m}).find(x=>x.occurrence_id===nora.occurrence_id);
  assert.equal(at(1079).status,"upcoming");
  assert.equal(at(1080).status,"within_planned_window");
  assert.equal(at(1140).status,"elapsed_unconfirmed");
  assert.equal(at(1140).completion_confirmed,false);
  assert.equal(at(1080).visible_on_map,false);
});
test("midnight preserves the original occurrence and invalid dates are rejected",()=>{
  const modified=JSON.parse(JSON.stringify(source));
  Object.assign(modified.batches[0].people[0].weekly_routine[0],{weekday:"sunday",start:"23:45",duration_minutes:60});
  const pop=schedule.buildPopulation(modified,locations);
  const late=timeline.viewAt(pop,{startDateISO:anchor,dayIndex:8,currentMinutes:15}).find(x=>x.routine_id===nora.routine_id);
  assert.equal(late.day_index,7);
  assert.equal(late.status,"within_planned_window");
  assert.ok(timeline.occurrences(pop,anchor,1,1).every(x=>x.day_index>=1));
  assert.throws(()=>timeline.occurrences(pop,"2026-02-30",1,7),/Invalid game date/);
});
