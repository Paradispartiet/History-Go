const assert = require('node:assert/strict');
const C = require('../js/Civication/lifestory/lifestoryContent.js');
const S = require('../js/Civication/lifestory/lifestoryState.js');
const R = require('../js/Civication/lifestory/lifestoryRunner.js');
const data = path => require('../' + path);
const m = data('data/Civication/lifestory/manifest.json');
const p = 'wave_e_c01_torsdag_';
const f = 'wa_e_c01_torsdag_';
const open = 'd3_kveld_jonas_fast_greie';
function content(role) {
  const r = m.roles[role];
  return C.buildContent({
    role: data(r.role), phaseDefinitions: data(m.shared.phaseDefinitions),
    roleScenes: data(r.scenes), roleThreads: data(r.threads),
    lifeScenes: data(m.life.scenes), lifeThreads: data(m.life.threads),
  });
}
const work = content('ekspeditor');
const free = content('arbeidsledig');
function day(state, c, wanted = {}, before = () => {}) {
  for (let limit = 0; !state.dagFerdig; limit++) {
    assert.ok(limit < 100, 'dagen må avsluttes');
    const scene = R.selectNextScene(state, c);
    if (!scene) { R.advance(state, c); continue; }
    before(scene, state);
    const id = wanted[scene.id] || scene.valg[0].id;
    R.applyChoice(state, c, scene.id, id);
  }
  return state;
}
function towardsMeeting(c, optIn = true) {
  let s = S.createInitialState(c);
  for (let d = 1; d <= 3; d++) {
    day(s, c, optIn ? { [open]: 'avtal_torsdag_seks' } : {});
    s = R.startNextDay(s, c);
  }
  assert.equal(s.tidligereValg[f + 'avtalt'], optIn ? true : undefined);
  assert.equal(s.arkiv.some(e => e.sceneId.startsWith(p)), false, 'ikke spill før avtalen');
  return s;
}
const played = s => s.arkiv.filter(e => e.sceneId.startsWith(p)).map(e => e.sceneId.slice(p.length));
global.CivicationLifestoryShellState = { harJobb: true };
const start = towardsMeeting(work);
function reload(s, c) { return S.selectRole(JSON.parse(JSON.stringify(s)), c); }
for (const [choice, scene, ending] of [
  ['varsle', 'varslet', 'ny_avtale'],
  ['behold', 'motes', 'mottes'],
  ['ikke_varsle', 'ikke_varslet', 'beklaget'],
]) {
  const s = reload(start, work);
  day(s, work, { [p + 'butikk']: choice }, (q, current) => {
    if (q.id === p + 'butikk') assert.ok(current.tidligereValg[f + 'avtalt']);
  });
  assert.deepEqual(played(s), ['butikk', scene]);
  assert.equal(s.tidligereValg[f + 'kveld'], ending);
  assert.deepEqual(played(reload(s, work)), ['butikk', scene]);
}
const blocked = towardsMeeting(work, false);
day(blocked, work);
assert.deepEqual(played(blocked), [], 'gamle Jonas-valg skal ikke aktivere piloten');

global.CivicationLifestoryShellState = { harJobb: false };
const unemployed = towardsMeeting(free);
day(unemployed, free);
assert.deepEqual(played(unemployed), ['fri_ettermiddag', 'forsinket']);
assert.equal(unemployed.tidligereValg[f + 'kveld'], 'mottes_senere');
const debugOnly = reload(start, work);
day(debugOnly, work);
assert.deepEqual(played(debugOnly), ['fri_ettermiddag', 'forsinket'], 'en rolle alene gir ingen ekstravakt');
global.CivicationLifestoryShellState = { harJobb: true };
const newJob = S.selectRole(towardsMeeting(free), work);
assert.equal(newJob.livsdag, 4);
assert.equal(newJob.dag, 1);
day(newJob, work, { [p + 'butikk']: 'behold' });
assert.deepEqual(played(newJob), ['butikk', 'motes'], 'avtalen overlever at jobbens kapittel starter på dag 1');

const plan = content('arealplanlegger');
const s = day(S.createInitialState(plan), plan, { skolevei_01_melding: 'kartlegging' });
assert.ok(s.arkiv.find(e => e.sceneId === 'skolevei_02_kartlegging' && e.dag === 1));
assert.match(plan.scenes.find(q => q.id === 'skolevei_01_melding').valg[0].konsekvensTekst, /allerede.*første telling/);
