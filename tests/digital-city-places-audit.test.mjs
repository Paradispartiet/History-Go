import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDigitalCityPlaces } from '../scripts/lib/digital-city-places.mjs';

const venue = { id: 'city_archive', cityId: 'city', physicalVisitDisabled: true, coordStatus: 'invalid' };
const city = 'data/cities/city/manifest.json';
const archive = 'data/places/city/archive.json';
const other = 'data/places/city/other.json';

function readFixture({ rows = [venue], digitalPlaceIds = [venue.id] } = {}) {
  const records = new Map([
    ['data/cities/manifest.json', { cities: [{ cityId: 'city', manifest: 'city/manifest.json' }] }],
    [city, { runtimeIntegration: { digitalPlaceIds }, places: { files: [archive, other] } }],
    [archive, { places: rows }],
    [other, { id: 'city_private_candidate', cityId: 'city' }],
  ]);
  return loadDigitalCityPlaces({ exists: (file) => records.has(file), readJson: (file) => records.get(file) });
}

test('audit and build share the canonical owner and omit unselected places', () => {
  assert.deepEqual(readFixture().places, [{ ...venue, sourceFile: 'places/city/archive.json' }]);
});

test('invalid owner, active physical access, missing id and duplicate id fail closed', () => {
  for (const invalid of [
    { ...venue, cityId: 'wrong' },
    { ...venue, physicalVisitDisabled: false },
    { ...venue, coordStatus: 'verified' },
  ]) assert.throws(() => readFixture({ rows: [invalid] }), /check identity and disabled physical access/);
  assert.throws(() => readFixture({ rows: [] }), /place list incomplete/);
  assert.throws(() => readFixture({ rows: [venue, venue] }), /check identity and disabled physical access/);
});
