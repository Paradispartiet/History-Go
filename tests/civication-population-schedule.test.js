const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildPopulation, activitiesAt, assessInvitation } = require("../js/Civication/systems/civicationPopulationSchedule.js");
const read = p => JSON.parse(fs.readFileSync(path.join(__dirname, "..", p), "utf8"));
const source = read("docs/civication/character-candidates-108.json");
const locations = read("data/Civication/map/phaseLocations.json");
const population = buildPopulation(source, locations);
const person = population.find(p => p.candidate_id === "candidate_private_b02_001");
const routine = person.routines[0];
const context = { acquaintanceConfirmed: true, mutualAvailabilityConfirmed: true, privateConstraintsCleared: true, verifiedActivityId: "test-only", verifiedRoutineId: routine.routine_id, identityReconciled: true };

test("all 108 candidates have 216 distinct non-overlapping routines", () => {
  assert.equal(population.length, 108);
  const routines = population.flatMap(p => p.routines);
  assert.equal(routines.length, 216);
  assert.equal(new Set(routines.map(r => r.routine_id)).size, 216);
  assert.ok(population.every(p => p.initial_relationship === "unmet"));
  assert.ok(Object.isFrozen(population));
});
test("the simulated game weekday and time select activities deterministically, without map exposure", () => {
  const start = activitiesAt(population, "tuesday", "18:00");
  assert.deepEqual(start, activitiesAt(population, "tuesday", "18:00"));
  assert.ok(start.some(x => x.routine_id === routine.routine_id));
  assert.ok(!activitiesAt(population, "tuesday", "19:00").some(x => x.routine_id === routine.routine_id));
  assert.ok(start.every(x => x.status === "planned_not_confirmed" && x.visible_on_map === false));
  assert.throws(() => activitiesAt(population, "tuesday", "24:00"), /Invalid/);
});
test("invitation review fails closed on each missing prerequisite and never sends a message", () => {
  assert.equal(assessInvitation({person, routine}).eligible_for_review, false);
  assert.equal(assessInvitation({person, routine, context}).eligible_for_review, true);
  assert.equal(assessInvitation({person, routine, context}).send_invitation, false);
  for (const key of Object.keys(context)) {
    const incomplete = {...context};
    delete incomplete[key];
    const result = assessInvitation({person, routine, context: incomplete});
    assert.equal(result.eligible_for_review, false, key);
    assert.equal(result.send_invitation, false);
  }
  assert.equal(assessInvitation({person, routine, context:{...context,verifiedRoutineId:"wrong"}}).eligible_for_review, false);
});
test("overlap across a week boundary and invalid locations are rejected", () => {
  const modified = structuredClone(source);
  const rows = modified.batches[0].people[0].weekly_routine;
  Object.assign(rows[0], {weekday:"sunday", start:"23:45",duration_minutes:60});
  Object.assign(rows[1], {weekday:"monday", start:"00:15",duration_minutes:30});
  assert.throws(() => buildPopulation(modified, locations), /Overlapping/);
  rows[1].start = "01:00";
  assert.ok(activitiesAt(buildPopulation(modified,locations), "monday", "00:15").some(r => r.routine_id === routine.routine_id));
  rows[1].location_category_id = "nonexistent";
  assert.throws(() => buildPopulation(modified, locations), /Invalid routine/);
});
