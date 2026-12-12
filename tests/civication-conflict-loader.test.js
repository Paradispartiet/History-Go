const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const init = fetch => {
  const window = {};
  vm.runInNewContext(read("js/Civication/utils/conflictLoader.js"), { window, fetch });
  return window.CivicationConflicts;
};

test("a missing optional conflict pack is fetched once per category per page", async () => {
  const requests = [];
  const loader = init(async url => { requests.push(url); return { ok: false, status: 404 }; });
  assert.equal(await loader.load(null), null);
  assert.deepEqual(await Promise.all([loader.load("kunst"), loader.load("kunst")]), [null, null]);
  assert.equal(await loader.load("kunst"), null);
  assert.equal(await loader.load("sport"), null);
  assert.deepEqual(requests, [
    "data/Civication/conflicts/kunst_conflicts.json",
    "data/Civication/conflicts/sport_conflicts.json"
  ]);
});

test("successful data stays readable and temporary failures do not poison the cache", async () => {
  let calls = 0;
  const tier = { tier_label: "Prosjektleder", conflicts: ["lokalt_samarbeid"] };
  const loader = init(async () => {
    calls++;
    if (calls === 1) throw Error("offline");
    if (calls === 2) return { ok: false, status: 503 };
    if (calls === 3) return { ok: true, json: async () => ({}) };
    return { ok: true, json: async () => ({ levels: [tier] }) };
  });
  assert.equal(await loader.load("by"), null);
  assert.equal(await loader.load("by"), null);
  assert.equal(await loader.load("by"), null);
  const data = await loader.load("by");
  assert.equal(loader.getForTier(data, "Prosjektleder"), tier);
  assert.equal(loader.getForTier(data, "Ukjent"), null);
  assert.equal(await loader.load("by"), data);
  assert.equal(calls, 4);
});

test("drawing role stats does not trigger a diagnostic request", () => {
  const source = read("js/Civication/ui/CivicationUI.js");
  const start = source.indexOf("function syncRoleBaseline()");
  assert.notEqual(start, -1);
  assert.doesNotMatch(source.slice(start, source.indexOf("const badge", start)), /CivicationConflicts|Active conflict/);
});
