const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {project}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
const w={};new Function("window",fs.readFileSync(path.join(__dirname,"../js/Civication/systems/civicationRelationshipEngine.js"),"utf8"))(w);
function fixture(engine){const population=["a","b","c","d"].map(x=>({candidate_id:"candidate_"+x,name:x.toUpperCase()}));const event=(id,a,b,start,response="reply")=>({id,mode:"fictional_test_only",members:["candidate_"+a,"candidate_"+b],initiator_id:"candidate_"+a,respondent_id:"candidate_"+b,start_minute:start,end_minute:start+5,location_id:"fixture_culture",topic:"film",response,completed:true,availability_reviewed:true,player_required:false});return {engine,population,interactions:[event("one","a","b",10),event("two","b","a",20),event("three","b","c",30),event("four","c","d",40,"ignore")],clockMinute:60,enabled:true};}
test("independent pairs form a network, not a clique",()=>{const f=fixture(w.CivicationRelationshipEngine),r=project(f);assert.ok(r.ok);assert.equal(r.interaction_count,4);assert.deepEqual(r.relations.map(x=>x.relationshipLevel),[2,1,0]);assert.deepEqual(r.relations.map(x=>x.initiative_eligible),[true,false,false]);assert.equal(r.persist,false);assert.equal(r.player_relationship_changed,false);assert.equal(r.send_invitation,false);assert.deepEqual(project({...f,interactions:[...f.interactions].reverse()}),r);});
for(const [name,change] of [["duplicate",f=>f.interactions.push(f.interactions[0])],["future",f=>f.clockMinute=42],["off",f=>f.enabled=false],["passive",f=>f.interactions[1].completed=false],["availability",f=>f.interactions[1].availability_reviewed=false],["player",f=>f.interactions[1].player_required=true],["identity",f=>f.interactions[1].members[0]="unknown"],["overlap",f=>{f.interactions[1].start_minute=12;f.interactions[1].end_minute=17}],["self",f=>f.interactions[1].members[0]=f.interactions[1].members[1]],["live",f=>f.interactions[1].mode="live"]])test(name+" rejected",()=>{const f=fixture(w.CivicationRelationshipEngine);change(f);assert.equal(project(f).ok,false);});

const {opportunities,replayRehearsal}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
const source=JSON.parse(fs.readFileSync(path.join(__dirname,"../docs/civication/character-candidates-108.json"),"utf8"));
const profiles=source.batches.flatMap(b=>b.people).map(p=>({candidate_id:p.candidate_id,name:p.name}));
test("canonical 108 profiles yield unique review-only interest links",()=>{const r=opportunities({source,population:profiles,enabled:true});assert.ok(r.ok);assert.equal(r.profile_count,108);assert.equal(r.opportunities.length,229);assert.equal(new Set(r.opportunities.map(x=>JSON.stringify(x.members.map(m=>m.candidate_id)))).size,229);assert.ok(r.opportunities.every(x=>!x.relationship_confirmed&&!x.contact_allowed&&!x.send_invitation&&!x.availability_confirmed));});
test("disabled interest discovery returns no candidates",()=>assert.equal(opportunities({source,population:profiles,enabled:false}).ok,false));
test("duplicate runtime identity fails closed",()=>assert.equal(opportunities({source,population:[...profiles,profiles[0]],enabled:true}).ok,false));
const outcome=l=>({ok:true,relationshipLevel:l,historyCount:l,live_activation:false,player_relationship_changed:false});
const replayInput={engine:w.CivicationRelationshipEngine,population:profiles,clockMinute:16000,enabled:true};
test("interest matches never create relationships",()=>assert.equal(replayRehearsal(replayInput).relations.length,0));
test("existing three validated outcomes replay into one relationship",()=>{const r=replayRehearsal({...replayInput,conversation:outcome(1),followup:outcome(2),secondConversation:outcome(3)});assert.ok(r.ok);assert.equal(r.relations.length,1);assert.equal(r.interaction_count,3);assert.equal(r.relations[0].relationshipLevel,3);});
test("replay rejects missing predecessor",()=>assert.equal(replayRehearsal({...replayInput,followup:outcome(2)}).ok,false));
test("replay rejects future interaction",()=>assert.equal(replayRehearsal({...replayInput,clockMinute:5000,conversation:outcome(1)}).ok,false));

