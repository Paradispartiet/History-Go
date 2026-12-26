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

test('normal canonical write/check never activates pending Film candidates', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { spawnSync } = await import('node:child_process');
  const root = mkdtempSync(path.join(tmpdir(), 'hg-film-nonactivation-'));
  const put = (file, data) => {
    const destination = path.join(root, file);
    mkdirSync(path.dirname(destination), {recursive: true});
    writeFileSync(destination, JSON.stringify(data) + '\n');
  };
  const read = file => readFileSync(path.join(root, file));
  const generator = fileURLToPath(new URL('../dist/scripts/knowledge-canonical-data.mjs', import.meta.url));
  const run = mode => {
    const result = spawnSync(process.execPath, [generator, mode], {cwd: root, encoding:'utf8'});
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return result.stdout;
  };
  try {
    const active = 'data/quiz/historie/minneparken_gamlebyen_sets.json';
    put('data/quiz/manifest.json', {files:[active]});
    put(active, {questions:[]});
    put('data/fag/fag_manifest.json', {});
    put('data/knowledge/knowledge_manifest.json', {});
    put('data/knowledge/preserved_quiz_sources/grini_fangeleir_legacy_1x3.json', {
      status:'preserved_legacy_knowledge_only_not_playable', source_quiz_file:'fixture', questions:[]
    });
    const preserved = {
      schema:'history_go_knowledge_unit_v1', version:1, subject_id:'historie',
      knowledge_unit_id:'ku_existing_fixture', canonical_claim:'Existing preserved fixture claim',
      title:'Existing fixture', summary:'Existing fixture explanation', emne_ids:[], concept_ids:[],
      term_ids:[], quiz_refs:['q_fixture'], sources:[{
        source_id:'fixture_source', source_type:'fixture', title:'Fixture source', claim_basis:'Fixture claim'
      }], delivery_surfaces:['knowledge_page']
    };
    put('data/knowledge/preserved_units/tigeren_legacy_v1.json', {
      schema:'history_go_preserved_knowledge_units_v1', version:1,
      status:'preserved_legacy_knowledge_only_not_playable', subject_id:'historie',
      target_id:'fixture', source_commit:'0'.repeat(40), source_registry:'fixture',
      source_quiz_file:'fixture', source_quiz_ids:['q_fixture'], units:[preserved],
      concepts:[], terms:[], stories:[]
    });
    const sourcePath = 'data/education/film_academy_knowledge_source_v1.json';
    put(sourcePath, {...candidate, canonicalWriteAllowed:false});
    const originalCandidate = read(sourcePath);
    const originalManifest = read('data/quiz/manifest.json');
    assert.match(run('--write'), /0 questions, 1 units/);
    const paths = [
      'data/knowledge/knowledge_units.generated.json', 'data/knowledge/concepts.generated.json',
      'data/knowledge/terms.generated.json', 'data/knowledge/stories.generated.json',
      'reports/knowledge-id-backfill.json'
    ];
    const before = paths.map(read);
    assert.deepEqual(JSON.parse(before[0]).units, [preserved]);
    assert.deepEqual(JSON.parse(before[1]).concepts, []);
    assert.deepEqual(JSON.parse(before[2]).terms, []);
    assert.equal(JSON.parse(before[4]).canonical_units, 1);
    assert.deepEqual(read(sourcePath), originalCandidate);
    assert.deepEqual(read('data/quiz/manifest.json'), originalManifest);
    assert.match(run('--check'), /0 questions, 1 units/);
    paths.forEach((file,i) => assert.deepEqual(read(file),before[i]));
    // Pending editorial input may be absent or invalid. Neither case can
    // break unrelated canonical generation or mutate the active registry.
    rmSync(path.join(root,sourcePath));
    run('--check');
    put(sourcePath, {schema:'unreviewed_fixture',activation:'none'});
    run('--check');
    paths.forEach((file,i) => assert.deepEqual(read(file),before[i]));

    // Explicit approval and exact manifest scope are both required.
    const filmPrefix = 'subjects/film_tv/';
    const filmScope = {
      knowledge_units: filmPrefix+'knowledge_units.generated.json',
      concepts: filmPrefix+'concepts.generated.json',
      terms: filmPrefix+'terms.generated.json',
      stories: filmPrefix+'stories.generated.json',
      knowledge_unit_ids: candidate.units.map(row=>row.knowledge_unit_id)
    };
    put(sourcePath, {...candidate, registration_status:'approved_knowledge_only'});
    put('data/knowledge/knowledge_manifest.json', {runtime:{subjectCanonicalRegistries:{film_tv:filmScope}}});
    assert.match(run('--write'), /0 questions, 14 units/);
    const filmFile = 'data/knowledge/'+filmScope.knowledge_units;
    const filmUnits = JSON.parse(read(filmFile)).units;
    assert.deepEqual(filmUnits, [...candidate.units].sort((a,b)=>a.knowledge_unit_id.localeCompare(b.knowledge_unit_id,'en')));
    assert.deepEqual(JSON.parse(read(paths[0])).units,[preserved]);
    assert.equal(JSON.parse(read(paths[1])).concepts.length,13);
    assert.equal(JSON.parse(read(paths[2])).terms.length,13);
    assert.equal(JSON.parse(read(paths[4])).canonical_units,14);
    const registered = [...paths,filmFile].map(read);
    assert.match(run('--check'), /0 questions, 14 units/);
    [...paths,filmFile].forEach((file,i)=>assert.deepEqual(read(file),registered[i]));
    assert.deepEqual(read('data/quiz/manifest.json'),originalManifest);

    put(sourcePath, {...candidate, registration_status:'pending'});
    const rejected = spawnSync(process.execPath,[generator,'--write'],{cwd:root,encoding:'utf8'});
    assert.notEqual(rejected.status,0);
    assert.match(rejected.stderr,/not approved/);
    [...paths,filmFile].forEach((file,i)=>assert.deepEqual(read(file),registered[i]));
  } finally {
    rmSync(root,{recursive:true,force:true});
  }
});
