const {test}=require("node:test");
const assert=require("node:assert/strict");
const api=require("../js/Civication/systems/civicationExternalCultureCalendar.js");
const manifest=require("../data/events/events_manifest.json");
const A="a".repeat(40),B="b".repeat(40);
const row=()=>({id:"event-a",title:"Fixture",date:"2026-12-16",time:null,venue:"Litteraturhuset",city:"Oslo",category:"Litteratur",url:"https://example.org/event",source:"Fixture",checked:"2026-12-15",status:"planlagt",price:null,district:"Frogner",priceNote:"Ukjent",timeNote:"Ukjent"});
const fixture=()=>({version:1,coverage:"Pilot",checked:"2026-12-15",categories:["Litteratur"],events:[row()]});
const accept=(snapshot,previous=null,sourceCommit=A,approvedCommit=A)=>api.refresh(previous,{snapshot,sourceCommit,approvedCommit});
test("external calendar preserves unknown times, prices and source notes without mutation",()=>{
 const f=fixture(),before=JSON.stringify(f),r=accept(f);
 assert.equal(r.ok,true);assert.deepEqual(r.current.data.events[0],f.events[0]);assert.equal(JSON.stringify(f),before);assert.ok(Object.isFrozen(r.current.data.events[0]));assert.ok(Object.isFrozen(r.current.data.events));assert.ok(Object.isFrozen(r.current.data.categories));assert.deepEqual(r.removedIds,[]);
});
test("external calendar distinguishes fixed, from, interval and restricted-free pricing",()=>{
 for(const fields of [{price:295},{price:null,priceFrom:295},{price:null,priceFrom:100,priceTo:250},{price:null,priceFrom:220,priceBasis:"adult-from"},{price:0,priceBasis:"restricted-free"}]){
  const f=fixture();Object.assign(f.events[0],fields);assert.equal(accept(f).ok,true);
 }
});
test("external refresh keeps previous copy unless producer commit is approved",()=>{
 const first=accept(fixture()).current;assert.ok(first);
 for(const [source,approved] of [[B,A],["main","main"],[undefined,A]]){
  const r=accept(fixture(),first,source??"",approved);assert.equal(r.ok,false);assert.equal(r.current,first);
 }
});
for(const [name,mutate] of [
 ["wrong version",f=>f.version=2],
 ["duplicate category",f=>f.categories.push("Litteratur")],
 ["duplicate event",f=>f.events.push({...f.events[0]})],
 ["internal status field",f=>f.events[0].publicationStatus="review-required"],
 ["internal review note",f=>f.events[0].publicationNote="hidden"],
 ["invalid date",f=>f.events[0].date="2026-02-30"],
 ["invalid clock",f=>f.events[0].time="24:00"],
 ["reversed duration",f=>Object.assign(f.events[0],{time:"18:00",endTime:"17:00"})],
 ["orphan end time",f=>f.events[0].endTime="18:00"],
 ["unsafe URL",f=>f.events[0].url="javascript:alert(1)"],
 ["credentialed URL",f=>f.events[0].url="https://name:secret@example.org"],
 ["unknown status",f=>f.events[0].status="unknown"],
 ["negative price",f=>f.events[0].price=-1],
 ["price ambiguity",f=>Object.assign(f.events[0],{price:295,priceFrom:295})],
 ["reversed prices",f=>Object.assign(f.events[0],{priceFrom:200,priceTo:100})],
 ["invalid adult basis",f=>f.events[0].priceBasis="adult-from"]
])test("external calendar rejects "+name+" and retains previous copy",()=>{
 const prior=accept(fixture()).current,f=fixture();mutate(f);const r=accept(f,prior,B,B);assert.equal(r.ok,false);assert.equal(r.current,prior);assert.deepEqual(r.removedIds,[]);
});
test("disappearing event is not a cancellation",()=>{
 const prior=accept(fixture()).current,f=fixture();f.events=[];
 const r=accept(f,prior,B,B);assert.equal(r.ok,true);assert.deepEqual(r.removedIds,["event-a"]);assert.equal(r.removalMeaning,"not_in_current_feed");assert.equal(prior.data.events[0].status,"planlagt");
});
const binding={city:"Oslo",venue:"Litteraturhuset",place_id:"litteraturhuset",reviewed:true,evidence_url:"https://www.litteraturhuset.no/"};
test("explicit exact venue mapping uses existing canonical manifest and creates no event or appointment",()=>{
 const d=api.validateSnapshot(fixture()),links=api.linkPlaces(d,[binding],manifest);assert.equal(links.length,1);assert.equal(links[0].external_event_id,"paradisavisa:event-a");assert.equal(links[0].place_id,"litteraturhuset");assert.equal(links[0].canonical_event_id,null);assert.equal(links[0].status,"venue_candidate_only");
 for(const k of ["access_confirmed","appointment_allowed","send_invitation","charge_player"])assert.equal(links[0][k],false);
 assert.ok(Object.isFrozen(links[0]));
});
test("no fuzzy, duplicate, unreviewed or unregistered venue bindings",()=>{
 const d=api.validateSnapshot(fixture());
 for(const b of [[],[{...binding,venue:"Litteraturhuset Oslo"}],[{...binding,city:"Bergen"}],[{...binding,reviewed:false}],[{...binding,place_id:"missing"}],[binding,{...binding}],[{...binding,evidence_url:"http://example.org"}]])assert.deepEqual(api.linkPlaces(d,b,manifest),[]);
});

