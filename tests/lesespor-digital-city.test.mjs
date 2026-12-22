import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

function validate({ ref = 'digital', optedIn = true, physicalVisitDisabled = true, category = 'kunst' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hg-lesespor-'));
  const put = (file, value) => {
    const destination = join(root, file);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, JSON.stringify(value));
  };
  try {
    for (const file of ['dist/tools/validate_lesespor.mjs', 'scripts/lib/digital-city-places.mjs']) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      copyFileSync(new URL('../' + file, import.meta.url), join(root, file));
    }
    put('data/badges/index.json', { files: ['kunst.json', 'historie.json'] });
    put('data/places/places_index.json', [{ id: 'legacy' }]);
    put('data/cities/manifest.json', { cities: [{ cityId: 'test', manifest: 'test/manifest.json' }] });
    put('data/cities/test/manifest.json', { places: { files: ['data/places/test.json'] },
      runtimeIntegration: { digitalPlaceIds: optedIn ? ['digital'] : [] } });
    put('data/places/test.json', [{ id: 'digital', cityId: 'test', coordStatus: 'invalid', physicalVisitDisabled }]);
    put('data/lesespor/manifest.json', { files: ['test/lesespor_test_kunst.json'] });
    put('data/lesespor/test/lesespor_test_kunst.json', {
      schema: 'history_go_lesespor_v1', city: 'test', category, rights_policy: {},
      items: [{ id: 'source', title: 'Source', relevance: 'Test', url: 'https://example.com/',
        access: 'open', source_quality: 'institutional', curation_status: 'approved', place_ids: [ref] }],
    });
    const result = spawnSync(process.execPath, [join(root, 'dist/tools/validate_lesespor.mjs')], { encoding: 'utf8' });
    assert.ifError(result.error);
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}

test('Lesespor accepts the same explicitly admitted digital place as PlaceOpen', () => {
  const r = validate();
  assert.equal(r.status, 0, r.output);
});

test('Lesespor still accepts the legacy global places index', () => {
  const r = validate({ ref: 'legacy' });
  assert.equal(r.status, 0, r.output);
});

test('Lesespor rejects unpublished city rows and physically unlocked opt-ins', () => {
  const unpublished = validate({ optedIn: false });
  assert.equal(unpublished.status, 1);
  assert.match(unpublished.output, /unknown place_id "digital"/);
  const unlocked = validate({ physicalVisitDisabled: false });
  assert.equal(unlocked.status, 1);
  assert.match(unlocked.output, /Cannot expose digital city place digital/);
});

test('Lesespor still enforces the category of the canonical file', () => {
  const r = validate({ ref: 'legacy', category: 'historie' });
  assert.equal(r.status, 1);
  assert.match(r.output, /must match filename category/);
});
