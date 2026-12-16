import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import test from "node:test";
const expected = [
  ["akershus_festning","historie","places/historie/oslo/places_historie/akershus_festning.json",9,39,47,true],
  ["var_frelsers_gravlund","historie","places/historie/oslo/places_historie/var_frelsers_gravlund.json",5,16,16,true],
  ["slottet","politikk","places/politikk/oslo/slottet/slottet.json",4,11,12,true],
  ["nasjonalbiblioteket","litteratur","places/litteratur/oslo/places_litteratur/nasjonalbiblioteket.json",3,10,10,false]
];
for (const [id,category,source,groupCount,assignedCount,linkedCount,hasQuiz] of expected) {
  test(id+": grouped People, payload parity and quiz provenance", () => {
    const raw = fs.readFileSync("data/"+source);
    const place = JSON.parse(raw.toString("utf8"));
    const payload = JSON.parse(fs.readFileSync("data/runtime/place-open/"+id+".json","utf8"));
    assert.equal(place.id,id);
    assert.equal(payload.place.id,id);
    assert.deepEqual(payload.place.people_groups,place.people_groups);
    assert.equal(place.people_groups.length,groupCount);
    const available = new Set(payload.people.map(p=>p.id));
    assert.ok(available.size>=linkedCount);
    const assigned = new Set(), titles = new Set(), sections = new Set();
    for (const group of place.people_groups) {
      assert.ok(group.title.trim()&&!titles.has(group.title));
      titles.add(group.title);
      assert.ok(["about","history","stories","before-after","language","learning"].includes(group.section));
      sections.add(group.section);
      assert.ok(group.person_ids.length);
      for(const person of group.person_ids) {
        assert.ok(available.has(person),"missing linked person: "+person);
        assert.ok(!assigned.has(person),"duplicate assignment: "+person);
        assigned.add(person);
      }
    }
    assert.equal(assigned.size,assignedCount);
    assert.ok(sections.size>=3);
    if(hasQuiz) {
      const quizContext=JSON.parse(fs.readFileSync("data/quiz/production_context/"+category+"/"+id+".json","utf8"));
      const meta=quizContext.source_files.target;
      assert.equal(meta.path,"data/"+source);
      assert.equal(meta.bytes,raw.byteLength);
      assert.equal(meta.sha256,createHash("sha256").update(raw).digest("hex"));
    }
    console.log(id+": "+assigned.size+"/"+available.size+" existing profiles, "+titles.size+" curated groups");
  });
}
