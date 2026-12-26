import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const r = read('data/education/institution_registry_v1.json');
const c = read(r.sourceContracts.categories);
const ids = c.runtimeCategories;
const sorted = arr => [...arr].sort();
test('one institution per canonical subject across existing registries', () => {
  assert.equal(new Set(ids).size, ids.length);
  const sets = [c.fagSubjects, read(r.sourceContracts.badges).files.map(x=>x.split('/').pop().replace(/\.json$/, '')), Object.keys(read(r.sourceContracts.subjectManifest)), read(r.sourceContracts.fagverkPortal).categories.map(x=>x.id), read(r.sourceContracts.subjectStatus).subjects.map(x=>x.id), Object.keys(read(r.sourceContracts.fagverkRegistry).subjects), r.institutions.map(x=>x.subjectId), r.institutions.map(x=>x.id)];
  for (const list of sets) assert.deepEqual(sorted(list), sorted(ids));
});
test('flexible institution hierarchy and valid resource links', () => {
  const allIds = new Set(ids);
  for (const root of r.institutions) {
    assert.equal(root.id, root.subjectId);
    assert.ok(['university','academy','school'].includes(root.type));
    assert.ok(root.name.trim());
    for (const child of root.children) {
      assert.ok(!allIds.has(child.id));
      allIds.add(child.id);
      assert.ok(['academy','school'].includes(child.type));
      assert.ok(child.name.trim());
    }
  }
  const psych = r.institutions.find(x=>x.id==='psykologi');
  assert.equal(psych.name, 'Psykoakademiet');
  assert.equal(psych.type, 'academy');
  assert.deepEqual(psych.children, []);
  const sport = r.institutions.find(x=>x.id==='sport');
  assert.ok(sport.children.some(x=>x.id==='fotballskolen'));
  for (const resource of r.resourceCandidates) {
    const root = r.institutions.find(x=>x.id===resource.institutionId);
    assert.ok(root);
    if (resource.schoolId) assert.ok(root.children.some(x=>x.id===resource.schoolId));
    assert.equal(resource.status,'inventory_pending');
    assert.ok(resource.resources.length);
  }
});
test('proposal does not activate runtime or duplicate curriculum', () => {
  assert.equal(r.status,'proposal');
  assert.equal(r.policy.activation,'none');
  assert.equal(r.policy.curriculumOwner,'existing_fagverk');
  assert.equal(r.policy.credentials,'internal_learning_only');
  assert.equal(r.policy.externalProjectsRequireInventoryBeforeActivation,true);
  for (const path of Object.values(r.sourceContracts)) assert.ok(read(path));
});