const {planMeetings}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
const schedulePlan=require("../js/Civication/systems/civicationPopulationSchedule.js");
const timelinePlan=require("../js/Civication/systems/civicationPopulationTimeline.js");
const readPlan=p=>JSON.parse(fs.readFileSync(path.join(__dirname,"..",p),"utf8"));
const planProposals=readPlan("docs/civication/character-candidates-108.place-proposals.json");
const planInput={source,population:schedulePlan.buildPopulation(source,readPlan("data/Civication/map/phaseLocations.json")),proposals:planProposals,timeline:timelinePlan,anchor:"2026-12-13",fromDay:1,throughDay:7,enabled:true};
test("all canonical interest pairs classified by actual weekly overlap and proposed venues",()=>{const r=planMeetings(planInput);assert.ok(r.ok);assert.equal(r.pairs.length,229);assert.deepEqual(r.counts,{overlap_at_proposed_venue:22,same_venue_different_time:13,same_day_category_no_common_venue:22,no_same_day_category:172});assert.equal(r.windows.length,22);assert.ok(r.windows.every(x=>x.overlap_minutes>=10&&!x.presence_confirmed&&!x.access_confirmed&&!x.relationship_change&&!x.send_invitation));});
test("meeting windows are never confirmed availability",()=>assert.ok(planMeetings(planInput).windows.every(x=>x.status==="review_only"&&!x.availability_confirmed&&!x.live_activation)));
test("disabled meeting planner",()=>assert.equal(planMeetings({...planInput,enabled:false}).ok,false));
test("meeting planner rejects excessive date range",()=>assert.equal(planMeetings({...planInput,throughDay:8}).ok,false));
test("meeting planner rejects duplicate venue proposal",()=>assert.equal(planMeetings({...planInput,proposals:{...planProposals,rows:[...planProposals.rows,planProposals.rows[0]]}}).ok,false));
test("meeting planner rejects falsely confirmed occurrence",()=>assert.equal(planMeetings({...planInput,proposals:{...planProposals,rows:planProposals.rows.map((x,i)=>i?x:{...x,confirmed_occurrences:["fake"]})}}).ok,false));
test("meeting planner rejects invalid game date",()=>assert.equal(planMeetings({...planInput,anchor:"invalid"}).ok,false));

const {reviewWindows,gardenInteraction}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
const gardenBindings=planProposals.rows.filter(r=>r.place_options.includes("botanisk_hage")).map(r=>({...r,meetingPlace:"botanisk_hage"}));
const gardenReviewInput={plan:planMeetings(planInput),population:planInput.population,meetingBindings:gardenBindings,anchor:planInput.anchor,enabled:true};
test("garden policy admits only explicitly reviewed simultaneous arrival pair",()=>{const r=reviewWindows(gardenReviewInput);assert.ok(r.ok);assert.equal(r.rows.length,22);assert.equal(r.eligible.length,1);assert.deepEqual(r.eligible[0].members.map(m=>m.name),["Perin Johansen","Elena Stokke"]);assert.ok(r.rows.some(x=>x.reasons.includes("outside_simulation_season")));assert.ok(r.rows.some(x=>x.reasons.includes("venue_suspended")));assert.ok(r.rows.some(x=>x.reasons.includes("arrival_windows_do_not_overlap")));});
test("family weekend blocks reviewed garden pair",()=>{const plan=planMeetings({...planInput,fromDay:8,throughDay:14}),r=reviewWindows({...gardenReviewInput,plan});assert.ok(r.ok);assert.equal(r.eligible.length,0);assert.ok(r.rows.some(x=>x.reasons.includes("family_weekend")));});
test("missing concrete pilot binding blocks garden pair",()=>assert.equal(reviewWindows({...gardenReviewInput,meetingBindings:[]}).eligible.length,0));
function gardenFixture(){const bag=new Map();return {bag,input:{storage:{getItem:k=>bag.get(k)??null,setItem:(k,v)=>bag.set(k,v)},review:reviewWindows(gardenReviewInput),anchor:planInput.anchor,enabled:true,clockMinute:665}};}
test("garden meeting is persisted once and produces one independent pair",()=>{const f=gardenFixture(),r=gardenInteraction(f.input);assert.ok(r);assert.equal(f.bag.size,1);assert.deepEqual(gardenInteraction({...f.input,clockMinute:5000,review:null}),r);assert.equal(f.bag.size,1);const network=replayRehearsal({...replayInput,garden:r});assert.equal(network.relations.length,1);assert.equal(network.relations[0].relationshipLevel,1);});
for(const [name,change] of [["too early",x=>x.clockMinute=664],["missed window",x=>x.clockMinute=670],["off",x=>x.enabled=false],["no review",x=>x.review=null]])test("garden "+name,()=>{const f=gardenFixture();change(f.input);assert.equal(gardenInteraction(f.input),null);assert.equal(f.bag.size,0);});

