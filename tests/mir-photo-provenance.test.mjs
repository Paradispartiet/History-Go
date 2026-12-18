import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {validateDistinctPhotoPair} from '../scripts/check-distinct-place-photos.mjs';

test('MIR preserves distinct original photographs and the actual illustration reference', () => {
  const place = JSON.parse(fs.readFileSync('data/places/subkultur/oslo/places_subkultur/mir_grunerlokka_lufthavn.json', 'utf8'));
  const meta = place.frontImageMeta;
  const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  assert.deepEqual(validateDistinctPhotoPair(place, {requireBoth:true}), []);
  assert.equal(hash(meta.sourceOriginal), meta.sourceSha256);
  assert.equal(fs.statSync(meta.sourceOriginal).size, meta.sourceOriginalBytes);
  assert.equal(hash(meta.referenceImage), meta.referenceSha256);
  assert.equal(hash(place.frontImage), meta.sha256);
  assert.equal(hash(place.image), place.imageMeta.sourceSha256);
  assert.notEqual(meta.sourceSha256, meta.referenceSha256);
  assert.notEqual(meta.sourceSha256, place.imageMeta.sourceSha256);
  assert.equal(meta.license, 'CC BY-SA 4.0');
  assert.equal(meta.referencePhotographer, 'Jan-Tore Egge');
  assert.match(meta.provenanceNote, /avledningen/);
});
