import test from "node:test";
import assert from "node:assert/strict";
import {checkIndex,checkPeopleDelta,compareAttributions,auditHistoricalEventCandidates,brandIdentityHits} from "../scripts/simulate-akerselva-place-preview.mjs";
test("place preview detects loss, duplicate candidate and old row mutation",()=>{
 const old=[{id:"old",lat:1},{id:"old",lat:2}],targets=[{id:"new"}];
 const ok=checkIndex(old,[...old,{id:"new"}],targets);
 assert.equal(ok.priorRowsUnchanged,true);assert.deepEqual(ok.added,["new"]);assert.deepEqual(ok.collisions,[]);
 const fail=checkIndex(old,[{id:"old",lat:3},{id:"new"},{id:"new"},{id:"unintended"}],targets);
 assert.equal(fail.priorRowsUnchanged,false);assert.deepEqual(fail.collisions,["new"]);assert.deepEqual(fail.unexpectedAdded,["unintended"]);
 assert.deepEqual(checkIndex(old,[],targets).missing,["old","old"]);
});

test("People preview rejects missing, duplicate or altered existing profiles",()=>{
 const before={person_count:1,categories:{by:[{id:"old",name:"Old"}]}};
 const after={person_count:2,categories:{by:[{id:"new"},{id:"old",name:"Old"}]}};
 assert.equal(checkPeopleDelta(before,after,["new"]).passed,true);
 assert.equal(checkPeopleDelta(before,{...after,categories:{by:[{id:"new"},{id:"old",name:"Changed"}]}},["new"]).passed,false);
 assert.equal(checkPeopleDelta(before,{person_count:3,categories:{by:[{id:"new"},{id:"new"},{id:"old",name:"Old"}]}},["new"]).passed,false);
 assert.equal(checkPeopleDelta(before,before,["new"]).passed,false);
});

test("attribution comparison identifies removed, added, changed and duplicate credits",()=>{
 const a={personId:"a",file:"a.webp",credit:"A"},b={personId:"b",file:"b.webp",credit:"B"},c={personId:"c",file:"c.webp",credit:"C"};
 assert.equal(compareAttributions([a,b],[b,a]).identical,true);
 const drift=compareAttributions([a,b],[{...a,credit:"Changed"},c]);
 assert.deepEqual(drift.missing,[{personId:"b",file:"b.webp"}]);
 assert.deepEqual(drift.added,[{personId:"c",file:"c.webp"}]);
 assert.deepEqual(drift.changed,[{personId:"a",file:"a.webp"}]);
 assert.equal(drift.identical,false);
 assert.equal(compareAttributions([a],[a,a]).unique,false);
});


test("historical event audit rejects duplicate IDs, wrong ownership and missing image provenance",()=>{
 const place={id:"bath",historical_events:[1900,2025].map(year=>({id:"bath_"+year,type:"historical_event",placeSpecific:true,physicalEventAtPlace:true,year,date:year+"-05-10",source_urls:["https://example.org/a","https://example.org/b"],image:"image.svg",imageMeta:{disclosure:"illustration",rightsBasis:"original"}}))};
 assert.equal(auditHistoricalEventCandidates([],place).passed,true);
 assert.equal(auditHistoricalEventCandidates([{id:"other",historical_events:[{id:"bath_1900"}]}],place).passed,false);
 assert.equal(auditHistoricalEventCandidates([],{...place,historical_events:[place.historical_events[0],place.historical_events[0]]}).passed,false);
 assert.equal(auditHistoricalEventCandidates([],{...place,historical_events:[{...place.historical_events[0],physicalEventAtPlace:false},place.historical_events[1]]}).passed,false);
 assert.equal(auditHistoricalEventCandidates([],{...place,historical_events:[{...place.historical_events[0],imageMeta:{}},place.historical_events[1]]}).passed,false);
});

test("brand identity audit detects normalized names and aliases without accepting unrelated brands",()=>{
 const candidate={id:"bjoelsen_skoles_musikkorps",name:"Bjølsen Skoles Musikkorps",aliases:["BSMK"]};
 assert.equal(brandIdentityHits(candidate,[{id:"other",name:"Other"}]).length,0);
 assert.equal(brandIdentityHits(candidate,[{id:"old",aliases:["bsmk"]}]).length,1);
 assert.equal(brandIdentityHits(candidate,[{id:"bjoelsen_skoles_musikkorps"}]).length,1);
});