const {additionalArrivalInteractions}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
const extendedBindings=[...gardenBindings,...planProposals.rows.filter(r=>["candidate_health_b04_008:0","candidate_public_b05_009:0","candidate_academic_b03_011:1","candidate_health_b04_007:0"].includes(r.routine_id)).map(r=>({...r,meetingPlace:r.place_options.includes("ostensjovannet")?"ostensjovannet_fugletarn":"deichman_bjorvika"}))];
const extendedReview=reviewWindows({...gardenReviewInput,meetingBindings:extendedBindings});
test("review admits three exact fictional arrival pairs without relaxing other venue restrictions",()=>{assert.ok(extendedReview.ok);assert.equal(extendedReview.eligible.length,3);assert.equal(extendedReview.rows.length-extendedReview.eligible.length,19);});
function extendedFixture(){const bag=new Map();return {bag,input:{storage:{getItem:k=>bag.get(k)??null,setItem:(k,v)=>bag.set(k,v)},review:extendedReview,anchor:planInput.anchor,enabled:true,clockMinute:3965}};}
test("poetry and birdwatching arrivals create independent relations and survive reload",()=>{const f=extendedFixture();assert.equal(additionalArrivalInteractions(f.input).length,1);const events=additionalArrivalInteractions({...f.input,clockMinute:9215});assert.equal(events.length,2);assert.equal(f.bag.size,2);assert.deepEqual(additionalArrivalInteractions({...f.input,clockMinute:16000,review:null}),events);const r=replayRehearsal({...replayInput,additionalInteractions:events});assert.equal(r.relations.length,2);assert.ok(r.relations.every(x=>x.relationshipLevel===1));});
for(const [name,change] of [["early",x=>x.clockMinute=3964],["late",x=>x.clockMinute=3970],["off",x=>x.enabled=false],["wrong anchor",x=>x.anchor="2026-01-01"],["unreviewed",x=>x.review=null]])test("additional arrival "+name,()=>{const f=extendedFixture();change(f.input);assert.deepEqual(additionalArrivalInteractions(f.input),[]);assert.equal(f.bag.size,0);});

