import test from 'node:test';
import assert from 'node:assert/strict';
import {audit} from '../scripts/verify-civication-ai-canonical-sources.mjs';
const r=audit();
test('all 32 proposed canonical source blobs remain intact',()=>{
 assert.equal(r.counts.places,32);
 assert.equal(r.counts.unchangedPlaces,32);
 assert.equal(r.counts.verifiedCoordinates,32);
 assert.ok(r.places.every(p=>p.availabilityVerified===false));
});
test('all 216 routines are accounted for without runtime activation',()=>{
 assert.deepEqual(r.counts,{candidates:108,roleBindings:69,held:39,places:32,unchangedPlaces:32,verifiedCoordinates:32,routines:216,withPlaces:188,withoutPlaces:28,authoredWalkPilot:10,confirmedActivities:0,activated:0});
 assert.ok(r.rows.every(q=>!q.canonicalActivityConfirmed&&!q.executionAllowed));
 assert.equal(new Set(r.rows.map(q=>q.routineId)).size,216);
});
test('the authored public walking pilot is separate from canonical activity approval',()=>{
 const p=r.rows.filter(q=>q.authoredWalkPilot);
 assert.equal(new Set(p.map(q=>q.candidateId)).size,10);
 assert.equal(p.filter(q=>q.placeOptions[0]==='st_hanshaugen_park').length,9);
 assert.equal(p.filter(q=>q.placeOptions[0]==='sognsvann').length,1);
 assert.equal(p.filter(q=>q.reviewReason==='duration_mismatch').length,9);
 assert.equal(p.filter(q=>q.reviewReason==='venue_type_not_matched').length,1);
 assert.ok(p.every(q=>!q.executionAllowed));
});
test('unresolved review reasons partition the routines',()=>{
 assert.deepEqual(r.blockedByReason,{duration_mismatch:37,no_exact_supported_activity_reviewed:150,venue_pending:28,venue_type_not_matched:1});
});
