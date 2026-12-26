import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const raw = readFileSync('js/ui/popup-utils.js', 'utf8');
const first = raw.indexOf('function getPlaceUnlockAnchors(');
const last = raw.indexOf('function fmtDist(', first);
assert.ok(first >= 0 && last > first);
const fixture = {
  id: 'criciuma_biblioteca_donatila_borba',
  physicalVisitDisabled: true,
  lat: -28.67855, lon: -49.37015, r: 90,
  anchors: [{id:'old',type:'entrance',lat:-28.67855,lon:-49.37015,r:90}]
};
const window = { TEST_MODE: true, getPos: () => ({lat:fixture.lat,lon:fixture.lon}), distMeters: () => 0 };
const runtime = vm.createContext({window});
vm.runInContext(raw.slice(first,last),runtime);
test('digital-only place cannot fall back to coordinates or explicit anchors, even in test mode', () => {
  assert.equal(window.getPlaceUnlockAnchors(fixture).length,0);
  assert.equal(window.getPlaceDistanceTargets(fixture).length,0);
  assert.equal(vm.runInContext('canUnlockPlaceNow',runtime)(fixture).ok,false);
});
test('normal places retain their verified GPS target and test behavior', () => {
  const allowed={...fixture,id:'other_place',physicalVisitDisabled:false,coordStatus:'verified'};
  assert.equal(window.getPlaceDistanceTargets(allowed).length,1);
  assert.equal(vm.runInContext('canUnlockPlaceNow',runtime)(allowed).ok,true);
});