const poetryNextReview=reviewWindows({...gardenReviewInput,meetingBindings:extendedBindings,plan:planMeetings({...planInput,fromDay:8,throughDay:14})});
test("second poetry meeting uses a freshly reviewed next-week routine",()=>{assert.ok(poetryNextReview.ok);assert.ok(poetryNextReview.eligible.some(x=>x.game_date==="2026-12-22"&&x.meeting_place_id==="deichman_bjorvika"));});
test("repeated poetry meeting creates a second interaction and acquaintance",()=>{const f=extendedFixture();assert.equal(additionalArrivalInteractions(f.input).length,1);assert.equal(additionalArrivalInteractions({...f.input,clockMinute:14044,review:poetryNextReview}).length,1);const events=additionalArrivalInteractions({...f.input,clockMinute:14045,review:poetryNextReview});assert.equal(events.length,2);assert.equal(f.bag.size,2);const r=replayRehearsal({...replayInput,additionalInteractions:events});assert.ok(r.ok);assert.equal(r.relations.length,1);assert.equal(r.relations[0].relationshipLevel,2);assert.equal(r.relations[0].initiative_eligible,true);assert.deepEqual(additionalArrivalInteractions({...f.input,clockMinute:16000,review:null}),events);assert.equal(f.bag.size,2);});
test("second poetry meeting cannot occur without recorded predecessor",()=>{const f=extendedFixture();assert.deepEqual(additionalArrivalInteractions({...f.input,clockMinute:14045,review:poetryNextReview}),[]);assert.equal(f.bag.size,0);});
test("missed or unreviewed followup never produces a relationship effect",()=>{const f=extendedFixture();additionalArrivalInteractions(f.input);assert.equal(additionalArrivalInteractions({...f.input,clockMinute:14050,review:poetryNextReview}).length,1);assert.equal(additionalArrivalInteractions({...f.input,clockMinute:14045,review:null}).length,1);assert.equal(f.bag.size,1);});
test("corrupt predecessor prevents a second poetry interaction",()=>{const f=extendedFixture();additionalArrivalInteractions(f.input);f.bag.set("hg_civi_population_social_arrival_v1:2026-12-13:poetry","{}");assert.deepEqual(additionalArrivalInteractions({...f.input,clockMinute:14045,review:poetryNextReview}),[]);assert.equal(f.bag.size,1);});

const {groupPlans}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
function groupFixture(){
 const f=extendedFixture(),first=additionalArrivalInteractions(f.input);
 const second=additionalArrivalInteractions({...f.input,clockMinute:14045,review:poetryNextReview});
 const network=replayRehearsal({...replayInput,clockMinute:14045,additionalInteractions:second});
 return {...planInput,network,clockMinute:14045,first};
}
test("acquainted poetry pair finds Sofia's next canonical routine without creating a relationship",()=>{const f=groupFixture(),r=groupPlans(f);assert.ok(r.ok);assert.equal(r.groups.length,1);const g=r.groups[0];assert.equal(g.guest.name,"Sofia Tran");assert.equal(g.game_date,"2026-12-23");assert.equal(g.place_id,"deichman_bjorvika");assert.equal(g.start_absolute_minute,15480);assert.equal(g.end_absolute_minute,15495);assert.equal(g.relationship_change,false);assert.equal(g.guest_consent_confirmed,false);assert.equal(g.private_availability_confirmed,false);assert.equal(g.access_confirmed,false);assert.equal(g.send_invitation,false);assert.equal(f.network.relations.length,1);});
test("single previous conversation does not qualify group hosts",()=>{const f=groupFixture();const network=replayRehearsal({...replayInput,clockMinute:14045,additionalInteractions:f.first});assert.equal(groupPlans({...f,network}).groups.length,0);});
test("insufficient planning lead time prevents proposed group meeting",()=>assert.equal(groupPlans({...groupFixture(),clockMinute:15460}).groups.length,0));
test("overlapping host commitment prevents proposed group meeting",()=>{const f=groupFixture();assert.equal(groupPlans({...f,timeline:{occurrences:(...args)=>[...timelinePlan.occurrences(...args),{candidate_id:"candidate_health_b04_008",start_absolute_minute:15470,end_absolute_minute:15500}]}}).groups.length,0);});
test("disabled group planner has no effects",()=>assert.equal(groupPlans({...groupFixture(),enabled:false}).ok,false));
test("duplicate proposed routine fails group planning",()=>{const f=groupFixture();assert.equal(groupPlans({...f,proposals:{...f.proposals,rows:[...f.proposals.rows,f.proposals.rows[0]]}}).ok,false);});

