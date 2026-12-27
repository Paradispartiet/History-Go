import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(read(path));
const registryPath = 'data/education/institution_registry_v1.json';
const previewPath = 'data/education/education_portal_preview_v1.json';
const assessmentPath = 'data/education/education_assessment_contract_v1.json';
const registry = json(registryPath);
const preview = json(previewPath);
const portal = json('data/fagverk/fagverk_portal.json');
const contract = json('data/categories/category_contract.json');
const sorted = xs => [...xs].sort();

test('inventory preview refers to every canonical subject, existing routes and distinct existing inventory files', () => {
  assert.equal(preview.status, 'preview_only');
  assert.equal(preview.mode.activation, 'explicit_query_only');
  assert.equal(preview.policy.certificationEnabled, false);
  assert.equal(preview.policy.externalResourceLinksEnabled, false);
  assert.equal(preview.policy.newProgressStorage, false);
  assert.equal(registry.institutions.length, 19);
  assert.deepEqual(sorted(preview.institutions.map(x => x.institutionId)), sorted(contract.fagSubjects));
  assert.equal(new Set(preview.institutions.map(x => x.inventoryFile)).size, 19);
  for (const row of preview.institutions) {
    assert.ok(json(row.inventoryFile));
    assert.equal(portal.categories.find(x => x.id === row.institutionId).subjectPage, 'fagverk.html?subject=' + row.institutionId);
  }
  assert.equal(preview.institutions.find(x => x.institutionId === 'sport').scope, 'football_school_only');
});

async function render(search, overrides = {}) {
  const element = () => ({ hidden: true, textContent: '', innerHTML: '', style: {}, children: [], appendChild(x) { this.children.push(x); }, querySelectorAll() { return []; } });
  const nodes = new Map();
  const node = id => { if (!nodes.has(id)) nodes.set(id, element()); return nodes.get(id); };
  const hero = node('hero');
  hero.querySelector = name => node('hero:' + name);
  let start;
  const document = {
    readyState: 'loading', title: 'Fagverket – History Go',
    getElementById: node,
    querySelector: selector => selector === '.fagverk-portal-hero' ? hero : node(selector),
    createElement: element,
    addEventListener(name, callback) { assert.equal(name, 'DOMContentLoaded'); start = callback; }
  };
  const requested = [];
  const fetch = async path => {
    requested.push(path);
    if (Object.hasOwn(overrides, path)) {
      const value = overrides[path];
      return { ok: value !== null, status: value === null ? 404 : 200, json: async () => value };
    }
    return { ok: true, json: async () => json(path) };
  };
  const localStorage = { getItem: () => '{}', setItem: () => { throw Error('Unexpected storage write'); } };
  const window = { location: { search } };
  vm.runInNewContext(read('js/fagverk-forside.js'), { window, document, fetch, localStorage, URLSearchParams, console: { error() {} } });
  await start();
  return { document, node, hero, requested };
}

test('ordinary portal preserves existing routes and never fetches education registries', async () => {
  const { node, requested, document } = await render('');
  const grid = node('fagverkPortalGrid');
  assert.equal(grid.hidden, false);
  assert.equal(document.title, 'Fagverket – History Go');
  assert.equal(requested.includes(registryPath), false);
  assert.equal(requested.includes(previewPath), false);
  assert.equal(requested.includes(assessmentPath), false);
  assert.equal((grid.innerHTML.match(/data-subject=/g) || []).length, 19);
  for (const category of portal.categories) assert.ok(grid.innerHTML.includes('href="' + category.subjectPage + '"'));
});

