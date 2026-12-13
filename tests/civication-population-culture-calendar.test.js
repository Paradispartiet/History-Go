const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs");
const bridge=require("../js/Civication/systems/civicationPopulationCultureCalendar.js");
const read=p=>JSON.parse(fs.readFileSync(path.join(__dirname,"..",p),"utf8"));
const fixture=()=>{
 const clock={startDateISO:"2026-01-05",dayIndex:1,currentMinutes:600};
 const review={schema:"civication_population_culture_event_review_v1",rows:[{routine_id:"candidate_test:0",candidate_id:"candidate_test",activity:"film",mode:"dated_event_confirmation",place_options:["kino"]}],reviewed_event_bindings:[{routine_id:"candidate_test:0",event_id:"e",place_id:"kino",category:"film",editorially_reviewed:true,reviewed_at:"2026-01-05"}]};
 const manifest={files:[{entity_id:"kino",path:"data/events/test.json"}]};
 const event={id:"e",place_id:"kino",title:"Test fixture",start:"2026-01-06T18:00:00+01:00",end:"2026-01-06T19:00:00+01:00",status:"upcoming",category:"film",organizer:"Fixture",source_url:"https://example.org/event",verified_at:"2026-01-05",valid_through:"2026-01-06"};
 const occurrences=[{occurrence_id:"population:2026-01-05:2:candidate_test:0",routine_id:"candidate_test:0",candidate_id:"candidate_test",activity:"film",location_category_id:"culture",game_date:"2026-01-06",start_absolute_minute:2520,end_absolute_minute:2580}];
 return {clock,review,manifest,eventFiles:{"data/events/test.json":[event]},occurrences,event};
};
test("exact dated match is read-only and retains canonical event ID",()=>{const f=fixture(),r=bridge.project(f);assert.equal(r.length,1);assert.equal(r[0].event_id,"e");assert.equal(r[0].status,"review_only");for(const k of ["access_confirmed","private_constraints_cleared","price_verified","contact_allowed","visible_on_map","send_invitation","charge_player"])assert.equal(r[0][k],false);assert.equal(r[0].start_absolute_minute,2520);assert.ok(Object.isFrozen(r[0]));});
for(const [name,mutate] of [
 ["missing editorial binding",f=>f.review.reviewed_event_bindings=[]],
 ["duplicate binding",f=>f.review.reviewed_event_bindings.push({...f.review.reviewed_event_bindings[0]})],
 ["wrong place",f=>f.event.place_id="other"],
 ["wrong event category",f=>f.event.category="concert"],
 ["cancelled",f=>f.event.status="cancelled"],
 ["no source URL",f=>f.event.source_url=""],
 ["no organizer",f=>f.event.organizer=""],
 ["stale validity",f=>f.event.valid_through="2026-01-05"],
 ["verification after event",f=>f.event.verified_at="2026-01-07"],
 ["date-only event",f=>f.event.start="2026-01-06"],
 ["timezone omitted",f=>f.event.start="2026-01-06T18:00:00"],
 ["conflicting offset",f=>f.event.start="2026-01-06T18:00:00+02:00"],
 ["event exceeds routine",f=>f.event.end="2026-01-06T20:00:00+01:00"],
 ["already started",f=>{f.clock.dayIndex=2;f.clock.currentMinutes=1080;}],
 ["event outside manifest",f=>f.manifest.files=[]],
 ["duplicate event",f=>f.eventFiles["data/events/test.json"].push({...f.event})],
 ["ambiguous occurrence",f=>f.occurrences.push({...f.occurrences[0]})],
 ["group without confirmed access",f=>f.review.rows[0].mode="group_access_confirmation"],
 ["multiple venue proposals",f=>f.review.rows[0].place_options.push("other")]
])test(name+" produces no candidate",()=>{const f=fixture();mutate(f);assert.deepEqual(bridge.project(f),[]);});
test("actual repository review remains non-activated against canonical event files",()=>{
 const review=read("docs/civication/population-culture-event-review-20261213.json"),manifest=read("data/events/events_manifest.json"),eventFiles=Object.fromEntries(manifest.files.map(x=>[x.path,read(x.path)]));
 assert.equal(review.rows.length,65);assert.equal(new Set(review.rows.map(x=>x.routine_id)).size,65);assert.equal(review.rows.filter(x=>x.new_character).length,32);assert.deepEqual(review.reviewed_event_bindings,[]);
 assert.deepEqual(bridge.project({review,manifest,eventFiles,occurrences:[],clock:{startDateISO:"2026-12-13",dayIndex:1,currentMinutes:600}}),[]);
});