const {introducePoetryGroup}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
function introductionFixture(){
 const f=extendedFixture();const first=additionalArrivalInteractions(f.input);
 const second=additionalArrivalInteractions({...f.input,clockMinute:14045,review:poetryNextReview});
 const network=replayRehearsal({...replayInput,clockMinute:14045,additionalInteractions:second});
 const meetingBindings=[...extendedBindings,...planProposals.rows.filter(r=>r.routine_id==="candidate_private_b02_015:0").map(r=>({...r,meetingPlace:"deichman_bjorvika"}))];
 return {bag:f.bag,first,second,input:{...planInput,storage:f.input.storage,meetingBindings,network,clockMinute:14045}};
}
test("group introduction needs prior approval and creates two independent social edges only after completion",()=>{const f=introductionFixture();assert.equal(introducePoetryGroup(f.input).status,"agreed");assert.equal(f.bag.size,3);assert.equal(introducePoetryGroup({...f.input,clockMinute:15480}).status,"in_progress");assert.deepEqual(introducePoetryGroup({...f.input,clockMinute:15494}).interactions,[]);const r=introducePoetryGroup({...f.input,clockMinute:15495});assert.equal(r.status,"completed");assert.equal(r.interactions.length,2);const graph=replayRehearsal({...replayInput,clockMinute:15495,additionalInteractions:[...f.second,...r.interactions]});assert.ok(graph.ok);assert.deepEqual(graph.relations.map(x=>x.relationshipLevel).sort(),[1,1,2]);assert.equal(f.bag.size,4);assert.deepEqual(introducePoetryGroup({...f.input,clockMinute:16000}),r);assert.equal(f.bag.size,4);assert.equal(introducePoetryGroup({...f.input,clockMinute:15494}).ok,false);});
test("group introduction cannot be backfilled after missed approval",()=>{const f=introductionFixture();assert.equal(introducePoetryGroup({...f.input,clockMinute:15495}).ok,false);assert.equal(f.bag.size,2);});
test("group introduction requires the earlier acquaintance",()=>{const f=introductionFixture();const network=replayRehearsal({...replayInput,clockMinute:14045,additionalInteractions:f.first});assert.equal(introducePoetryGroup({...f.input,network}).ok,false);});
test("group introduction rejects unbound guests and disabled simulation",()=>{const f=introductionFixture();assert.equal(introducePoetryGroup({...f.input,meetingBindings:[]}).ok,false);assert.equal(introducePoetryGroup({...f.input,enabled:false}).ok,false);});
test("missed group completion window does not create social edges",()=>{const f=introductionFixture();assert.ok(introducePoetryGroup(f.input).ok);assert.equal(introducePoetryGroup({...f.input,clockMinute:15500}).ok,false);assert.equal(f.bag.size,3);});

