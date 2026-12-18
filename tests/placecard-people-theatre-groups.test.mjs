import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => JSON.parse(fs.readFileSync(path, "utf8"));
for (const [id, minimum] of [["nationaltheatret", 100], ["det_norske_teatret", 70]]) {
  test(id + ": curated People groups use existing linked people and canonical payload", () => {
    const place = read("data/places/scenekunst/oslo/places_scenekunst/" + id + ".json");
    const payload = read("data/runtime/place-open/" + id + ".json");
    assert.equal(place.id, id);
    assert.equal(payload.place.id, id);
    assert.deepEqual(payload.place.people_groups, place.people_groups);
    const available = new Set(payload.people.map(person => person.id));
    const assigned = new Set();
    const titles = new Set();
    const sections = new Set();
    for (const group of place.people_groups) {
      assert.ok(group.title.trim());
      assert.ok(!titles.has(group.title), "unique group title");
      titles.add(group.title);
      assert.ok(["about","history","stories","before-after","language","learning"].includes(group.section));
      sections.add(group.section);
      assert.ok(group.person_ids.length > 0);
      for (const person of group.person_ids) {
        assert.ok(available.has(person), "person must already be linked: " + person);
        assert.ok(!assigned.has(person), "person may appear in only one curated group: " + person);
        assigned.add(person);
      }
    }
    assert.ok(assigned.size >= minimum);
    assert.ok(sections.size >= 4, "people distributed among editorial sections");
    console.log(id + ": " + assigned.size + "/" + available.size + " linked profiles in " + titles.size + " curated groups");
  });
}
