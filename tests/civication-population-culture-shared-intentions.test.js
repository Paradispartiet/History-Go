const {test}=require("node:test");
const assert=require("node:assert/strict");
const {project}=require("../js/Civication/systems/civicationPopulationCultureSharedIntentions.js");
function fixture(){
 const s=(id,occ="occ_"+id)=>({candidate_id:id,occurrence_id:occ,event_id:"event_1",place_id:"kino",start_absolute_minute:2550,end_absolute_minute:2670,travel_start_absolute_minute:2520,travel_end_absolute_minute:2700,status:"review_only",selection_status:"review_only",selection_policy:"interest_cost_departure_id_v1",player_required:false,persist:false,contact_allowed:false,visible_on_map:false,send_invitation:false,charge_player:false});
 return [s("candidate_a"),s("candidate_b")];
}
const cases=[["two independent characters",1,f=>{}],
["reverse order stable",1,f=>f.reverse()],
["one character",0,f=>f.pop()],
["same person twice",0,f=>f[1].candidate_id=f[0].candidate_id],
["different event",0,f=>f[1].event_id="event_2"],
["different venue same ID",0,f=>f[1].place_id="other"],
["different time same ID",0,f=>f[1].start_absolute_minute+=1],
["different end same ID",0,f=>f[1].end_absolute_minute+=1],
["duplicate occurrence",0,f=>f[1].occurrence_id=f[0].occurrence_id],
["not reviewed",0,f=>f[1].selection_status="unknown"],
["player required",0,f=>f[1].player_required=true],
["contact enabled",0,f=>f[1].contact_allowed=true],
["payment enabled",0,f=>f[1].charge_player=true],
["unverified policy",0,f=>f[1].selection_policy="other"],
["invalid travel",0,f=>f[1].travel_start_absolute_minute=2600],
["map enabled",0,f=>f[1].visible_on_map=true],
["invitation enabled",0,f=>f[1].send_invitation=true],
["three members",1,f=>f.push({...f[0],candidate_id:"candidate_c",occurrence_id:"occ_c"})]];
for(const [name,want,mutate] of cases)test(name,()=>{const f=fixture();mutate(f);const before=JSON.stringify(f),r=project(f,2400);assert.equal(r.length,want);assert.equal(JSON.stringify(f),before);for(const x of r){assert.ok(Object.isFrozen(x)&&Object.isFrozen(x.members)&&x.members.every(Object.isFrozen));for(const k of ["presence_confirmed","contact_allowed","visible_on_map","relationship_change","send_invitation","charge_player","persist"])assert.equal(x[k],false);}});
test("started events excluded",()=>assert.deepEqual(project(fixture(),2550),[]));
test("invalid clock",()=>assert.deepEqual(project(fixture(),-1),[]));
test("invalid selections",()=>assert.deepEqual(project(null,2400),[]));
test("stable order",()=>assert.deepEqual(project(fixture(),2400),project(fixture().reverse(),2400)));