const {poetryCircle}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
function circleFixture(){
 const f=introductionFixture();assert.ok(introducePoetryGroup(f.input).ok);
 const intro=introducePoetryGroup({...f.input,clockMinute:15495});assert.equal(intro.status,"completed");
 return {...f,intro};
}
test("persistent poetry circle forms only after introduction and Sofia initiates a reviewed weekly recurrence",()=>{const f=circleFixture();assert.equal(poetryCircle({...f.input,clockMinute:15494}).ok,false);const r=poetryCircle({...f.input,clockMinute:15495});assert.ok(r.ok);assert.equal(r.status,"agreed");assert.equal(r.charter.members.length,3);assert.equal(r.charter.weekly_preference.weekday,"wednesday");assert.equal(r.appointment.date,"2026-12-30");assert.equal(r.appointment.initiator_id,"candidate_private_b02_015");assert.equal(r.appointment.price_ore,0);assert.deepEqual(r.interactions,[]);assert.equal(f.bag.size,6);});
test("recurring group meeting creates independent social effects only after completion and survives reload",()=>{const f=circleFixture();assert.ok(poetryCircle({...f.input,clockMinute:15495}).ok);assert.equal(poetryCircle({...f.input,clockMinute:25560}).status,"in_progress");assert.deepEqual(poetryCircle({...f.input,clockMinute:25574}).interactions,[]);const r=poetryCircle({...f.input,clockMinute:25575});assert.equal(r.status,"completed");assert.equal(r.interactions.length,2);const graph=replayRehearsal({...replayInput,clockMinute:25575,additionalInteractions:[...f.second,...f.intro.interactions,...r.interactions]});assert.ok(graph.ok);assert.equal(graph.relations.length,3);assert.ok(graph.relations.every(x=>x.relationshipLevel===2&&x.historyCount===2));assert.deepEqual(poetryCircle({...f.input,clockMinute:26000}),r);assert.equal(f.bag.size,6);assert.equal(poetryCircle({...f.input,clockMinute:25574}).ok,false);});
test("circle membership cannot be retroactively created after its window",()=>{const f=circleFixture();assert.equal(poetryCircle({...f.input,clockMinute:15500}).ok,false);assert.equal(f.bag.size,4);});
test("missed recurring meeting produces no relationship effect",()=>{const f=circleFixture();assert.ok(poetryCircle({...f.input,clockMinute:15495}).ok);const r=poetryCircle({...f.input,clockMinute:25580});assert.equal(r.status,"held");assert.deepEqual(r.interactions,[]);});
test("a conflicting routine blocks recurrence without erasing membership",()=>{const f=circleFixture();const r=poetryCircle({...f.input,clockMinute:15495,timeline:{occurrences:(...args)=>[...timelinePlan.occurrences(...args),...(args[2]===18?[{candidate_id:"candidate_health_b04_008",start_absolute_minute:25550,end_absolute_minute:25570}]:[])]}});assert.equal(r.status,"held");assert.equal(r.reason,"routine_conflict");assert.equal(r.charter.members.length,3);assert.equal(f.bag.size,5);});
test("disabled circle simulation cannot create membership",()=>{const f=circleFixture();assert.equal(poetryCircle({...f.input,clockMinute:15495,enabled:false}).ok,false);assert.equal(f.bag.size,4);});

const {repeatGarden,interestCircles}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
const outdoorReview=(fromDay,throughDay)=>reviewWindows({...gardenReviewInput,meetingBindings:extendedBindings,plan:planMeetings({...planInput,fromDay,throughDay})});
function outdoorCircleFixture(){
 const bag=new Map(),storage={getItem:k=>bag.get(k)??null,setItem:(k,v)=>bag.set(k,v)};
 const base={storage,anchor:planInput.anchor,enabled:true,population:planInput.population};
 const garden=gardenInteraction({...base,clockMinute:665,review:outdoorReview(1,7)});
 const first=additionalArrivalInteractions({...base,clockMinute:9215,review:outdoorReview(1,7)});
 const second=additionalArrivalInteractions({...base,clockMinute:19295,review:outdoorReview(8,14)});
 const g2=repeatGarden({...base,clockMinute:20825,review:outdoorReview(15,21)});
 const network=(t,arr)=>replayRehearsal({...replayInput,clockMinute:t,garden,additionalInteractions:arr,conversation:outcome(1),followup:outcome(2),secondConversation:outcome(3)});
 const secondActivity=["candidate_health_b04_006","candidate_culture_b06_017"].map(candidate_id=>({candidate_id,status:"completed",completed:2,live_activation:false}));
 const circles=(t,arr,extra={})=>interestCircles({...base,clockMinute:t,network:network(t,arr),secondActivity,secondConversation:outcome(3),...extra});
 return {bag,base,garden,first,second,g2,circles};
}
test("three independent circles form only with completed social history and exact fictional consent",()=>{const f=outdoorCircleFixture();assert.ok(f.garden);assert.ok(f.g2);assert.equal(f.first.length,1);assert.equal(f.second.length,2);assert.equal(f.circles(15690,f.first).circles.length,1);assert.equal(f.circles(19295,f.second).circles.length,2);const result=f.circles(20825,[...f.second,f.g2]);assert.deepEqual(result.circles.map(c=>c.name),["Filmklubben","Fuglekretsen","Hagekretsen"]);assert.equal(result.circles[2].weekly_preference.every_weeks,2);assert.ok(result.circles.every(c=>c.members.length===2&&!c.live_activation&&!c.send_invitation));assert.deepEqual(f.circles(26000,[...f.second,f.g2]),result);});
test("film membership requires both completed second activities",()=>{const f=outdoorCircleFixture();assert.equal(f.circles(15690,f.first,{secondActivity:[]}).circles.length,0);});
test("outdoor recurrence needs earlier persisted conversation",()=>{const f=outdoorCircleFixture(),bag=new Map(),base={...f.base,storage:{getItem:k=>bag.get(k)??null,setItem:(k,v)=>bag.set(k,v)}};assert.equal(repeatGarden({...base,clockMinute:20825,review:outdoorReview(15,21)}),null);assert.deepEqual(additionalArrivalInteractions({...base,clockMinute:19295,review:outdoorReview(8,14)}),[]);});
test("garden repeat cannot be created after missed window",()=>{const f=outdoorCircleFixture();f.bag.delete("hg_civi_population_social_garden_repeat_v1:2026-12-13");assert.equal(repeatGarden({...f.base,clockMinute:20830,review:outdoorReview(15,21)}),null);});
test("garden repeat cannot use family-week review",()=>{const f=outdoorCircleFixture();f.bag.delete("hg_civi_population_social_garden_repeat_v1:2026-12-13");assert.equal(repeatGarden({...f.base,clockMinute:20825,review:outdoorReview(8,14)}),null);});
test("disabled circles have no effect",()=>{const f=outdoorCircleFixture();assert.equal(f.circles(20825,[...f.second,f.g2],{enabled:false}).ok,false);});