const placePayloads={litteraturhuset:{place:{id:"litteraturhuset",name:"Litteraturhuset",address:{city:"Oslo",street:"Wergelandsveien",number:"29"}}}};
const placeBinding={city:"Oslo",venue:"Litteraturhuset",place_id:"litteraturhuset",place_name:"Litteraturhuset",status:"venue_candidate",match_kind:"exact_name",basis:"Exact fixture"};
test("PlaceCard candidate layer preserves source data without scheduling or event creation",()=>{
 const f=fixture(),before=JSON.stringify(f);
 const rows=api.linkPlaceCards(f,[placeBinding],placePayloads);
 assert.equal(rows.length,1);const e=rows[0];
 assert.equal(e.external_event_id,"paradisavisa:event-a");assert.equal(e.place_id,"litteraturhuset");
 assert.equal(e.price,null);assert.equal(e.time,null);assert.equal(e.endTime,null);assert.equal(e.priceNote,"Ukjent");
 assert.equal(e.canonical_event_id,null);assert.equal(e.status,"venue_candidate_only");
 for(const k of ["visible_on_map","appointment_allowed","send_invitation","charge_player"])assert.equal(e[k],false);
 assert.equal(JSON.stringify(f),before);assert.ok(Object.isFrozen(e));
});
test("PlaceCard rejects duplicate, wrong city, absent or mismatched canonical payload",()=>{
 const f=fixture();
 for(const [b,p] of [[[placeBinding,placeBinding],placePayloads],[[{...placeBinding,city:"Bergen"}],placePayloads],[[placeBinding],{}],[[placeBinding],{litteraturhuset:{place:{...placePayloads.litteraturhuset.place,id:"wrong"}}}],[[placeBinding],{litteraturhuset:{place:{...placePayloads.litteraturhuset.place,address:{city:"Bergen",street:"Test",number:"1"}}}}],[[{...placeBinding,place_name:"Wrong"}],placePayloads]])assert.deepEqual(api.linkPlaceCards(f,b,p),[]);
});
test("PlaceCard named subvenue requires explicit binding and remains a candidate",()=>{
 const f=fixture();f.events[0].venue="Litteraturhuset, Sal A";
 assert.deepEqual(api.linkPlaceCards(f,[placeBinding],placePayloads),[]);
 const b={...placeBinding,venue:f.events[0].venue};
 assert.deepEqual(api.linkPlaceCards(f,[b],placePayloads),[]);
 const rows=api.linkPlaceCards(f,[{...b,match_kind:"named_subvenue"}],placePayloads);
 assert.equal(rows.length,1);assert.equal(rows[0].venue,f.events[0].venue);assert.equal(rows[0].canonical_event_id,null);
});
test("PlaceCard refuses unfiltered producer register",()=>{
 const f=fixture();f.events[0].publicationStatus="review-required";
 assert.throws(()=>api.linkPlaceCards(f,[placeBinding],placePayloads),/editorial event field/);
});

test("PlaceCard preview preserves unknown time and price and never schedules",()=>{
 const rows=api.linkPlaceCards(fixture(),[placeBinding],placePayloads);
 const [card]=api.placeCardPreview(rows,"litteraturhuset","2026-12-15");
 assert.equal(card.timeLabel,"Klokkeslett hos arrangør");assert.equal(card.priceLabel,"Pris ikke oppgitt");
 assert.equal(card.previewOnly,true);assert.equal(card.appointmentAllowed,false);assert.equal(card.sourceUrl,"https://example.org/event");
});
test("PlaceCard preview distinguishes prices, times and sold out",()=>{
 const f=fixture();Object.assign(f.events[0],{time:"19:00",endTime:"20:00",priceFrom:295,status:"utsolgt"});
 const [card]=api.placeCardPreview(api.linkPlaceCards(f,[placeBinding],placePayloads),"litteraturhuset","2026-12-15");
 assert.equal(card.timeLabel,"19:00–20:00");assert.equal(card.priceLabel,"Fra 295 kr");assert.equal(card.statusLabel,"Utsolgt ved kildekontroll");
});
test("PlaceCard preview omits past, cancelled, unrelated and duplicate entries",()=>{
 const f=fixture(),rows=api.linkPlaceCards(f,[placeBinding],placePayloads);
 assert.equal(api.placeCardPreview([...rows,...rows],"litteraturhuset","2026-12-15").length,1);
 assert.deepEqual(api.placeCardPreview(rows,"elsewhere","2026-12-15"),[]);
 assert.deepEqual(api.placeCardPreview(rows,"litteraturhuset","2026-12-17"),[]);
 assert.deepEqual(api.placeCardPreview([{...rows[0],event_status:"avlyst"}],"litteraturhuset","2026-12-15"),[]);
});
test("phase 116 registry refers to real existing place payloads",()=>{
 const doc=require("../docs/civication/external-culture-place-candidates-20261215.json");
 assert.equal(new Set(doc.bindings.map(b=>b.city+"|"+b.venue)).size,doc.bindings.length);
 assert.equal(new Set(doc.bindings.map(b=>b.place_id)).size,doc.counts.places);
 assert.equal(doc.bindings.reduce((s,b)=>s+b.event_count,0),doc.counts.candidates);
 assert.equal(doc.counts.candidates+doc.counts.unmapped,doc.counts.total_source);
 for(const b of doc.bindings){const p=require("../"+b.place_payload).place;assert.equal(p.id,b.place_id);assert.equal(p.name,b.place_name);if(b.geometry){assert.equal(p.coordStatus,"verified_geometry");assert.equal(p.coordRole,b.geometry.coord_role);assert.equal(p.sourceFile,b.geometry.source_file);assert.equal(p.lat,b.geometry.lat);assert.equal(p.lon,b.geometry.lon);}else{assert.equal(p.address.city,b.city);assert.ok(p.address.street&&p.address.number);}}
 assert.equal(doc.runtime_enabled,false);assert.equal(doc.canonical_event_creation,false);
});

