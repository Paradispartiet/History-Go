const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {converse}=require("../js/Civication/systems/civicationPopulationCultureSocialRehearsal.js");
const w={};new Function("window",fs.readFileSync(path.join(__dirname,"../js/Civication/systems/civicationRelationshipEngine.js"),"utf8"))(w);
function fixture(engine){const bag=new Map();let writes=0;const storage={getItem:k=>bag.get(k)??null,setItem:(k,v)=>{writes++;bag.set(k,v)}};const rows=["candidate_health_b04_006","candidate_culture_b06_017"].map(candidate_id=>({candidate_id,event_id:"fixture_maja_film_20261216",status:"returning",live_activation:false}));return {input:{engine,storage,clockMinute:5618,rows,enabled:true},bag,writes:()=>writes}}
test("one authored reciprocal conversation uses actual relationship engine",()=>{const f=fixture(w.CivicationRelationshipEngine),r=converse(f.input);assert.equal(r.relationshipLevel,1);assert.equal(r.stage,"recognized");assert.equal(r.historyCount,1);assert.equal(r.dialogue.length,2);assert.equal(r.player_relationship_changed,false);assert.equal(r.send_invitation,false);assert.equal(f.bag.size,1);assert.equal(converse({...f.input,clockMinute:5700,rows:[]}).historyCount,1);assert.equal(f.writes(),1);});
for(const [name,change] of [["before end",x=>x.clockMinute=5617],["missed window",x=>x.clockMinute=5628],["alone",x=>x.rows.pop()],["off",x=>x.enabled=false],["coattendance without conversation",x=>x.rows.forEach(r=>r.status="attending")]])test(name,()=>{const f=fixture(w.CivicationRelationshipEngine);change(f.input);assert.equal(converse(f.input).ok,false);assert.equal(f.writes(),0);});
test("failed write",()=>{const f=fixture(w.CivicationRelationshipEngine);f.input.storage.setItem=()=>{throw Error("quota")};assert.equal(converse(f.input).ok,false);});
test("corrupt store untouched",()=>{const f=fixture(w.CivicationRelationshipEngine);f.bag.set("hg_civi_population_culture_social_rehearsal_v1:2026-12-13","{}");assert.equal(converse(f.input).ok,false);assert.equal(f.writes(),0);});
test("rewind before conversation hides outcome",()=>{const f=fixture(w.CivicationRelationshipEngine);assert.ok(converse(f.input).ok);assert.equal(converse({...f.input,clockMinute:5617}).ok,false);});

const {followup}=require("../js/Civication/systems/civicationPopulationCultureSocialRehearsal.js");
function nextDay(){
 const f=fixture(w.CivicationRelationshipEngine);assert.ok(converse(f.input).ok);
 return {...f,input:{...f.input,clockMinute:6840,rows:f.input.rows.map(r=>({...r,status:"completed",completed:1}))}};
}
test("next-day conversation remembers previous meeting and proposes a new activity",()=>{const f=nextDay(),r=followup(f.input);assert.equal(r.relationshipLevel,2);assert.equal(r.stage,"acquaintance");assert.equal(r.historyCount,2);assert.equal(r.proposal.status,"awaiting_event_and_availability");assert.equal(r.proposal.booking,false);assert.equal(r.proposal.event_id,null);assert.equal(r.send_invitation,false);assert.equal(r.player_relationship_changed,false);assert.deepEqual(followup({...f.input,clockMinute:7000}),r);assert.equal(f.writes(),2);});
for(const [name,change] of [["before followup",x=>x.clockMinute=6839],["missed followup",x=>x.clockMinute=6850],["partner absent",x=>x.rows.pop()],["unfinished film",x=>x.rows[0].status="returning"],["followup disabled",x=>x.enabled=false]])test(name,()=>{const f=nextDay();change(f.input);assert.equal(followup(f.input).ok,false);assert.equal(f.writes(),1);});
test("no earlier conversation means no followup",()=>{const f=fixture(w.CivicationRelationshipEngine);assert.equal(followup({...f.input,clockMinute:6840,rows:f.input.rows.map(r=>({...r,status:"completed",completed:1}))}).ok,false);assert.equal(f.writes(),0);});
test("followup failed write does not advance relationship",()=>{const f=nextDay();f.input.storage.setItem=()=>{throw Error("quota")};assert.equal(followup(f.input).ok,false);assert.equal(f.writes(),1);});