const {cyclingCircle,membershipIndex}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
function cyclingFixture(){
 const f=circleFixture(),poetry=poetryCircle({...f.input,clockMinute:15495});assert.ok(poetry.ok);
 return {bag:f.bag,input:{...f.input,poetryCircle:poetry},poetry};
}
test("two reviewed cycling conversations establish a second circle membership without altering poetry membership",()=>{const f=cyclingFixture();assert.equal(cyclingCircle({...f.input,clockMinute:30934}).interactions.length,0);assert.equal(cyclingCircle({...f.input,clockMinute:30935}).interactions.length,1);assert.equal(cyclingCircle({...f.input,clockMinute:41014}).charter,null);const r=cyclingCircle({...f.input,clockMinute:41015});assert.equal(r.interactions.length,2);assert.ok(r.charter);const graph=replayRehearsal({...replayInput,clockMinute:41015,additionalInteractions:r.interactions});assert.equal(graph.relations[0].relationshipLevel,2);const index=membershipIndex({population:planInput.population,circles:[f.poetry.charter,r.charter],clockMinute:41015,enabled:true});assert.equal(index.members.length,4);assert.equal(index.membership_count,5);assert.deepEqual(index.bridge_members.map(m=>m.name),["Sunniva Park"]);assert.deepEqual(cyclingCircle({...f.input,clockMinute:42000}),r);});
test("cycling circle requires prior poetry membership and earlier cycling conversation",()=>{const f=cyclingFixture();assert.equal(cyclingCircle({...f.input,clockMinute:30935,poetryCircle:null}).ok,false);assert.equal(cyclingCircle({...f.input,clockMinute:41015}).interactions.length,0);});
test("cycling circle rejects disabled simulation",()=>{const f=cyclingFixture();assert.equal(cyclingCircle({...f.input,clockMinute:30935,enabled:false}).ok,false);});
test("membership index rejects duplicate circle identities",()=>{const f=cyclingFixture();assert.equal(membershipIndex({population:planInput.population,circles:[f.poetry.charter,f.poetry.charter],clockMinute:41015,enabled:true}).ok,false);});
test("shared member appointment overlap and travel gap are reported without changing memberships",()=>{const f=cyclingFixture();cyclingCircle({...f.input,clockMinute:30935});const c=cyclingCircle({...f.input,clockMinute:41015}).charter,p=f.poetry.charter;const a=(id,g,t)=>({id,circle_id:g.id,mode:"fictional_test_only",live_activation:false,status:"agreed",member_ids:g.members.map(m=>m.candidate_id),start_absolute_minute:t,end_absolute_minute:t+15});const base={population:planInput.population,circles:[p,c],clockMinute:41015,enabled:true};const r=membershipIndex({...base,appointments:[a("one",p,42000),a("two",c,42020)]});assert.equal(r.conflicts.length,1);assert.equal(r.conflicts[0].candidate_id,"candidate_public_b05_009");assert.equal(r.membership_count,5);assert.equal(membershipIndex({...base,appointments:[a("one",p,42000),a("two",c,42045)]}).conflicts.length,0);});

