const {test}=require("node:test");
const assert=require("node:assert/strict");
const {choose}=require("../js/Civication/systems/civicationPopulationCultureChoice.js");
function fixture(){
 const candidate={candidate_id:"candidate_test",routines:[{routine_id:"candidate_test:0",activity:"film",location_category_id:"culture"}]};
 const occurrence={candidate_id:candidate.candidate_id,routine_id:"candidate_test:0",occurrence_id:"occ1",activity:"film",location_category_id:"culture",status:"planned",start_absolute_minute:2550,end_absolute_minute:2610};
 const option=(id,tag,price,start=2550)=>({tags_reviewed:true,interest_tags:[tag],event:{event_id:id,place_id:"kino",title:"Synthetic "+id,start_absolute_minute:start,end_absolute_minute:start+120,status:"canonical_reviewed",source_verified:true,interest_match_confirmed:true,end_verified:true},clearance:{candidate_id:candidate.candidate_id,occurrence_id:occurrence.occurrence_id,event_id:id,flexibility_approved:true,private_constraints_cleared:true,work_and_care_cleared:true,access_confirmed:true,timeline_complete:true,travel_before_minutes:30,travel_after_minutes:30,available_from:2450,available_through:2800,budget_nok:400,price_nok:price,travel_cost_nok:40,price_verified:true,travel_verified:true}});
 return {candidate,occurrence,options:[option("a","film",200),option("b","documentary",100),option("c","film",150)],timeline:[occurrence],clockMinute:2400,preferences:{candidate_id:candidate.candidate_id,reviewed:true,interests:[{tag:"film",weight:90},{tag:"documentary",weight:60}]},history:{candidate_id:candidate.candidate_id,complete:true,completed_event_ids:[]}};
}
const cases=[["interest and cost rank","c",f=>{}],
["reordering stable","c",f=>f.options.reverse()],
["already seen","a",f=>f.history.completed_event_ids=["c"]],
["unmatched tags excluded","b",f=>{f.options[0].interest_tags=["jazz"];f.options[2].interest_tags=["jazz"];}],
["no tags reviewed","a",f=>f.options[2].tags_reviewed=false],
["over budget","a",f=>f.options[2].clearance.budget_nok=100],
["access unknown","a",f=>f.options[2].clearance.access_confirmed=false],
["noncanonical","a",f=>f.options[2].event.status="source_review_only"],
["duplicate ID",null,f=>f.options.push(f.options[0])],
["no history clearance",null,f=>f.history.complete=false],
["wrong history owner",null,f=>f.history.candidate_id="other"],
["unreviewed preferences",null,f=>f.preferences.reviewed=false],
["duplicate preference tag",null,f=>f.preferences.interests.push({tag:"film",weight:100})],
["empty alternatives",null,f=>f.options=[]],
["all completed",null,f=>f.history.completed_event_ids=["a","b","c"]],
["prior choice remains","b",f=>f.priorChoice={candidate_id:f.candidate.candidate_id,occurrence_id:f.occurrence.occurrence_id,event_id:"b"}],
["prior choice no longer available",null,f=>{f.priorChoice={candidate_id:f.candidate.candidate_id,occurrence_id:f.occurrence.occurrence_id,event_id:"b"};f.options[1].clearance.access_confirmed=false;}],
["prior choice wrong owner",null,f=>f.priorChoice={candidate_id:"other",occurrence_id:f.occurrence.occurrence_id,event_id:"b"}],
["tie resolved by ID","a",f=>f.options[0].clearance.price_nok=150],
["earlier departure wins tie","c",f=>{f.options[0].clearance.price_nok=150;f.options[0].event.start_absolute_minute+=10;f.options[0].event.end_absolute_minute+=10;}]];
for(const [name,want,mutate] of cases)test(name,()=>{const f=fixture();mutate(f);const before=JSON.stringify(f),r=choose(f);assert.equal(r?.event_id??null,want);assert.equal(JSON.stringify(f),before);if(r){assert.ok(Object.isFrozen(r));for(const k of ["persist","player_required","visible_on_map","contact_allowed","send_invitation","charge_player","replace_weekly_routine"])assert.equal(r[k],false);}});
test("real flex rejects overlapping commitment",()=>{const f=fixture();f.timeline.push({candidate_id:f.candidate.candidate_id,occurrence_id:"other",start_absolute_minute:2650,end_absolute_minute:2800});assert.equal(choose(f),null);});
test("real flex rejects missing work clearance",()=>{const f=fixture();for(const o of f.options)o.clearance.work_and_care_cleared=false;assert.equal(choose(f),null);});
