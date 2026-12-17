import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(read(path));
const manifest = json('data/quiz/manifest.json');
const engine = read('js/quizzes.js');
const start = engine.indexOf('QuizEngine.startSubjectPathway =');
const end = engine.indexOf('  QuizEngine.start = async function', start);
assert.ok(start >= 0 && end > start);
const code = engine.slice(start, end);

function element(tag) {
  return { tag, children: [], hidden: true, appendChild(x) { this.children.push(x); },
    append(...x) { this.children.push(...x); }, replaceChildren() { this.children = []; },
    setAttribute() {}, scrollIntoView() {} };
}
function harness(pack, manifestData = manifest) {
  const root = element('main');
  const QuizEngine = {};
  const captures = [], events = [], errors = [];
  let launch, summary;
  vm.runInNewContext(code, {
    QuizEngine, s: x => String(x ?? '').trim(), QUIZ_MANIFEST_PATH: 'manifest',
    fetchJson: async path => path === 'manifest' ? manifestData : pack,
    document: { getElementById: id => id === 'fagverkMain' ? root : null, createElement: element, body: root },
    openQuiz() {}, runQuizFlow: opts => { launch = opts; },
    window: { HGKnowledgeV2: { captureQuizKnowledgeClaims: q => captures.push(q.id) }, dispatchEvent: e => events.push(e) },
    dwarn() {}, API: { showToast: message => errors.push(message) },
    closeQuiz() {}, setTimeout: fn => fn(), openQuizSummary: value => { summary = value; },
    CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts.detail; } }
  });
  return { QuizEngine, root, captures, events, errors, get launch() { return launch; }, get summary() { return summary; } };
}
const active = manifest.subjectPackages.filter(x => x.status === 'active' && x.packageKind === 'subject_pathway');

test('all 62 manifest-active sets launch and review in the isolated real entry point', async () => {
  let launches = 0, reviewArticles = 0, captured = 0;
  for (const row of active) {
    const pack = json(row.file);
    for (const set of pack.sets) {
      const h = harness(pack);
      assert.equal(await h.QuizEngine.startSubjectPathway(row.subjectId, set.set_id), true);
      assert.equal(h.launch.captureCanonicalOnly, true);
      assert.equal(h.launch.questions.length, 5);
      h.launch.onEnd(4, 5, { answers: [{correct:true},{correct:true},{correct:true},{correct:true},{correct:false}] });
      const review = h.root.children[0];
      assert.equal(review.hidden, false);
      assert.equal(review.children.filter(x => x.tag === 'article').length, 5);
      assert.match(h.summary.meta, /full mestring er ikke registrert/);
      assert.equal(h.captures.length, 4);
      assert.equal(h.events.length, 1);
      assert.equal(h.events[0].type, 'hg:subjectPathwayPracticed');
      assert.equal(h.events[0].detail.masteryRecorded, false);
      const walk = x => {
        if (x && typeof x === 'object') {
          if (x.tag === 'a') assert.match(x.href, /^https?:\/\//i);
          (x.children || []).forEach(walk);
        }
      };
      walk(review);
      launches++;
      reviewArticles += 5;
      captured += h.captures.length;
    }
  }
  assert.equal(launches, 62);
  assert.equal(reviewArticles, 310);
  assert.equal(captured, 248);
});

test('unregistered, inactive, malformed and mismatched subject packages fail closed', async () => {
  const row = active[0], pack = json(row.file);
  const badStage = JSON.parse(JSON.stringify(pack));
  badStage.sets[0].questions[0].pathway_stage = 'unknown';
  const cases = [
    [pack, { ...manifest, subjectPackages: [] }, row.subjectId],
    [pack, { ...manifest, subjectPackages: [{ ...row, status: 'inactive' }] }, row.subjectId],
    [{ ...pack, status: 'draft' }, manifest, row.subjectId],
    [{ ...pack, subject_id: 'wrong' }, manifest, row.subjectId],
    [badStage, manifest, row.subjectId],
    [pack, manifest, 'unknown']
  ];
  for (const [value, data, subject] of cases) {
    const h = harness(value, data);
    assert.equal(await h.QuizEngine.startSubjectPathway(subject, pack.sets[0].set_id), false);
    assert.equal(h.launch, undefined);
    assert.equal(h.events.length, 0);
    assert.equal(h.captures.length, 0);
    assert.equal(h.errors.length, 1);
  }
});
