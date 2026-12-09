import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

function extractPicker(path) {
  const source = readFileSync(new URL("../"+path, import.meta.url), "utf8");
  const fields = source.match(/const LIGHT_FIELDS[^=]*= (\[[\s\S]*?\])(?: as const)?;/)?.[1];
  assert.ok(fields);
  const start = source.indexOf("function pickLight(");
  const end = source.indexOf("async function readJson(", start);
  assert.ok(start >= 0 && end > start);
  const fn = source.slice(start, end).replace("place: PlaceRow", "place").replace("): LightPlace", ")").replace("const out: LightPlace", "const out");
  return runInNewContext("const LIGHT_FIELDS = "+fields+";\n"+fn+"\npickLight");
}
test("map illustration index builder and sync checker agree", () => {
  const build = extractPicker("tools/build_places_index.mts");
  const check = extractPicker("tools/check_places_index_sync.mts");
  const cases = [[undefined,undefined],[null,undefined],[42,undefined],["https://example.com/test.webp",undefined],["bilder/places/test.webp",undefined],["bilder/kart/../test.png",undefined],[" bilder/kart/oslo/test.webp ","bilder/kart/oslo/test.webp"],["assets/map-illustrations/test.png","assets/map-illustrations/test.png"],["bilder/kart/oslo/test.jpg",undefined],["bilder/kart/oslo/test.PNG","bilder/kart/oslo/test.PNG"]];
  for (const [value,expected] of cases) {
    const row = {id:"test",lat:59.9,lon:10.7,image:"bilder/places/test.webp",placeScope:"area",mapIllustration:value};
    const a = build(row,"places/test.json");
    const b = check(row,"places/test.json");
    assert.equal(a.mapIllustration,expected);
    assert.equal(b.mapIllustration,expected);
    assert.equal(JSON.stringify(a),JSON.stringify(b));
    assert.equal(a.image,row.image);
    assert.equal(a.lat,row.lat);
    assert.equal(a.lon,row.lon);
    assert.equal(a.mapLod,"area");
  }
});
