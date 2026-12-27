import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(read(path));
const source = read('js/education-practice-preview.js');
const registry = json('data/education/institution_registry_v1.json');
const assessment = json('data/education/education_assessment_contract_v1.json');

function node(tag) {
  return { tag, children: [], hidden: false, disabled: false, textContent: '',
    append(...x) { this.children.push(...x); }, appendChild(x) { this.children.push(x); },
    prepend(x) { this.children.unshift(x); }, replaceChildren() { this.children = []; },
    setAttribute() {}, addEventListener(type, callback) { this[type] = callback; } };
}
async function render(search) {
  const root = node('article'), handlers = {}, calls = [], requested = [];
  let init;
  const document = { readyState: 'loading', createElement: node, querySelector: () => root,
    addEventListener(type, callback) { init = callback; } };
  const window = { location: { search }, addEventListener(type, callback) { handlers[type] = callback; },
    QuizEngine: { async startSubjectPathway(...args) { calls.push(args); return true; } } };
  vm.runInNewContext(source, { window, document, URLSearchParams,
    fetch: async path => { requested.push(path); return { ok: true, json: async () => json(path) }; },
    localStorage: { getItem() { throw Error('No storage access permitted'); }, setItem() { throw Error('No storage write permitted'); } }
  });
  if (init) await init();
  const host = root.children[0];
  return { root, handlers, calls, requested, cards: host?.children[5].children,
    summary: host?.children[4].children[1], history: host?.children[4].children[3] };
}
function emit(h, call, correct, extra = {}) {
  h.handlers['hg:subjectPathwayPracticed']({ detail: { subjectId: call[0], setId: call[1],
    practiceAttempt: call[3], masteryRecorded: false, total: 5, correct, ...extra } });
}
test('all 19 institutions render exactly their registered pathways and ordinary mode stays untouched', async () => {
  let count = 0, empty = 0;
  for (const institution of registry.institutions) {
    const h = await render('?education=1&subject=' + institution.id);
    const expected = assessment.assessment.packages.filter(x => x.institutionId === institution.id).flatMap(row =>
      json(row.file).sets.map(set => [row.subjectId, set.set_id]));
    assert.equal(h.cards.length, expected.length);
    if (!expected.length) empty++;
    for (let i = 0; i < expected.length; i++) {
      await h.cards[i].children[3].click();
      assert.equal(JSON.stringify(h.calls[i].slice(0,3)), JSON.stringify([...expected[i], 'educationPracticeReview']));
      assert.equal(h.calls[i][3], i + 1);
      count++;
    }
  }
  assert.equal(count, 62);
  assert.equal(empty, 14);
  const ordinary = await render('?subject=musikk');
  assert.equal(ordinary.requested.length, 0);
  assert.equal(ordinary.root.children.length, 0);
});
test('session practice is correlated, repeatable and invalidated on account changes', async () => {
  for (const row of assessment.assessment.packages) {
    const h = await render('?education=1&subject=' + row.institutionId);
    const button = h.cards[0].children[3], result = h.cards[0].children[2];
    await button.click(); emit(h, h.calls[0], 3);
    assert.match(result.textContent, /Siste: 3\/5/);
    emit(h, h.calls[0], 5);
    assert.equal(h.history.children.length, 1);
    await button.click(); emit(h, h.calls[1], 5, { masteryRecorded: true });
    assert.equal(h.history.children.length, 1);
    emit(h, h.calls[1], 4);
    assert.match(result.textContent, /Beste: 4\/5/);
    assert.match(h.summary.textContent, /1 faktadeler bestått/);
    await button.click(); emit(h, h.calls[2], 2);
    assert.match(result.textContent, /Siste: 2\/5 · Beste: 4\/5/);
    await button.click(); const stale = h.calls[3];
    h.handlers['aha:auth-ready']({});
    assert.equal(h.history.children.length, 0);
    assert.equal(result.textContent, 'Ikke øvd på denne siden');
    await button.click(); emit(h, stale, 5);
    assert.equal(h.history.children.length, 0);
    emit(h, h.calls[4], 5);
    assert.equal(h.history.children.length, 1);
    h.handlers.pageshow({ persisted: true });
    assert.equal(h.history.children.length, 0);
  }
});
