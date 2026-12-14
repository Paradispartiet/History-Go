const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.resolve(__dirname, "..");
const engine = fs.readFileSync(path.join(root, "js/Civication/systems/civicationFriendsEngine.js"), "utf8");
const bridge = fs.readFileSync(path.join(root, "js/Civication/systems/civicationHistoryPeopleBridge.js"), "utf8");
const friends = JSON.parse(fs.readFileSync(path.join(root, "data/Civication/map/friends.json"), "utf8"));
const index = { categories: { kunst: [{ id: "gustav_vigeland", name: "Gustav Vigeland", placeId: "vigelandsparken" }, { id: "other", name: "Other" }] } };
async function boot(collected, withBridge = true, data = friends) {
  const window = {};
  let collection = collected;
  const localStorage = { getItem: () => JSON.stringify(collection), setItem: () => { throw Error("unexpected write"); } };
  let reads = 0;
  const fetch = async p => ({ ok: true, json: async () => {
    if (p.endsWith("historyPeople_index.json")) return index;
    if (p.endsWith("friends.json")) { reads++; return data; }
    throw Error("unexpected fetch " + p);
  } });
  const ctx = { window, localStorage, fetch, console };
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/Civication/systems/civicationActorRoleContract.js"), "utf8"), ctx);
  if (withBridge) vm.runInNewContext(bridge, ctx);
  vm.runInNewContext(engine, ctx);
  const e = window.CivicationFriendsEngine;
  const [a, b] = await Promise.all([e.loadFriends(), e.loadFriends()]);
  assert.strictEqual(a, b);
  assert.strictEqual(reads, 1);
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/Civication/systems/civicationHistoryFigures.js"), "utf8"), ctx);
  return { e, a, figures: window.CivicationHistoryFigures, setCollected(next) { collection = next; }, friendReads: () => reads };
}
async function run() {
  const original = JSON.stringify(friends);
  const { e, a, figures, setCollected, friendReads } = await boot({ gustav_vigeland: true, other: true });
  assert.strictEqual(a.length, friends.friends.length + 1);
  const pilot = a.find(p => p.id === "hg-sim:gustav_vigeland");
  assert.ok(pilot);
  assert.strictEqual(pilot.name, "Gustav Vigeland (simulert versjon)");
  assert.strictEqual(pilot.relationshipLevel, 0);
  assert.strictEqual(pilot.source_person_id, "gustav_vigeland");
  assert.strictEqual(pilot.avatar.homeId, undefined);
  assert.strictEqual(pilot.socialActivityPreferences, undefined);
  assert.strictEqual(JSON.stringify(a.slice(0, -1)), JSON.stringify(friends.friends));
  const locations = [{ id: "place:vigelandsparken", sourcePlaceId: "vigelandsparken", type: "park", label: "Vigelandsparken" }];
  const context = { locations };
  const model = { snapshotPhase:"leisure",dayIndex:1,locations };
  assert.ok((await figures.getFiguresForRender(model)).some(x=>x.actor.actor_id===pilot.id));
  for (const phase of ["leisure","evening"]) {
    const generic = await figures.getFiguresForRender({...model,snapshotPhase:phase,friends:[{friend:pilot}]});
    assert.ok(generic.some(x=>x.actor.actor_id==="hg-sim:other"),"the read model still renders other figures");
    assert.ok(!generic.some(x=>x.actor.actor_id===pilot.id),"curated map presence owns this identity in all phases");
  }
  const presence = e.resolveFriendMapPresence(pilot, "leisure", [], 1, context);
  assert.strictEqual(presence.visibleOnMap, true);
  assert.strictEqual(presence.locationId, locations[0].id);
  assert.strictEqual(presence.socialAvailability, "open_to_contact");
  assert.strictEqual(e.resolveFriendMapPresence(pilot, "work", [], 1, context).visibleOnMap, false);
  assert.strictEqual(e.resolveFriendMapPresence(pilot, "leisure", [], 1, {locations: []}).visibleOnMap, false);
  assert.strictEqual(e.computePresence(pilot, "morning", 1).visibleOnMap, false);
  assert.strictEqual(e.getSocialEncountersForLocation("leisure", locations[0].id, { friends: a, snapshots: [], locations }).some(x=>x.friendId===pilot.id), true);
  assert.strictEqual(e.handleFriendAction("approach", pilot.id, {phase:"leisure",locations}).reason,"simulation_contact_unavailable");
  for (const action of ["message","invite","visit"]) assert.strictEqual(e.handleFriendAction(action, pilot.id, {phase:"leisure",locations}).reason,"simulation_profile_only");
  assert.strictEqual(e.handleFriendAction("profile", pilot.id, {phase:"leisure",locations}).model.name,pilot.name);
  assert.strictEqual((await boot({other:true})).a.length, friends.friends.length);
  assert.strictEqual((await boot({gustav_vigeland:true},false)).a.length, friends.friends.length);
  assert.strictEqual((await boot({gustav_vigeland:true},true,{...friends,historySimulationPilots:[...friends.historySimulationPilots,...friends.historySimulationPilots]})).a.length, friends.friends.length+1);
  assert.strictEqual((await boot({gustav_vigeland:true},true,{...friends,historySimulationPilots:[{...friends.historySimulationPilots[0],locationId:"unknown"}]})).a.length,friends.friends.length);
  setCollected({other:true});
  assert.strictEqual((await e.loadFriends()).length,friends.friends.length);
  setCollected({gustav_vigeland:true});
  assert.strictEqual((await e.loadFriends()).filter(row => row.id===pilot.id).length,1);
  assert.strictEqual(friendReads(),1);
  assert.strictEqual(JSON.stringify(friends), original);
  console.log("History Go simulation map pilot: OK");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