test("explicit verified geometry permits place candidate without a street number",()=>{
 const f=fixture(),p={id:"spikersuppa",name:"Spikersuppa",coordStatus:"verified_geometry",coordRole:"site_center",sourceFile:"places/by/oslo/places/spikersuppa.json",lat:59.9138411,lon:10.7372086};
 f.events[0].venue=p.name;
 const b={...placeBinding,venue:p.name,place_id:p.id,place_name:p.name,geometry:{city:"Oslo",source_file:p.sourceFile,coord_role:p.coordRole,lat:p.lat,lon:p.lon}};
 assert.equal(api.linkPlaceCards(f,[b],{[p.id]:{place:p}}).length,1);
 for(const changed of [{...p,lat:p.lat+0.001},{...p,coordStatus:"unknown"},{...p,sourceFile:"places/by/bergen/spikersuppa.json"},{...p,coordRole:"line_anchor"}])assert.deepEqual(api.linkPlaceCards(f,[b],{[p.id]:{place:changed}}),[]);
 assert.deepEqual(api.linkPlaceCards(f,[{...b,geometry:null}],{[p.id]:{place:p}}),[]);
});
test("preview activation requires explicit opt-in, matching approved commit and registry",()=>{
 const calls=[],surface={setExternalCalendarPreview(options){calls.push(options);return Boolean(options?.enabled)}};
 const options={enabled:true,snapshot:fixture(),sourceCommit:A,approvedCommit:A,registry:{schema:"external_culture_place_candidates_v1",source_commit:A,runtime_enabled:false,bindings:[placeBinding]},placePayloads,placeId:"litteraturhuset",today:"2026-12-15",surface};
 assert.equal(api.activatePlacePreview(options),true);
 assert.equal(calls[0],undefined);assert.equal(calls[1].rows.length,1);assert.equal(calls[1].rows[0].placeId,options.placeId);
 for(const override of [{enabled:false},{approvedCommit:B},{registry:{...options.registry,source_commit:B}},{placeId:"elsewhere"},{today:"2026-12-17"},{registry:{...options.registry,runtime_enabled:true}}]){
  assert.equal(api.activatePlacePreview({...options,...override}),false);assert.equal(calls.at(-1),undefined);
 }
});

test("phase 129 unresolved venue queue accounts for every unmapped event without activating places",()=>{
 const doc=require("../docs/civication/external-culture-place-candidates-20261215.json");
 const q=require("../docs/civication/external-culture-place-production-queue-20261215.json");
 assert.equal(q.source_commit,doc.source_commit);
 assert.equal(q.runtime_enabled,false);
 assert.equal(q.counts.linked,doc.counts.candidates);
 assert.equal(q.counts.unmapped,doc.counts.unmapped);
 assert.equal(q.counts.linked+q.counts.unmapped,q.counts.total_source);
 const priorityIds=q.priority.flatMap(j=>j.event_ids),otherIds=q.remaining.flatMap(j=>j.event_ids);
 assert.equal(priorityIds.length,q.counts.priority_events);
 assert.equal(otherIds.length,q.counts.other_events);
 assert.equal(new Set([...priorityIds,...otherIds]).size,q.counts.unmapped);
 assert.equal(priorityIds.length+otherIds.length,q.counts.unmapped);
 const linkedVenues=new Set(doc.bindings.map(b=>b.venue));
 for(const j of q.priority){
  assert.equal(j.event_count,j.event_ids.length);
  assert.equal(j.status,"needs_canonical_place_production");
  assert.equal(j.place_id,null);assert.equal(j.latitude,null);assert.equal(j.longitude,null);
  assert.ok(j.sources.length>0);assert.ok(j.venues.every(v=>!linkedVenues.has(v)));
 }
 for(const j of q.remaining){assert.equal(j.event_count,j.event_ids.length);assert.ok(!linkedVenues.has(j.venue));}
});
