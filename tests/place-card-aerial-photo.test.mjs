import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const source = readFileSync(new URL("../js/ui/place-card-round-gallery.js", import.meta.url), "utf8");
const match = source.match(/const aerialPhotos = Object\.freeze\((\{[\s\S]*?\})\);/);
assert.ok(match, "Aerial gallery metadata must be present");
const photos = JSON.parse(match[1]);

test("Aerial photos use correct Commons filename directories and credit", () => {
  assert.deepEqual(Object.keys(photos).sort(), ["birkelunden", "olaf_ryes_plass", "sofienbergparken"]);
  assert.equal(photos.birkelunden.length, 2);
  assert.equal(photos.sofienbergparken.length, 2);
  assert.equal(photos.olaf_ryes_plass.length, 1);
  const seen = new Set();
  for (const entries of Object.values(photos)) {
    for (const photo of entries) {
      const hash = createHash("md5").update(photo.file, "utf8").digest("hex");
      assert.equal(photo.dir, hash[0] + "/" + hash.slice(0, 2), photo.file);
      assert.ok(photo.author && photo.caption && photo.height > 0);
      assert.ok(["2.0","3.0"].includes(photo.license));
      assert.ok(!seen.has(photo.file));
      seen.add(photo.file);
    }
  }
});

test("Gallery keeps an independent photo section with lazy loading, original link and error fallback", () => {
  assert.match(source, /host\.dataset\.pcAerialPhoto = placeId/);
  assert.match(source, /img\.loading = "lazy"/);
  assert.match(source, /link\.href = display/);
  assert.match(source, /originalLink\.href = original/);
  assert.match(source, /img\.addEventListener\("error"/);
  assert.match(source, /syncAerialPhoto\(shell, placeId\);/);
});


test("All local gallery images match the reviewed manifest, with no R2 activation", () => {
  const manifest = JSON.parse(readFileSync(new URL("../bilder/places/aerial/storage-handoff.json", import.meta.url), "utf8"));
  const expected = new Set();
  for (const [place, entries] of Object.entries(photos)) {
    entries.forEach((photo, index) => {
      for (const kind of ["preview", "display"]) {
        const path = "bilder/places/aerial/" + place + "_aerial_" + String(index + 1).padStart(2, "0") + "_" + kind + ".webp";
        expected.add(path);
        const row = manifest.find(x => x.localPath === path);
        assert.ok(row, path);
        const bytes = readFileSync(new URL("../" + path, import.meta.url));
        assert.equal(bytes.length, row.bytes);
        assert.equal(createHash("sha256").update(bytes).digest("hex"), row.sha256);
        assert.equal(bytes.subarray(0,4).toString(), "RIFF");
        assert.equal(bytes.subarray(8,12).toString(), "WEBP");
        assert.equal(row.credit, photo.author);
        assert.equal(row.license, "CC BY-SA " + photo.license);
        assert.equal(row.state, "local_branch_only_r2_not_uploaded");
      }
    });
  }
  assert.equal(expected.size, 10);
  assert.equal(manifest.length, expected.size);
});
