import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const paths = ['data/quiz/manifest.json', 'data/knowledge/knowledge_units.generated.json', 'data/knowledge/knowledge_manifest.json'];
test('film Knowledge preview is read-only and preserves cross-subject owner', () => {
  const before = paths.map(p=>readFileSync(p));
  const run = spawnSync(process.execPath, ['dist/scripts/knowledge-canonical-data.mjs','--film-knowledge-preview'], {encoding:'utf8', maxBuffer:8*1024*1024});
  assert.equal(run.status,0,run.stderr);
  const result = JSON.parse(run.stdout);
  assert.equal(result.newIdentityPreviews,13);
  assert.equal(result.reuseReferences,1);
  assert.equal(result.reviewedLinks,52);
  assert.equal(result.registryWrites,0);
  assert.equal(result.quizManifestWrites,0);
  const ids=result.rows.filter(r=>r.previewKnowledgeUnitId).map(r=>r.previewKnowledgeUnitId);
  assert.equal(new Set(ids).size,13);
  assert.ok(ids.every(id=>/^ku_film_tv_[a-z0-9_]+$/.test(id)));
  const owner=result.rows.find(r=>r.existingKnowledgeUnitId);
  assert.equal(owner.ownerSubject,'litteratur');
  assert.equal(owner.existingKnowledgeUnitId,'ku_litteratur_fortelleren_er_den_tekst_025e0ab87f');
  assert.ok(result.rows.every(r=>r.canonicalWriteAllowed===false));
  paths.forEach((p,i)=>assert.deepEqual(readFileSync(p),before[i]));
});
test('film preview rejects combining read-only mode with writes',()=>{
  const run=spawnSync(process.execPath,['dist/scripts/knowledge-canonical-data.mjs','--film-knowledge-preview','--write'],{encoding:'utf8'});
  assert.notEqual(run.status,0);
  assert.match(run.stderr,/cannot be combined/);
});
