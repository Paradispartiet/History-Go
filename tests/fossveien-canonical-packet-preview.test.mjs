import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validatePacket} from '../scripts/validate-place-description-production-v4_2.mjs';
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
test('Fossveien pending packet validates without false readiness',()=>{
 const packet=load('reports/place-production/fossveien-canonical-packet-preview-20261205.json'),place=load('data/places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json');
 assert.equal(packet.status,'needs_research');
 assert.deepEqual(validatePacket({packet,place,now:new Date('2026-12-05T10:30:00Z')}).issues,[]);
});
