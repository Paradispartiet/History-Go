import test from "node:test";
import assert from "node:assert/strict";
import {collectContextSources, collectPlaceContextSourceGroups, collectRelationSourceGroups} from "../js/ui/place-sheet/sections/source-context-inventory.ts";

test("keeps every source, including printed bibliography and fourth source",()=>{
  const values = [{title:"Arkiv A",url:"https://example.org/a"},{title:"Bok B",author:"Forfatter",year:1920},"Trykt kilde C","http://example.org/d"];
  const result=collectContextSources(values);
  assert.equal(result.length,4);
  assert.equal(result[1].detail,"Forfatter · 1920");
  assert.equal(result[2].url,"");
  assert.equal(result[3].url,"http://example.org/d");
});
test("deduplicates only exact references and prevents unsafe links",()=>{
  const result=collectContextSources([{title:"A",url:"https://example.org/"},{title:"A",url:"https://example.org/"},{title:"B",url:"https://example.org/"},{title:"Usikker",url:"javascript:alert(1)"}]);
  assert.equal(result.length,3);
  assert.equal(result[2].url,"");
});
test("retains provenance and unions sources across equivalent chronology events",()=>{
  const groups=collectPlaceContextSourceGroups("p",[{id:"s",title:"Fortelling A",sources:["Bok A","Bok B"]}],[{place_id:"p",chronology:[{year:1900,title:"Åpning",sources:["Arkiv A"]}]},{place_id:"p",chronology:[{year:1900,title:"Åpning",sources:["Arkiv A","Arkiv B"]}]},{place_id:"other",chronology:[{year:1900,title:"Annet",sources:["Skal ikke med"]}]}]);
  assert.equal(groups.length,2);
  assert.equal(groups[0].kind,"story");
  assert.equal(groups[0].title,"Fortelling A");
  assert.equal(groups[1].title,"1900 – Åpning");
  assert.deepEqual(groups[1].sources.map(s=>s.label),["Arkiv A","Arkiv B"]);
});
test("empty inputs produce no groups",()=>assert.deepEqual(collectPlaceContextSourceGroups("p",[],[]),[]));

test("relation groups preserve typed source aliases, text references and provenance",()=>{
  const groups=collectRelationSourceGroups([{id:"r",label:"Teatersjef",type:"arbeid",sourceUrl:"https://example.org/arkiv",sources:["Trykt biografi"]},{id:"q",source:"Byarkiv"},{id:"empty"}]);
  assert.equal(groups.length,2);
  assert.equal(groups[0].kind,"relation");
  assert.equal(groups[0].title,"Teatersjef – arbeid");
  assert.deepEqual(groups[0].sources.map(s=>s.label),["Trykt biografi","https://example.org/arkiv"]);
  assert.equal(groups[1].sources[0].label,"Byarkiv");
});
test("article references include all sources, not just the first news link",()=>{
  const groups=collectPlaceContextSourceGroups("p",[],[{id:"news",place_id:"p",title:"Nyhet",sources:["https://example.org/1","https://example.org/2"]}]);
  assert.equal(groups.length,1);
  assert.equal(groups[0].kind,"article");
  assert.equal(groups[0].sources.length,2);
});
