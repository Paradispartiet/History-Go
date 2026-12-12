const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildRoleCatalog, createActor } = require("../js/Civication/systems/civicationActorRoleContract.js");
const read = p => JSON.parse(fs.readFileSync(path.join(__dirname, "..", p), "utf8"));
const staging = read("docs/civication/character-candidates-108.actor-bindings.json");
const source = read("docs/civication/character-candidates-108.json");
const index = read("data/Civication/roleWorlds/index.json");
const matrix = read("data/Civication/careerGameplayMatrix.json");
const catalog = buildRoleCatalog(index);
const people = source.batches.flatMap(b => b.people);
const normalize = s => String(s ?? "").normalize("NFC").trim().toLowerCase();

test("staging partitions all candidates, without activating them or inventing identities", () => {
  assert.equal(staging.status, "staging_only_not_activated");
  assert.equal(staging.bindings.length, 69);
  assert.equal(staging.held.length, 39);
  const all = [...staging.bindings, ...staging.held];
  assert.equal(new Set(all.map(p => p.candidate_id)).size, 108);
  assert.deepEqual(all.map(p => p.candidate_id).sort(), people.map(p => p.candidate_id).sort());
  for (const held of staging.held) {
    assert.equal(held.actor_spec, undefined);
    assert.ok(held.reason);
  }
});

test("every prepared actor spec is accepted by the existing canonical role contract", () => {
  const ids = new Set();
  for (const binding of staging.bindings) {
    const actor = createActor(catalog, binding.actor_spec);
    assert.equal(actor.actor_id, "npc:" + binding.candidate_id);
    assert.ok(!ids.has(actor.actor_id));
    ids.add(actor.actor_id);
    assert.equal(actor.actor_type, "fictional_npc");
    assert.equal(actor.control_mode, "simulation");
    assert.equal(actor.world_scope, "solo");
    assert.equal(actor.role_ref.role_world_path, binding.expected_role_world_path);
    assert.equal(actor.role_ref.subject_type, "career_role");
    assert.equal(actor.role_ref.world_status, "role_world_complete");
    assert.deepEqual(actor.role_history, []);
    assert.equal(binding.initial_relationship, "unmet");
    assert.equal(binding.activation_status, "pending_global_identity_reconciliation");
    const person = people.find(p => p.candidate_id === binding.candidate_id);
    assert.equal(person.occupation, binding.occupation);
    assert.equal(person.role_scope, actor.role_ref.role_scope);
    const worlds = matrix.worlds.filter(w => w.category === actor.role_ref.category && w.role_scope === actor.role_ref.role_scope);
    assert.equal(worlds.length, 1);
    assert.ok(worlds[0].badge_titles.some(t => normalize(t) === normalize(binding.occupation)));
  }
});

test("candidate identities do not collide with indexed historical people or demo friends", () => {
  const history = read("data/Civication/historyPeople_index.json");
  const friends = read("data/Civication/map/friends.json");
  const existing = [...Object.values(history.categories).flat(), ...friends.friends];
  const ids = new Set(existing.map(p => p.id));
  const names = new Set(existing.map(p => normalize(p.name)));
  for (const person of people) {
    assert.ok(!names.has(normalize(person.name)), person.name);
    assert.ok(!ids.has(person.candidate_id));
    assert.ok(!ids.has("npc:" + person.candidate_id));
  }
});
