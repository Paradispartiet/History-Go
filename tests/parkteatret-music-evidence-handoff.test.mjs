import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => JSON.parse(fs.readFileSync(p,'utf8'));
const f = read('data/places/production/parkteatret.json');
const h = read('reports/place-production/parkteatret-phase188-music-evidence-handoff-20261216.json');
const p = read('reports/place-production/parkteatret-phase186-music-profile-candidate-20261216.json');
const cards = [...p.music_profile.tracks,...p.music_profile.releases];
const ids = new Set(h.cards.flatMap(c=>c.proposedClaimIds));
const claims = new Map(f.claims.map(c=>[c.id,c]));
const candidates = new Map(h.cards.map(c=>[c.candidateId,c]));
test('32 music claims resolve to verified factuality evidence',()=>{
 assert.equal(ids.size,32);
 assert.equal(claims.size,f.claims.length);
 for(const id of ids){
  const c=claims.get(id);assert.ok(c,id);assert.equal(c.status,'verified',id);
  assert.match(c.sourceUrl,/^https:\/\//,id);assert.ok(c.claim.trim(),id);
 }
});
test('29 staged cards preserve unique identities and evidence',()=>{
 assert.equal(cards.length,29);assert.equal(candidates.size,29);
 assert.equal(new Set(cards.map(c=>c.id)).size,29);
 for(const c of cards){
  const row=candidates.get(c.candidateId);assert.ok(row,c.id);
  assert.equal(row.proposedId,c.id);assert.ok(row.proposedClaimIds.length,c.id);
  assert.ok(row.proposedClaimIds.every(id=>claims.has(id)),c.id);
 }
});
test('six reserve quizzes retain evidence and answer links',()=>{
 assert.equal(h.quizReserveLinks.length,6);
 assert.equal(new Set(h.quizReserveLinks.map(q=>q.candidateId)).size,6);
 for(const q of h.quizReserveLinks){
  assert.equal(q.options[q.correctIndex],q.answer,q.candidateId);
  assert.ok(ids.has(q.claimId),q.candidateId);assert.ok(q.linkedCards.length);
  for(const id of q.linkedCards) assert.ok(candidates.get(id)?.proposedClaimIds.includes(q.claimId),id);
 }
});
