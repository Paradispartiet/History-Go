import fs from 'node:fs';
import assert from 'node:assert/strict';
const allowed = new Set([
'data/places/places_index.json',
'data/epoker/epoke-place-index.json',
'data/runtime/people-all/part-007.json',
'data/runtime/people-all/part-008.json',
'data/runtime/place-open/nordic_black_theatre_cafeteatret.json',
'data/runtime/place-open/parkteatret.json'
]);
for (const file of fs.readFileSync('/tmp/parkteatret-generated-paths','utf8').trim().split('\n').filter(Boolean)) assert.ok(allowed.has(file),'Unexpected generated change: '+file);
const p = JSON.parse(fs.readFileSync('data/runtime/place-open/parkteatret.json','utf8'));
assert.equal(p.place.id,'parkteatret');
assert.equal(p.place.music_profile,undefined,'Music must remain inactive until reviewed');

