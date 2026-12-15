const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const schedule = require("../js/Civication/systems/civicationPopulationSchedule.js");
const encounters = require("../js/Civication/systems/civicationPopulationEncounters.js");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const window = {};
vm.runInNewContext(read("js/Civication/systems/civicationRelationshipEngine.js"), { window });
const engine = window.CivicationRelationshipEngine;
const source = JSON.parse(read("docs/civication/character-candidates-108.json"));
const locations = JSON.parse(read("data/Civication/map/phaseLocations.json"));
const population = schedule.buildPopulation(source, locations);
const p = population.find(x => x.candidate_id === "candidate_private_b02_001");
const r = p.routines[0];
// Synthetic venue and activity, deliberately not a production activation.
const binding = {routine_id:r.routine_id,occurrence_day_index:2,status:"confirmed",contact_allowed:true,activity_id:"fixture-activity",location_id:"fixture-venue",location_category_id:r.location_category_id};
const ctx = {dayIndex:2,weekday:"tuesday",time:"18:05",phase:"evening",locationId:"fixture-venue",locationVerified:true,playerPresent:true,reconciledIds:[p.candidate_id],verifiedBindings:[binding]};
const opportunities = (context=ctx, relationships={}) => encounters.opportunitiesAt(schedule,population,context,engine,relationships);
const apply = (context,relationships,eventId,npcResponse="reply",playerApproached=true) => encounters.applyEncounter({schedule,population,context,engine,relationships,eventId,playerApproached,npcResponse});

test("generic planned activities never become real encounters without explicit binding and identity reconciliation", () => {
  assert.equal(opportunities().length,1);
  for (const override of [{verifiedBindings:[]},{reconciledIds:[]},{locationId:"wrong"},{locationVerified:false},{playerPresent:false},{time:"19:00"},{dayIndex:9},{verifiedBindings:[{...binding,contact_allowed:false}]},{verifiedBindings:[binding,binding]},{verifiedBindings:[{...binding,location_category_id:"park"}]}]) {
    assert.equal(opportunities({...ctx,...override}).length,0,JSON.stringify(override));
  }
});
test("two distinct positive encounters progress only one canonical level each and cannot be replayed", () => {
  const event = opportunities()[0];
  assert.equal(event.automaticFriendship,false);
  const first = apply(ctx,{},event.eventId);
  assert.equal(first.relationship.relationshipStage,"recognized");
  assert.equal(first.persisted,false);
  assert.equal(first.invitationSent,false);
  const relationships = {[event.friendId]:first.relationship};
  assert.equal(apply(ctx,relationships,event.eventId).ok,false);
  const next = {...ctx,dayIndex:9,verifiedBindings:[{...binding,occurrence_day_index:9}]};
  const second = apply(next,relationships,opportunities(next,relationships)[0].eventId);
  assert.equal(second.relationship.relationshipStage,"acquaintance");
  assert.equal(second.relationship.socialHistory.length,2);
  assert.equal(first.relationship.socialHistory.length,1);
});
test("no approach, unknown responses, ignored and declined contact follow the existing engine", () => {
  const event = opportunities()[0];
  assert.equal(apply(ctx,{},event.eventId,"reply",false).ok,false);
  assert.equal(apply(ctx,{},event.eventId,"invalid").ok,false);
  assert.equal(apply(ctx,{},event.eventId,"ignore").relationship.relationshipLevel,0);
  const declined = apply(ctx,{},event.eventId,"decline");
  assert.equal(declined.relationship.availabilityModifier,"distant");
  const next={...ctx,dayIndex:9,verifiedBindings:[{...binding,occurrence_day_index:9}]};
  assert.equal(opportunities(next,{[event.friendId]:declined.relationship}).length,0);
  assert.equal(opportunities(ctx,{[event.friendId]:{friendId:"other"}}).length,0);
});
test("an overnight routine retains the original occurrence day across the week boundary", () => {
  const modified=JSON.parse(JSON.stringify(source));
  Object.assign(modified.batches[0].people[0].weekly_routine[0],{weekday:"sunday",start:"23:45",duration_minutes:60});
  const pop=schedule.buildPopulation(modified,locations);
  const late={...ctx,dayIndex:8,weekday:"monday",time:"00:15",phase:"morning",verifiedBindings:[{...binding,occurrence_day_index:7}]};
  const options=encounters.opportunitiesAt(schedule,pop,late,engine,{});
  assert.equal(options.length,1);
  assert.equal(encounters.opportunitiesAt(schedule,pop,{...late,verifiedBindings:[{...binding,occurrence_day_index:8}]},engine,{}).length,0);
});
