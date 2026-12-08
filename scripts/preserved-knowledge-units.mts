// Preserve canonical legacy claims independently of playable question IDs.
// This module never creates quiz rows, aliases, learning events or mastery.
import assert from 'node:assert/strict';

const text = value => typeof value === 'string' && value.trim().length > 0;
const array = value => Array.isArray(value);
const fields: Array<[string, string, RegExp]> = [
  ['units', 'knowledge_unit_id', /^ku_[a-z0-9_]+$/],
  ['concepts', 'concept_id', /^co_[a-z0-9_]+$/],
  ['terms', 'term_id', /^term_[a-z0-9_]+$/],
  ['stories', 'story_id', /^story_[a-z0-9_]+$/],
];

export function mergePreservedKnowledgeUnits(registries: Record<string, Map<string, any>>, snapshot: any) {
  assert.equal(snapshot?.schema, 'history_go_preserved_knowledge_units_v1');
  assert.equal(snapshot.version, 1);
  assert.equal(snapshot.status, 'preserved_legacy_knowledge_only_not_playable');
  assert.ok(text(snapshot.subject_id) && text(snapshot.target_id), 'Missing preservation owner');
  assert.match(snapshot.source_commit || '', /^[a-f0-9]{40}$/, 'Missing source commit');
  assert.ok(text(snapshot.source_registry) && text(snapshot.source_quiz_file), 'Missing source provenance');
  assert.ok(array(snapshot.source_quiz_ids) && snapshot.source_quiz_ids.length > 0);
  assert.ok(snapshot.source_quiz_ids.every(text), 'Invalid source quiz IDs');
  assert.equal(new Set(snapshot.source_quiz_ids).size, snapshot.source_quiz_ids.length);
  const ownerRefs = new Set(snapshot.source_quiz_ids);
  const indexed: Record<string, Map<string, any>> = {};
  const additions: Array<[string, string, any]> = [];
  const added = { units: 0, concepts: 0, terms: 0, stories: 0 };

  // Validate the whole input and all collisions before mutating any registry.
  for (const [name, key, pattern] of fields) {
    assert.ok(registries[name] instanceof Map, `Missing ${name} registry`);
    assert.ok(array(snapshot[name]), `Missing preserved ${name}`);
    indexed[name] = new Map();
    for (const row of snapshot[name]) {
      assert.ok(row && typeof row === 'object' && !array(row));
      assert.match(row[key] || '', pattern, `Invalid ${name} ID`);
      assert.equal(row.subject_id, snapshot.subject_id, `Wrong subject for ${row[key]}`);
      assert.ok(!indexed[name].has(row[key]), `Duplicate preserved ID: ${row[key]}`);
      indexed[name].set(row[key], row);
      const current = registries[name].get(row[key]);
      if (current) {
        assert.equal(current.subject_id, row.subject_id, `Knowledge subject collision: ${row[key]}`);
        const semanticKey = name === 'units' ? 'canonical_claim' : name === 'stories' ? 'title' : 'label';
        assert.ok(text(row[semanticKey]), `Missing preserved ${semanticKey}: ${row[key]}`);
        assert.equal(current[semanticKey], row[semanticKey], `Knowledge meaning collision: ${row[key]}`);
      } else additions.push([name, row[key], row]);
    }
  }
  assert.ok(snapshot.units.length > 0, 'Preservation snapshot has no units');
  for (const unit of snapshot.units) {
    assert.equal(unit.schema, 'history_go_knowledge_unit_v1');
    assert.equal(unit.version, 1);
    assert.ok(text(unit.canonical_claim) && text(unit.title) && text(unit.summary));
    assert.ok(array(unit.emne_ids) && array(unit.concept_ids) && array(unit.term_ids));
    assert.ok(array(unit.quiz_refs) && unit.quiz_refs.some(ref => ownerRefs.has(ref)), 'Missing legacy quiz ownership');
    assert.ok(array(unit.sources) && unit.sources.length > 0, 'Missing preserved sources');
    assert.ok(unit.sources.every(source => text(source.source_id) && text(source.source_type)
      && text(source.title) && text(source.claim_basis)), 'Malformed preserved source');
    assert.ok(array(unit.delivery_surfaces) && unit.delivery_surfaces.length > 0);
    for (const [name, refs] of [['concepts', unit.concept_ids], ['terms', unit.term_ids], ['stories', unit.story_ids || []]]) {
      assert.ok(array(refs));
      for (const id of refs) assert.ok(indexed[name].has(id), `Missing preserved ${name} dependency: ${id}`);
    }
  }
  for (const [name, id, row] of additions) {
    registries[name].set(id, structuredClone(row));
    added[name] += 1;
  }
  return added;
}
