const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const schedule = require("../js/Civication/systems/civicationPopulationSchedule.js");
const timeline = require("../js/Civication/systems/civicationPopulationTimeline.js");
const initiatives = require("../js/Civication/systems/civicationPopulationInitiatives.js");
const read = p => fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const json = p => JSON.parse(read(p));
const window = {};
vm.runInNewContext(read("js/Civication/systems/civicationRelationshipEngine.js"),{window});
const engine=window.CivicationRelationshipEngine;
const source=json("docs/civication/character-candidates-108.json");
const crosswalk=json("docs/civication/character-candidates-108.activity-crosswalk.json");
const population=schedule.buildPopulation(source,json("data/Civication/map/phaseLocations.json"));
const clock={startDateISO:"2026-01-05",dayIndex:1,currentMinutes:720};
const o=timeline.occurrences(population,clock.startDateISO,1,7).find(x=>x.routine_id==="candidate_private_b02_001:0");
const id=o.candidate_id,fid="npc:"+id;
let rel={friendId:fid,relationshipLevel:0,socialHistory:[]};
for(const i of [1,2])rel=engine.updateRelationshipFromSocialResponse({id:"fixture-meeting-"+i,friendId:fid},{messageId:"fixture-meeting-"+i,friendId:fid,responseId:"reply"},rel);
const v={occurrence_id:o.occurrence_id,routine_id:o.routine_id,candidate_id:id,status:"confirmed",contact_allowed:true,access_confirmed:true,private_constraints_cleared:true,partial_participation_accepted:true,activity_id:"fixture-activity",place_id:"deichman_bjorvika",start_absolute_minute:o.start_absolute_minute,end_absolute_minute:o.end_absolute_minute,personal_message_reviewed:true,personal_message_routine_id:o.routine_id};
const a={candidate_id:id,occurrence_id:o.occurrence_id,mutual_availability_confirmed:true,travel_minutes:25,earliest_absolute_minute:o.start_absolute_minute,latest_absolute_minute:o.end_absolute_minute};
const input={source,population,schedule,timeline,engine,crosswalk,clock,verifiedOccurrences:[v],relationships:{[fid]:rel},availability:[a],history:[],reconciledIds:[id]};
const offers=(changes={})=>initiatives.buildOffers({...input,...changes});
test("all character profiles retain unique personal initiative text",()=>{
 const people=source.batches.flatMap(b=>b.people);
 assert.equal(people.length,108);
 assert.equal(new Set(people.map(p=>p.initiative.message)).size,108);
});
test("a confirmed encounter history can yield only a reviewable invitation suggestion",()=>{
 const [offer]=offers();
 assert.equal(offers().length,1);
 assert.equal(offer.personal_message_used,true);
 assert.equal(offer.duration_minutes,45);
 assert.equal(offer.npc_duration_minutes,60);
 assert.equal(offer.runtime_validation_required,true);
 assert.equal(offer.send_invitation,false);
 assert.equal(offer.charge_player,false);
 assert.deepEqual(offers(),offers());
});
test("unknown, seeded and distant relationships cannot generate offers",()=>{
 for(const relationships of [{},{[fid]:{...rel,socialHistory:[]}},{[fid]:{...rel,availabilityModifier:"distant"}}]){
   assert.equal(offers({relationships}).length,0);
 }
 assert.equal(offers({reconciledIds:[]}).length,0);
});
test("verified activity, consent, access, private constraints and time must all match",()=>{
 for(const verifiedOccurrences of [[],[v,v],[{...v,contact_allowed:false}],[{...v,access_confirmed:false}],[{...v,private_constraints_cleared:false}],[{...v,partial_participation_accepted:false}],[{...v,place_id:"wrong"}]]){
   assert.equal(offers({verifiedOccurrences}).length,0);
 }
 for(const availability of [[],[{...a,latest_absolute_minute:a.earliest_absolute_minute+44}],[{...a,travel_minutes:3000}]]){
   assert.equal(offers({availability}).length,0);
 }
});
test("duplicate invitations, pending invitations, cooldown and elapsed activities are blocked",()=>{
 for(const history of [[{occurrence_id:o.occurrence_id}],[{candidate_id:id,offered_absolute_minute:0,status:"declined"}],[{candidate_id:id,offered_absolute_minute:-20000,status:"pending"}]]){
   assert.equal(offers({history}).length,0);
 }
 assert.equal(offers({clock:{...clock,dayIndex:3}}).length,0);
});
test("personal text cannot be reused for an unreviewed routine",()=>{
 const [offer]=offers({verifiedOccurrences:[{...v,personal_message_routine_id:"other"}]});
 assert.equal(offer.personal_message_used,false);
 assert.equal(offer.message,"Har du lyst til å bli med på lesesirkel?");
});
