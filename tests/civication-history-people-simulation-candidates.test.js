const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const bridgeSource = fs.readFileSync(path.join(__dirname, "../js/Civication/systems/civicationHistoryPeopleBridge.js"), "utf8");
const fixture = { categories: { kunst: [
  { id: "edvard_munch", name: "Edvard Munch", desc: "Maler.", placeId: "ekely", category: "kunst" },
  { id: "gustav_vigeland", name: "Gustav Vigeland", category: "kunst" },
  { id: "invalid", name: "" }
], historie: [{ id: "a:b", name: "Eksempel" }] } };
async function run() {
  let saved = JSON.stringify({ edvard_munch: true, "a:b": true, unknown: true, invalid: true });
  let writes = 0, reads = 0;
  const window = { CivicationJsonStore: { fetchJson: async () => { reads++; return fixture; } } };
  const localStorage = { getItem: () => saved, setItem: () => { writes++; }, removeItem: () => { writes++; } };
  const ctx = { window, localStorage };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../js/Civication/systems/civicationActorRoleContract.js"), "utf8"), ctx);
  vm.runInNewContext(bridgeSource, ctx);
  const bridge = window.CivicationHistoryPeopleBridge;
  const original = JSON.stringify(fixture);
  assert.strictEqual(bridge.resolveSimulationCandidate("edvard_munch"), null);
  const candidates = await bridge.listSimulationCandidates();
  assert.strictEqual(candidates.length, 1);
  assert.strictEqual(reads, 1);
  const person = bridge.resolveSimulationCandidate("edvard_munch");
  assert.strictEqual(person.actor_id, "hg-sim:edvard_munch");
  assert.strictEqual(person.source_person_id, "edvard_munch");
  assert.strictEqual(person.actor_type, "history_go_simulation");
  assert.strictEqual(person.status, "candidate");
  assert.strictEqual(person.control_mode, "simulation");
  assert.strictEqual(person.fictionalized, true);
  assert.strictEqual(person.display_label, "Edvard Munch (simulert versjon)");
  assert.ok(Object.isFrozen(person));
  for (const key of ["placeId", "role_ref", "relationshipLevel", "desc", "remote_player_id", "image", "routineId"]) assert.strictEqual(person[key], undefined);
  for (const id of ["gustav_vigeland", "unknown", "invalid", " edvard_munch", "player:edvard_munch", {}, null]) assert.strictEqual(bridge.resolveSimulationCandidate(id), null);
  assert.strictEqual(bridge.resolveSimulationCandidate("a:b"), null);
  assert.strictEqual(person.actor_id, bridge.projectCollectedActor("edvard_munch").actor_id);
  const row = { id: "legacy", name: "Fiktiv person", source: "access_map", hg_categories: ["kunst"] };
  const decorated = (await bridge.decorateAvailablePeople([row]))[0];
  assert.strictEqual(decorated.id, "legacy");
  assert.strictEqual(decorated.name, "Fiktiv person");
  assert.strictEqual(decorated.history_go_learning_reference.kind, "historical_knowledge_only");
  saved = JSON.stringify({ gustav_vigeland: true, edvard_munch: true });
  assert.strictEqual(bridge.resolveSimulationCandidate("edvard_munch").actor_id, person.actor_id);
  assert.strictEqual((await bridge.listSimulationCandidates()).length, 2);
  saved = JSON.stringify({ gustav_vigeland: true });
  assert.strictEqual(bridge.resolveSimulationCandidate("edvard_munch"), null);
  saved = "{invalid";
  assert.strictEqual((await bridge.listSimulationCandidates()).length, 0);
  assert.strictEqual(JSON.stringify(fixture), original);
  assert.strictEqual(writes, 0);
  assert.strictEqual(reads, 1);
  console.log("History Go simulation candidates: OK");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