const {prioritizeAppointments,rehearsalPriorities}=require("../js/Civication/systems/civicationPopulationSocialNetwork.js");
function priorityFixture(){
 const f=cyclingFixture();cyclingCircle({...f.input,clockMinute:30935});const c=cyclingCircle({...f.input,clockMinute:41015});
 const circles=[f.poetry.charter,c.charter],memberIndex=membershipIndex({population:planInput.population,circles,clockMinute:41015,enabled:true});
 const intro=introducePoetryGroup({...f.input,clockMinute:41015});
 const network=replayRehearsal({...replayInput,clockMinute:41015,additionalInteractions:[...c.interactions,...intro.interactions]});
 const id="candidate_public_b05_009";
 // Actual two cycling conversations; reviewed poetry relationships from the earlier test.
 const fullNetwork={...network,relations:[...network.relations,...f.input.network.relations]};
 const input={population:planInput.population,timeline:timelinePlan,anchor:planInput.anchor,clockMinute:41015,memberIndex,network:fullNetwork,enabled:true};
 const r=rehearsalPriorities(input);
 const base={candidate:planInput.population.find(p=>p.candidate_id===id),memberIndex,network:fullNetwork,clockMinute:41015,enabled:true,commitments:[],options:r.selected.map(o=>({...o,status:"proposed"})),preferences:{candidate_id:id,reviewed:true,budget_ore:12000,leisure_minutes:180,interests:[{topic:"sykling",weight:90},{topic:"poesi",weight:75}]}};
 return {input,r,base};
}
test("prioritization respects competing membership, budget and free time",()=>{const {r}=priorityFixture();assert.ok(r.ok);assert.equal(r.selected.length,1);assert.equal(r.selected[0].topic,"sykling");assert.equal(r.remaining_budget_ore,9000);assert.equal(r.remaining_leisure_minutes,105);assert.ok(r.decisions.find(x=>x.id==="fixture_priority_poetry").reasons.includes("higher_priority_conflict"));assert.ok(r.decisions.find(x=>x.id==="fixture_priority_expensive").reasons.includes("budget"));assert.equal(r.persist,false);assert.equal(r.charge_player,false);});
test("work and care review cannot be bypassed",()=>{const {base}=priorityFixture();assert.ok(prioritizeAppointments({...base,options:base.options.map(o=>({...o,work_care_cleared:false}))}).decisions[0].reasons.includes("clearance_missing"));});
test("existing commitments remain protected",()=>{const {base}=priorityFixture();assert.ok(prioritizeAppointments({...base,commitments:[{candidate_id:base.candidate.candidate_id,start_absolute_minute:51080,end_absolute_minute:51110}]}).decisions[0].reasons.includes("existing_commitment"));});
test("rest and leisure budget are hard limits",()=>{const {base}=priorityFixture();assert.ok(prioritizeAppointments({...base,preferences:{...base.preferences,leisure_minutes:60}}).decisions[0].reasons.includes("rest_or_leisure_limit"));});
test("unconfirmed relationships are held",()=>{const {base}=priorityFixture();assert.ok(prioritizeAppointments({...base,network:{...base.network,relations:[]}}).decisions[0].reasons.includes("relationship_unconfirmed"));});
test("duplicate appointments or disabled pilot fail closed",()=>{const {base}=priorityFixture();assert.equal(prioritizeAppointments({...base,options:[...base.options,...base.options]}).ok,false);assert.equal(prioritizeAppointments({...base,enabled:false}).ok,false);});
