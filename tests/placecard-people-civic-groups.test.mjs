import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => JSON.parse(fs.readFileSync(path, "utf8"));
const expected = [
  ["stortinget", 9, 26, 32],
  ["eidsvolls_plass", 4, 9, 13],
  ["oslo_radhus", 4, 9, 17]
];
for (const [id, groupCount, assignedCount, linkedCount] of expected) {
  test(id + ": contextual People groups preserve linked profiles and canonical payload", () => {
    const place = read("data/places/politikk/oslo/places_politikk/" + id + ".json");
    const payload = read("data/runtime/place-open/" + id + ".json");
    assert.equal(place.id, id);
    assert.equal(payload.place.id, id);
    assert.deepEqual(payload.place.people_groups, place.people_groups);
    assert.equal(place.people_groups.length, groupCount);
    const available = new Set(payload.people.map(person => person.id));
    assert.ok(available.size >= linkedCount, "existing linked profiles remain available");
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
    assert.equal(assigned.size, assignedCount);
    assert.ok(sections.size >= 3, "groups distributed across editorial sections");
    console.log(id + ": " + assigned.size + "/" + available.size + " linked profiles in " + titles.size + " curated groups");
  });
}