test('opt-in preview displays 19 institutions, children, scope and existing subject routes', async () => {
  const { node, document, hero } = await render('?education=1');
  const grid = node('fagverkPortalGrid');
  assert.equal(grid.hidden, false);
  assert.match(document.title, /Utdanningsuniverset/);
  assert.match(node('hero:.fagverk-portal-lead').textContent, /Sertifisering og eksterne praksisressurser er ikke aktivert/);
  assert.equal(hero.children[0].href, 'fagverk-forside.html');
  assert.equal((grid.innerHTML.match(/data-subject=/g) || []).length, 19);
  for (const root of registry.institutions) {
    assert.ok(grid.innerHTML.includes(root.name));
    assert.ok(grid.innerHTML.includes('href="fagverk.html?subject=' + root.id + '"'));
    for (const child of root.children) assert.ok(grid.innerHTML.includes(child.name));
  }
  assert.match(grid.innerHTML, /Fotballskolen kartlagt; øvrige idrettsfag gjenstår/);
  assert.match(grid.innerHTML, /Fagprogresjon/);
});

test('invalid or unavailable preview fails closed with ordinary portal fallback link', async () => {
  for (const replacement of [null, { ...preview, institutions: preview.institutions.slice(1) }, { ...preview, policy: { ...preview.policy, certificationEnabled: true } }]) {
    const { node } = await render('?education=1', { [previewPath]: replacement });
    assert.equal(node('fagverkPortalGrid').hidden, true);
    const error = node('fagverkPortalError');
    assert.equal(error.hidden, false);
    assert.equal(error.children[0].href, 'fagverk-forside.html');
  }
});

test('assessment preview exposes registered counts and blockers without granting credentials', async () => {
  const { node, hero, requested } = await render('?education=1');
  assert.ok(requested.includes(assessmentPath));
  assert.match(hero.children[1].innerHTML, /62 registrerte sett · 310 flervalgsoppgaver/);
  assert.match(hero.children[1].innerHTML, /62 sett passerer statusporten; 0 er blokkert/);
  assert.match(hero.children[1].innerHTML, /Grunnkompetanse → Anvendt kompetanse → Avansert kompetanse/);
  const grid = node('fagverkPortalGrid').innerHTML;
  assert.match(grid, /Teknologi \(spesialisering\): 12 fagforløp · 60 flervalg · Statusport bestått; oppstart ikke nettleserverifisert/);
  assert.match(grid, /12 fagforløp · 60 flervalg · Statusport bestått; oppstart ikke nettleserverifisert/);
  const assessedRoots = new Set(json(assessmentPath).assessment.packages.map(row => row.institutionId));
  const cards = [...grid.matchAll(/<article id="fag-([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, registry.institutions.length);
  const genericRoots = cards.filter(([, , body]) => body.includes('Andre tester kan finnes')).map(([, id]) => id);
  // Psykoakademiet owns a separate, explicitly local reference route rather
  // than an external-result integration or an absent-assessment placeholder.
  assert.deepEqual(sorted(genericRoots), sorted(registry.institutions.filter(root => !assessedRoots.has(root.id) && root.id !== 'psykologi').map(root => root.id)));
  const psych = cards.find(([, id]) => id === 'psykologi')[2];
  assert.match(psych, /selvstendig faglig vurderingsprogram; ingen resultatoverføring/);
  assert.match(psych, /psykoReference=1#educationPsykoReference/);
  for (const subject of ['helse','utdanning']) {
    const body = cards.find(([, id]) => id === subject)[2];
    assert.match(body, /chapterPractice=1#educationChapterPractice/);
  }
  assert.doesNotMatch(grid, /Start eksamen|Utsted sertifikat/);
});

test('assessment contract cannot silently enable credentials or duplicate questions', async () => {
  const a = json(assessmentPath);
  const duplicate = JSON.parse(JSON.stringify(a));
  duplicate.assessment.packages[0].sets[0].questionIds[1] = duplicate.assessment.packages[0].sets[0].questionIds[0];
  for (const replacement of [null, { ...a, policy: { ...a.policy, certificationEnabled: true } }, duplicate]) {
    const { node } = await render('?education=1', { [assessmentPath]: replacement });
    assert.equal(node('fagverkPortalGrid').hidden, true);
    assert.equal(node('fagverkPortalError').hidden, false);
    assert.equal(node('fagverkPortalError').children[0].href, 'fagverk-forside.html');
  }
});
