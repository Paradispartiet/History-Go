import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root = new URL("../bilder/places/historical-aerial/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("provenance.json",root),"utf8"));
const source = readFileSync(new URL("../js/ui/place-card-round-gallery.js",import.meta.url),"utf8");
const meta = JSON.parse(source.match(/const historicalAerialPhotos = Object\.freeze\((\{[\s\S]*?\})\);/)[1]);
test("Historical photographs are local, hash verified and distinct from modern aerial photos", () => {
  assert.deepEqual(Object.keys(meta).sort(),["bjoelsenparken_elvenaer","myralokka"]);
  const seen = new Set();
  for (const r of manifest) {
    const p=meta[r.placeId];
    assert.equal(r.usage,"historical_context_only");
    assert.equal(r.license,"CC BY-SA 3.0");
    assert.equal(r.credit,p.credit);
    assert.equal(r.source,p.source);
    assert.equal(r.original,p.original);
    for (const a of r.assets) {
      const bytes=readFileSync(new URL(a.file,root));
      assert.equal(bytes.length,a.bytes);
      assert.equal(createHash("sha256").update(bytes).digest("hex"),a.sha256);
      assert.ok(!seen.has(a.sha256)); seen.add(a.sha256);
      assert.ok(a.width<=r.originalWidth && a.height<=r.originalHeight);
      if (a.file.endsWith(".jpg")) assert.equal(bytes.subarray(0,3).toString("hex"),"ffd8ff");
      else { assert.equal(bytes.subarray(0,4).toString(),"RIFF"); assert.equal(bytes.subarray(8,12).toString(),"WEBP"); }
      for (const role of a.roles) assert.equal(p[role],a.file);
    }
  }
  assert.equal(seen.size,3);
});
