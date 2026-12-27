import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(read(path));
const contract = json('data/education/education_assessment_contract_v1.json');
const { policy, assessment } = contract;
test('assessment contract remains non-activating and separates practice from credentials', () => {
  assert.equal(contract.activation, 'none');
  assert.equal(policy.certificationEnabled, false);
  assert.equal(policy.newProgressStorage, false);
  assert.equal(policy.meritPointsAreCredentialEvidence, false);
  assert.equal(policy.practiceEventGrantsMastery, false);
  assert.equal(policy.placeUnlockRulesUnchanged, true);
  assert.equal(policy.noAutomaticAward, true);
  assert.deepEqual(contract.proposedLevels.map(x => x.prerequisites), [[], ['foundation'], ['applied']]);
  assert.ok(contract.proposedLevels[2].requiredEvidence.includes('reviewed_capstone'));
});
test('all active subject packages are indexed with their real parent and stable set IDs', () => {
  const manifest = json(contract.source.quizManifest);
  const active = manifest.subjectPackages.filter(x => x.status === 'active' && x.packageKind === 'subject_pathway');
  assert.equal(assessment.packages.length, active.length);
  const allIds = new Set();
  const allSets = new Set();
  for (const entry of active) {
    const row = assessment.packages.find(x => x.subjectId === entry.subjectId);
    assert.ok(row);
    assert.equal(row.institutionId, entry.parentSubjectId ?? entry.subjectId);
    assert.equal(row.file, entry.file);
    assert.equal(row.certificationEnabled, false);
    const pack = json(entry.file);
    assert.equal(pack.status, row.packageStatus);
    assert.equal(pack.subject_id, row.subjectId);
    assert.equal(pack.sets.length, row.sets.length);
    for (const set of pack.sets) {
      assert.ok(!allSets.has(set.set_id));
      allSets.add(set.set_id);
      const indexed = row.sets.find(x => x.id === set.set_id);
      assert.ok(indexed);
      assert.equal(indexed.targetId, set.targetId);
      assert.deepEqual(indexed.questionIds, set.questions.map(x => x.id));
      assert.deepEqual(set.sequence, assessment.requiredStages);
      assert.equal(set.questions.length, assessment.questionsPerSet);
      assert.equal(set.completion_rule.minimum_correct, assessment.minimumCorrect);
      assert.deepEqual(set.completion_rule.explanation_required_for_stages, assessment.explanationRequiredForStages);
      assert.equal(set.completion_rule.source_trace_required_for_mastery, true);
      for (const [i, question] of set.questions.entries()) {
        assert.ok(!allIds.has(question.id));
        allIds.add(question.id);
        assert.equal(question.pathway_stage, assessment.requiredStages[i]);
        assert.equal(question.answer, question.options[question.answerIndex]);
        assert.equal(new Set(question.options).size, question.options.length);
        assert.equal(question.knowledge_link_status, 'linked');
      }
    }
  }
  assert.equal(allSets.size, 62);
  assert.equal(allIds.size, 310);
});
test('manifest-active canonical packages pass the status gate without granting mastery', () => {
  const engine = read(contract.source.engine);
  assert.ok(engine.includes('!["pilot_active", "canonical"].includes(packageData?.status)'));
  assert.ok(engine.includes('item?.status === "active"'));
  assert.ok(engine.includes('masteryRecorded: false'));
  assert.ok(engine.includes('if (finished || captureCanonicalOnly) return;'));
  assert.ok(engine.includes('!captureCanonicalOnly && window.HGUnlocks'));
  assert.ok(engine.includes('!captureCanonicalOnly && window.HGNatureUnlocks'));
  assert.equal(assessment.packages.filter(x => !x.currentEngineStatusGatePass).length, 0);
  assert.equal(assessment.packages.reduce((n,x) => n + x.questionCount, 0), 310);
});
