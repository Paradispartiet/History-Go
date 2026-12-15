import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => JSON.parse(readFileSync(new URL("../"+path, import.meta.url), "utf8"));
test("Jaeger has canonical source-bound language entries in runtime", () => {
  const manifest = read("data/leksikon/sprak/manifest.json");
  assert.equal(manifest.place_files.jaeger_oslo, "data/leksikon/sprak/places/europe/norway/oslo/jaeger_oslo.json");
  const language = read("data/leksikon/sprak/places/europe/norway/oslo/jaeger_oslo.json");
  assert.equal(language.place_id, "jaeger_oslo");
  assert.equal(language.subject_id, "musikk");
  assert.equal(language.entries.length, 5);
  assert.equal(new Set(language.entries.map(e => e.id)).size, 5);
  assert.ok(language.entries.some(e => e.term === "DJ-residens"));
  assert.ok(language.entries.every(e => e.layer === "language" && e.linked_to.id === "jaeger_oslo" && e.sources.length && e.sources.every(s => s.url.startsWith("https://"))));
  assert.deepEqual(read("data/runtime/place-open/jaeger_oslo.json").language, language);
});
