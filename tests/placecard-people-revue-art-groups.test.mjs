import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const expected = [
  ["chat_noir","scenekunst",4,11,11],
  ["folketeateret","scenekunst",4,7,9],
  ["edderkoppen_scene","scenekunst",4,19,19],
  ["nasjonalmuseet","kunst",3,6,7]
];
for (const [id,category,groupCount,assignedCount,linkedCount] of expected) {
  test(id+": curated People groups and canonical payload agree", () => {
    const place = JSON.parse(fs.readFileSync("data/places/"+category+"/oslo/places_"+category+"/"+id+".json","utf8"));
    const payload = JSON.parse(fs.readFileSync("data/runtime/place-open/"+id+".json","utf8"));
    assert.equal(place.id,id);
    assert.equal(payload.place.id,id);
    assert.deepEqual(payload.place.people_groups,place.people_groups);
    assert.equal(place.people_groups.length,groupCount);
    const available = new Set(payload.people.map(p=>p.id));
    assert.ok(available.size>=linkedCount,"existing people retained");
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
    console.log(id+": "+assigned.size+"/"+available.size+" profiles, "+titles.size+" groups");
  });
}
