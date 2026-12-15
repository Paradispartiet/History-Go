const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
test("Finn Fauna runtime includes all manifest rows exactly once", () => {
 const manifest = read("data/natur/fauna/manifest.json");
 const source = manifest.files.flatMap(file => {
  const data = read("data/natur/fauna/" + file);
  return Array.isArray(data) ? data : Array.isArray(data.fauna) ? data.fauna : data.id || data.place_id ? [data] : [];
 });
 const canonical = new Map();
 for (const row of source) if (row.id && !canonical.has(String(row.id).trim())) canonical.set(String(row.id).trim(), row);
 const files = read("data/runtime/nature-all.json").groups.fauna;
 const actual = files.flatMap(file => read(file));
 assert.equal(new Set(actual.map(row => String(row.id).trim())).size, actual.length);
 assert.deepEqual(actual.map(row => String(row.id).trim()), [...canonical.keys()]);
 for (const row of actual) assert.deepEqual(stable(row), stable(canonical.get(String(row.id).trim())));
});
test("Pulse 6 fish remain individually available in nature runtime", () => {
 const source = read("data/natur/fauna/fisk_norske_vann_pulje6.json");
 const runtime = read("data/runtime/nature-all.json").groups.fauna.flatMap(read);
 for (const row of source) {
  const matches = runtime.filter(x => x.id === row.id);
  assert.equal(matches.length, 1, row.id);
  assert.equal(matches[0].latin, row.latin);
  assert.equal(matches[0].taxonomy.artskart_taxon_id, row.taxonomy.artskart_taxon_id);
 }
});
