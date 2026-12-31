import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const manifest = JSON.parse(fs.readFileSync('data/cities/criciuma/manifest.json', 'utf8'));
const directory = manifest.coordinateEvidence.directory;
const canonicalFiles = manifest.places.files;
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

test('Criciúma city manifest has exactly one evidence record for each canonical place', () => {
  assert.equal(canonicalFiles.length, manifest.places.count);
  assert.equal(manifest.coordinateEvidence.count, manifest.places.count);
  const ids = new Map();
  for (const file of canonicalFiles) {
    const place = readJson(file);
    assert.ok(place.id, file);
    assert.ok(!ids.has(place.id), 'Duplicate canonical ID: ' + place.id);
    ids.set(place.id, { file, place });
  }
  const entries = fs.readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.json'));
  const found = new Map();
  const problems = [];
  for (const entry of entries) {
    const file = path.join(directory, entry.name);
    const evidence = readJson(file);
    const id = evidence.placeId;
    if (!ids.has(id)) problems.push('Unknown canonical ID: ' + entry.name);
    if (found.has(id)) problems.push('Duplicate evidence ID: ' + id);
    if (entry.name !== id + '.json') problems.push('Wrong evidence filename: ' + entry.name);
    const canonical = ids.get(id);
    if (evidence.placeFile !== canonical?.file) problems.push('Wrong canonical path: ' + entry.name);
    if (canonical) {
      const place = canonical.place;
      const snapshot = {
        lat: place.lat ?? null, lon: place.lon ?? null, r: place.r ?? null,
        coordStatus: place.coordStatus ?? '', coordSource: place.coordSource ?? '',
        coordType: place.coordType ?? '', coordNote: place.coordNote ?? '',
      };
      if (JSON.stringify(evidence.currentCoordinate) !== JSON.stringify(snapshot)) {
        problems.push('Stale coordinate snapshot: ' + entry.name);
      }
      if ('physicalVisitDisabled' in evidence && evidence.physicalVisitDisabled !== (place.physicalVisitDisabled ?? null)) {
        problems.push('Stale physical visit status: ' + entry.name);
      }
    }
    found.set(id, file);
  }
  for (const id of ids.keys()) {
    if (!found.has(id)) problems.push('Missing evidence: ' + id);
  }
  if (entries.length !== manifest.coordinateEvidence.count) {
    problems.push('Physical evidence count: ' + entries.length + ' / ' + manifest.coordinateEvidence.count);
  }
  assert.deepEqual(problems, []);
});

test('Criciúma manifest coordinate summary reflects all canonical places, including closed scope', () => {
  const verifiedStatuses = new Set(['verified', 'verified_geometry']);
  const unresolvedStatuses = new Set(['invalid', 'needs_source']);
  let verified = 0;
  let needsSource = 0;
  for (const file of canonicalFiles) {
    const place = readJson(file);
    if (verifiedStatuses.has(place.coordStatus)) verified++;
    else if (unresolvedStatuses.has(place.coordStatus)) needsSource++;
    else assert.fail('Unclassified coordinate status: ' + place.id + ' / ' + place.coordStatus);
  }
  assert.equal(verified + needsSource, manifest.places.count);
  assert.deepEqual(manifest.coordinateStatus, { needsSource, verified },
    'The aggregate must include the actual status of every canonical leaf, not just open places');
});

test('Criciúma manifest category summary uses actual canonical categories', () => {
  const byCategory = {};
  for (const file of canonicalFiles) {
    const place = readJson(file);
    assert.equal(typeof place.category, 'string', place.id);
    byCategory[place.category] = (byCategory[place.category] ?? 0) + 1;
  }
  assert.deepEqual(manifest.places.byCategory, byCategory,
    'A normalized canonical category must not remain counted under its old alias');
});
