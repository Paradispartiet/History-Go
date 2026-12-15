const {test}=require("node:test");
const assert=require("node:assert/strict");
const {plan}=require("../js/Civication/systems/civicationPopulationCultureFlex.js");
function fixture(){const occurrence={candidate_id:"candidate_test",routine_id:"candidate_test:0",occurrence_id:"population:2026-12-13:2:candidate_test:0",location_category_id:"culture",activity:"film",status:"planned",start_absolute_minute:2550,end_absolute_minute:2610};return {candidate:{candidate_id:"candidate_test",routines:[{routine_id:occurrence.routine_id,activity:"film",location_category_id:"culture"}]},occurrence,event:{event_id:"test_event",place_id:"kino",title:"Synthetic film",start_absolute_minute:2550,end_absolute_minute:2670,status:"canonical_reviewed",source_verified:true,interest_match_confirmed:true,end_verified:true},clearance:{candidate_id:"candidate_test",occurrence_id:occurrence.occurrence_id,event_id:"test_event",flexibility_approved:true,private_constraints_cleared:true,work_and_care_cleared:true,access_confirmed:true,timeline_complete:true,travel_before_minutes:30,travel_after_minutes:30,available_from:2500,available_through:2730,budget_nok:300,price_nok:150,travel_cost_nok:40,price_verified:true,travel_verified:true},timeline:[occurrence],clockMinute:2400};}
const cases=[["missing candidate",f=>delete f.candidate],
["wrong routine",f=>f.candidate.routines[0].routine_id="wrong"],
["unreviewed event",f=>f.event.status="source_review_only"],
["unverified source",f=>f.event.source_verified=false],
["interest mismatch",f=>f.event.interest_match_confirmed=false],
["unknown end",f=>f.event.end_verified=false],
["wrong clearance identity",f=>f.clearance.candidate_id="other"],
["no flexibility",f=>f.clearance.flexibility_approved=false],
["private constraint",f=>f.clearance.private_constraints_cleared=false],
["work conflict",f=>f.clearance.work_and_care_cleared=false],
["access unknown",f=>f.clearance.access_confirmed=false],
["timeline incomplete",f=>f.clearance.timeline_complete=false],
["unverified price",f=>f.clearance.price_verified=false],
["unverified travel",f=>f.clearance.travel_verified=false],
["over budget",f=>f.clearance.budget_nok=189],
["negative fare",f=>f.clearance.travel_cost_nok=-1],
["outside availability",f=>f.clearance.available_through=2699],
["already departing",f=>f.clockMinute=2520],
["different day",f=>{f.event.start_absolute_minute+=1440;f.event.end_absolute_minute+=1440;f.clearance.available_through+=1440;}],
["missing original",f=>f.timeline=[]],
["duplicate occurrence",f=>f.timeline.push({...f.occurrence})],
["other commitment",f=>f.timeline.push({candidate_id:"candidate_test",occurrence_id:"other",start_absolute_minute:2690,end_absolute_minute:2710})],
["invalid commitment",f=>f.timeline.push({candidate_id:"candidate_test",occurrence_id:"other",start_absolute_minute:2700,end_absolute_minute:2690})]];
test("two-hour film extends only one occurrence without side effects",()=>{const f=fixture(),before=JSON.stringify(f),r=plan(f);assert.equal(r.end_absolute_minute,2670);assert.equal(r.estimated_total_nok,190);assert.equal(r.travel_start_absolute_minute,2520);assert.equal(r.travel_end_absolute_minute,2700);assert.equal(JSON.stringify(f),before);assert.ok(Object.isFrozen(r));for(const k of ["player_required","replace_weekly_routine","persist","visible_on_map","contact_allowed","send_invitation","charge_player"])assert.equal(r[k],false);});
for(const [name,mutate] of cases)test(name,()=>{const f=fixture();mutate(f);assert.equal(plan(f),null);});
test("other characters can independently attend",()=>{const f=fixture();f.timeline.push({candidate_id:"other",occurrence_id:"other",start_absolute_minute:2530,end_absolute_minute:2700});assert.ok(plan(f));});
test("adjacent commitments are allowed",()=>{const f=fixture();f.timeline.push({candidate_id:"candidate_test",occurrence_id:"other",start_absolute_minute:2700,end_absolute_minute:2800});assert.ok(plan(f));});
