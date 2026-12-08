import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mergePreservedKnowledgeUnits } from '../dist/scripts/preserved-knowledge-units.mjs';

const load = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const snapshotPath = 'data/knowledge/preserved_units/tigeren_legacy_v1.json';
const snapshot = load(snapshotPath);
const candidate = load('reports/quiz-production/tigeren-45-question-candidate.json');
const sourceText = file => fs.readFileSync(file, 'utf8');
const empty = () => Object.fromEntries(['units', 'concepts', 'terms', 'stories'].map(key => [key, new Map()]));

test('all 57 preserved claims and 25 concepts match the verified original record fingerprints', () => {
  // Verified against the original global registries at the recorded commit.
  // Keep the test independent of checkout depth and later registry enrichment.
  const fingerprint = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  assert.equal(snapshot.source_commit, '0f1e046ac8b591eb998d4bcad98ad50e3bf2017c');
  assert.equal(snapshot.units.length, 57);
  assert.equal(snapshot.concepts.length, 25);
  assert.equal(fingerprint(snapshot.units), 'f62ee343485586351c8b572c08766d81160b88b1213b5692c07f546344b748ca');
  assert.equal(fingerprint(snapshot.concepts), 'b5e67f8aa139546a0283916f23bd29b0f50ddc08b3fa6550721ee14c632bf4b2');
});

test('reused quiz IDs retain old meanings alongside 33 new claims without aliasing', () => {
  const registries = empty();
  const staged = load('reports/quiz-production/tigeren-knowledge-migration-20261204.json');
  for (const unit of staged.proposed_units) registries.units.set(unit.knowledge_unit_id, structuredClone(unit));
  const oldRefs = new Set(snapshot.source_quiz_ids);
  const questions = candidate.sets.flatMap(set => set.questions);
  assert.equal(questions.length, 45);
  assert.ok(questions.every(question => oldRefs.has(question.quiz_id)));
  mergePreservedKnowledgeUnits(registries, snapshot);
  assert.equal(registries.units.size, 90);
  for (const row of snapshot.units) assert.equal(registries.units.get(row.knowledge_unit_id).canonical_claim, row.canonical_claim);
  assert.deepEqual(mergePreservedKnowledgeUnits(registries, snapshot), { units: 0, concepts: 0, terms: 0, stories: 0 });
  assert.equal(snapshot.questions, undefined, 'Preservation must not contain gameplay rows');
  assert.deepEqual(staged.migration_policy.automatic_old_new_aliases, []);
});

test('a changed claim under an old Knowledge ID rejects the entire merge atomically', () => {
  const registries = empty();
  const last = snapshot.units.at(-1);
  registries.units.set(last.knowledge_unit_id, { ...last, canonical_claim: 'A different claim under the old ID.' });
  const before = structuredClone(registries);
  assert.throws(() => mergePreservedKnowledgeUnits(registries, snapshot), /meaning collision/);
  assert.deepEqual(registries, before);
});

test('malformed provenance, owner, duplicate IDs and missing dependencies fail before any writes', () => {
  const mutations = [
    value => { value.source_commit = ''; },
    value => { value.units[0].subject_id = 'historie'; },
    value => { value.units.push(structuredClone(value.units[0])); },
    value => { value.concepts = []; },
    value => { value.units[0].quiz_refs = ['unrelated_question']; },
  ];
  for (const mutate of mutations) {
    const registries = empty();
    const invalid = structuredClone(snapshot);
    mutate(invalid);
    assert.throws(() => mergePreservedKnowledgeUnits(registries, invalid));
    for (const map of Object.values(registries)) assert.equal(map.size, 0);
  }
});

