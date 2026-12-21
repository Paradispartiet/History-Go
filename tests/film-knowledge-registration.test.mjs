import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeFilmRegistration } from '../dist/scripts/film-knowledge-registration.mjs';

const normalize = value => String(value).toLowerCase();
const makeRows = () => ({units: [], concepts: [], terms: []});
const candidate = {
  schema: 'history_go_film_knowledge_registration_candidate_v1',
  activation: 'none',
  ...makeRows(),
};
for (let i = 0; i < 13; i++) {
  candidate.concepts.push({concept_id: 'co_'+i, subject_id: 'film_tv', label: 'concept '+i});
  candidate.terms.push({term_id: 'term_'+i, subject_id: 'film_tv', label: 'term '+i});
  candidate.units.push({knowledge_unit_id: 'ku_'+i, subject_id: 'film_tv', canonical_claim: 'claim '+i,
    concept_ids: ['co_'+i], term_ids: ['term_'+i], delivery_surfaces: ['knowledge_page']});
}

test('preserves owner records and an exact rerun adds nothing', () => {
  const base = makeRows();
  base.units.push({knowledge_unit_id:'ku_previous', canonical_claim:'prior', subject_id:'film_tv'});
  const supplemental = makeRows();
  supplemental.units.push({knowledge_unit_id:'ku_owner', canonical_claim:'owner', subject_id:'litteratur'});
  const original = structuredClone({base, supplemental});
  const first = mergeFilmRegistration(base, supplemental, candidate, normalize);
  assert.deepEqual(first.registrations, {units:13, concepts:13, terms:13});
  assert.deepEqual(first.registries.units.find(row => row.knowledge_unit_id === 'ku_previous'), base.units[0]);
  assert.deepEqual({base, supplemental}, original);
  const second = mergeFilmRegistration(first.registries, supplemental, candidate, normalize);
  assert.deepEqual(second.registrations, {units:0, concepts:0, terms:0});
  assert.deepEqual(second.registries, first.registries);
});

test('rejects conflicting IDs and matching claims under different IDs', () => {
  const base = makeRows();
  base.units.push({...candidate.units[0], canonical_claim:'changed'});
  assert.throws(() => mergeFilmRegistration(base, makeRows(), candidate, normalize), /identity conflict/);
  base.units[0] = {...candidate.units[0], knowledge_unit_id:'ku_different'};
  assert.throws(() => mergeFilmRegistration(base, makeRows(), candidate, normalize), /content conflict/);
});

test('rejects a candidate that introduces quiz delivery or unresolved references', () => {
  const altered = structuredClone(candidate);
  altered.units[0].quiz_refs = [];
  assert.throws(() => mergeFilmRegistration(makeRows(), makeRows(), altered, normalize), /delivery or reference/);
  delete altered.units[0].quiz_refs;
  altered.units[0].term_ids = ['term_unresolved'];
  assert.throws(() => mergeFilmRegistration(makeRows(), makeRows(), altered, normalize), /delivery or reference/);
});
