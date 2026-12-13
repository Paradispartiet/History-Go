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