test('actual register builder retains both generations and replays without drift in an isolated fixture', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'tigeren-preservation-'));
  const write = (relative, text) => {
    const destination = path.join(temporary, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, typeof text === 'string' ? text : JSON.stringify(text, null, 2) + '\n');
  };
  const run = (...args) => {
    const result = spawnSync(process.execPath, [path.join(temporary, 'scripts/knowledge-canonical-data.mjs'), ...args], { cwd: temporary, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  };
  try {
    for (const file of ['knowledge-canonical-data.mjs', 'preserved-knowledge-units.mjs']) write('scripts/' + file, fs.readFileSync('dist/scripts/' + file, 'utf8'));
    write(snapshotPath, fs.readFileSync(snapshotPath, 'utf8'));
    const quiz = snapshot.source_quiz_file;
    const staged = 'data/quiz/historie/minneparken_gamlebyen_sets.json';
    write(quiz, candidate);
    // Use the real existing retired-question and unpublished Knowledge sources too.
    write(staged, sourceText(staged));
    write('data/knowledge/preserved_quiz_sources/grini_fangeleir_legacy_1x3.json', sourceText('data/knowledge/preserved_quiz_sources/grini_fangeleir_legacy_1x3.json'));
    write('data/quiz/manifest.json', { files: [quiz], sets: [{ targetId: 'tigeren', file: quiz }] });
    write('data/fag/fag_manifest.json', {});
    write('data/knowledge/knowledge_manifest.json', { runtime: { subjectCanonicalRegistries: {} } });
    run('--write');
    const registry = load(path.join(temporary, 'data/knowledge/knowledge_units.generated.json'));
    const units = new Map(registry.units.map(unit => [unit.knowledge_unit_id, unit]));
    const retired = load('data/knowledge/preserved_quiz_sources/grini_fangeleir_legacy_1x3.json');
    for (const question of retired.questions) for (const id of question.knowledge_unit_ids) assert.ok(units.has(id), `Retired owner lost: ${id}`);
    const unpublished = load(staged);
    for (const set of unpublished.sets) for (const question of set.questions) assert.ok(units.has(question.primary_knowledge_unit_id), `Unpublished Knowledge owner lost: ${question.quiz_id}`);
    for (const unit of snapshot.units) assert.equal(units.get(unit.knowledge_unit_id)?.canonical_claim, unit.canonical_claim);
    for (const question of candidate.sets.flatMap(set => set.questions)) {
      assert.equal(units.get(question.primary_knowledge_unit_id)?.canonical_claim, question.canonical_claim);
      assert.ok(units.get(question.primary_knowledge_unit_id).quiz_refs.includes(question.quiz_id));
    }
    const rebuilt = load(path.join(temporary, quiz));
    assert.deepEqual(rebuilt.sets.flatMap(set => set.questions.map(q => [q.id, q.quiz_id])), candidate.sets.flatMap(set => set.questions.map(q => [q.id, q.quiz_id])));
    assert.deepEqual(load(path.join(temporary, 'data/quiz/manifest.json')), { files: [quiz], sets: [{ targetId: 'tigeren', file: quiz }] });
    run('--check');
    const registryPath = path.join(temporary, 'data/knowledge/knowledge_units.generated.json');
    const beforeRegistry = fs.readFileSync(registryPath, 'utf8');
    const invalid = structuredClone(rebuilt);
    invalid.sets[0].questions[0].canonical_claim = 'A changed meaning must never inherit the original unit ID.';
    write(quiz, invalid);
    const beforeQuiz = fs.readFileSync(path.join(temporary, quiz), 'utf8');
    const rejected = spawnSync(process.execPath, [path.join(temporary, 'scripts/knowledge-canonical-data.mjs'), '--write'], { cwd: temporary, encoding: 'utf8' });
    assert.equal(rejected.status, 1);
    assert.match(rejected.stderr, /meaning collision/);
    assert.equal(fs.readFileSync(registryPath, 'utf8'), beforeRegistry);
    assert.equal(fs.readFileSync(path.join(temporary, quiz), 'utf8'), beforeQuiz);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

test('staged QuizCard mirrors ten actual source questions and replaces only the existing card', () => {
  const staged = load('reports/quiz-production/tigeren-quizcard-staged.json');
  const main = load('reports/quiz-production/tigeren-main-42-staged.json');
  const legacy = load('reports/quiz-production/tigeren-quizcard-legacy-20261204.json');
  const collection = load(staged.intended_operation.file);
  const byId = new Map(main.sets.flatMap(set => set.questions).map(q => [q.id, q]));
  const proposed = new Map(load('reports/quiz-production/tigeren-knowledge-migration-20261204.json').proposed_units.map(u => [u.knowledge_unit_id, u]));
  assert.equal(staged.production_status, 'not_active_staged_replacement');
  assert.equal(staged.cards.length, 1);
  const card = staged.cards[0];
  assert.equal(card.card_id, legacy.card.card_id);
  assert.equal(card.questions.length, 10);
  assert.equal(new Set(card.questions.map(q => q.sourceQuestionId)).size, 10);
  for (const [index, question] of card.questions.entries()) {
    const source = byId.get(question.sourceQuestionId);
    assert.ok(source);
    for (const key of ['id', 'quiz_id', 'question', 'options', 'answer', 'answerIndex',
      'canonical_claim', 'knowledge_payload', 'primary_knowledge_unit_id', 'knowledge_unit_ids',
      'source', 'source_urls', 'claim_id', 'claim_basis', 'feedback_basis']) assert.deepEqual(question[key], source[key]);
    assert.equal(question.number, index + 1);
    assert.equal(question.sourceQuizId, source.quiz_id);
    assert.ok(proposed.has(question.primary_knowledge_unit_id));
    assert.deepEqual(card.answerKey[index], { number: index + 1, answer: source.answer });
  }
  assert.equal(collection.cards.filter(c => c.card_id === card.card_id).length, 1);
  const applied = collection.cards.map(c => c.card_id === card.card_id ? card : c);
  assert.deepEqual(applied.filter(c => c.card_id !== card.card_id), collection.cards.filter(c => c.card_id !== card.card_id));
  assert.equal(staged.intended_operation.register_new_collection, false);
});
