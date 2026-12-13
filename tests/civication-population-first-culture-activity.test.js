const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const schedule=require("../js/Civication/systems/civicationPopulationSchedule.js");
const timeline=require("../js/Civication/systems/civicationPopulationTimeline.js");
const choice=require("../js/Civication/systems/civicationPopulationCultureChoice.js");
const read=p=>JSON.parse(fs.readFileSync(path.join(__dirname,"..",p),"utf8"));
function fixture(){
 const review=read("docs/civication/population-first-culture-activity-review-20261213.json");
 const profiles=read("docs/civication/character-candidates-108.json");
 const locations=read("data/Civication/map/phaseLocations.json");
 const candidate=schedule.buildPopulation(profiles,locations).find(p=>p.candidate_id===review.candidate_id);
 const occurrences=timeline.occurrences([candidate],"2026-12-13",1,7);
 const occurrence=occurrences.find(o=>o.routine_id===review.routine_id);
 assert.equal(occurrence.game_date,"2026-12-16");
 assert.equal(occurrence.start_absolute_minute,5460);
 assert.equal(occurrence.duration_minutes,60);
 // Only a test scenario. The source provides a start and runtime, not a verified exit time,
 // ticket availability, NPC budget, route, or access. Never load these clearances in runtime.
 const event={event_id:"fixture_maja_film_20261216",place_id:review.place_id,title:review.event_observation.title,
 start_absolute_minute:5430,end_absolute_minute:5430+review.event_observation.runtime_minutes,
 status:"canonical_reviewed",source_verified:true,interest_match_confirmed:true,end_verified:true};
 const clearance={candidate_id:candidate.candidate_id,occurrence_id:occurrence.occurrence_id,event_id:event.event_id,
 flexibility_approved:true,private_constraints_cleared:true,work_and_care_cleared:true,access_confirmed:true,
 timeline_complete:true,travel_before_minutes:30,travel_after_minutes:30,available_from:5400,available_through:5650,
 budget_nok:250,price_nok:review.event_observation.general_ordinary_ticket_nok,travel_cost_nok:0,price_verified:true,travel_verified:true};
 return {candidate,occurrence,options:[{event,clearance,tags_reviewed:true,interest_tags:["film"]}],timeline:occurrences,clockMinute:2160,
 preferences:{candidate_id:candidate.candidate_id,reviewed:true,interests:[{tag:"film",weight:90}]},
 history:{candidate_id:candidate.candidate_id,complete:true,completed_event_ids:[]}};
}
test("Maja: actual population schedule and choice engine accommodate a longer simulated film evening",()=>{
 const f=fixture(),before=JSON.stringify(f),result=choice.choose(f);
 assert.ok(result);assert.equal(result.start_absolute_minute,5430);assert.equal(result.end_absolute_minute,5618);
 assert.equal(result.travel_start_absolute_minute,5400);assert.equal(result.travel_end_absolute_minute,5648);
 assert.equal(result.estimated_total_nok,100);assert.equal(result.selection_status,"review_only");
 assert.equal(result.persist,false);assert.equal(result.player_required,false);assert.equal(result.charge_player,false);
 assert.equal(result.send_invitation,false);assert.equal(JSON.stringify(f),before);
});
for(const [name,change] of [
 ["budget too low",f=>f.options[0].clearance.budget_nok=99],
 ["availability too short",f=>f.options[0].clearance.available_through=5647],
 ["work not cleared",f=>f.options[0].clearance.work_and_care_cleared=false],
 ["private constraints not cleared",f=>f.options[0].clearance.private_constraints_cleared=false],
 ["price not verified",f=>f.options[0].clearance.price_verified=false],
 ["travel not verified",f=>f.options[0].clearance.travel_verified=false],
 ["access not confirmed",f=>f.options[0].clearance.access_confirmed=false],
 ["source observation only",f=>f.options[0].event.status="source_review_only"],
 ["overlapping commitment",f=>f.timeline=[...f.timeline,{candidate_id:f.candidate.candidate_id,occurrence_id:"fixture_work",start_absolute_minute:5600,end_absolute_minute:5700}]]
])test("Maja: "+name+" blocks choice",()=>{const f=fixture();change(f);assert.equal(choice.choose(f),null);});
test("Maja: no test clearance promoted into live data",()=>{
 const review=read("docs/civication/population-first-culture-activity-review-20261213.json");
 assert.equal(review.runtime_activation,false);assert.equal(review.event_observation.admission_confirmed,false);
 assert.equal(review.event_observation.event_specific_price_verified,false);
});
