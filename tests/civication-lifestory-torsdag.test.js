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

// Same saved booking uses the actual in-game Thursday, not a chapter day,
// local weekday, or device clock. This is the same Calendar owner used in
// the shell; the test only supplies browser storage and a fixture job.
const store = new Map();
global.window = global;
global.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
require('../js/Civication/core/civicationCalendar.js');
const calendar = global.CivicationCalendar;
global.CivicationLifestoryShellState = { harJobb: true };
let saved = S.createInitialState(work);
const earlies = [];
for (let d = 1; d <= 7; d++) {
  calendar.setClock({ dayIndex: d });
  saved.kalenderDag = d;
  day(saved, work, d === 3 ? { [open]: 'avtal_torsdag_seks' } : {}, q => {
    if (q.id.startsWith(p)) earlies.push(q.id);
  });
  saved = R.startNextDay(saved, work);
}
assert.deepEqual(earlies, [], 'Saturday booking waits for the game’s Thursday');
const mondayView = calendar.getThursdayAgenda(saved);
assert.deepEqual(mondayView.map(x => [x.dayIndex, x.dateISO, x.startMinutes, x.status]),
  [[8, '2026-01-08', 1080, 'avtalt']]);
assert.equal(calendar.nextWeekdayAfter(8, 4), 15, 'a Thursday evening books the following Thursday');
global.CivicationLifestoryState = { load: () => saved };
assert.deepEqual(calendar.getDisplayModel().thursdayAgenda, mondayView, 'agenda uses the persisted story source');
calendar.setClock({ dayIndex: 8 });
saved.kalenderDag = 8;
for (const plan of ['varsle', 'behold', 'ikke_varsle']) {
  const thursday = reload(saved, work);
  day(thursday, work, { [p + 'butikk']: plan });
  const agenda = calendar.getThursdayAgenda(reload(thursday, work));
  assert.equal(agenda[0].dateISO, '2026-01-08');
  switch (plan) {
    case 'varsle': assert.equal(agenda[0].status, 'avlyst'); break;
    case 'behold': assert.equal(agenda[0].status, 'gjennomfort'); break;
    default: assert.equal(agenda[0].status, 'ikke_gjennomfort');
  }
  if (plan === 'behold') assert.equal(agenda.length, 1);
  else assert.deepEqual(agenda.filter(x => x.id === 'torsdag_ekstravakt').map(x => [x.dayIndex, x.startMinutes, x.endMinutes, x.status]),
    [[8, 1080, 1200, 'avtalt']], 'acceptance never certifies a worked shift');
}
const withoutJob = S.selectRole(reload(saved, work), free);
global.CivicationLifestoryShellState = { harJobb: false };
day(withoutJob, free);
assert.deepEqual(played(withoutJob), ['fri_ettermiddag', 'forsinket']);
assert.deepEqual(calendar.getThursdayAgenda(withoutJob).map(x => x.status), ['gjennomfort']);
calendar.setClock({ dayIndex: 9 });
const missed = reload(saved, work);
missed.kalenderDag = 9;
day(missed, work);
assert.deepEqual(played(missed), [], 'yesterday’s shift cannot be offered on Friday');
assert.equal(calendar.getThursdayAgenda(missed)[0].status, 'ikke_gjennomfort');
assert.equal(store.has('hg_civi_wallet_v1'), false, 'the calendar never generates a payment');

// Complete the shift by playing the counter/receipt and handover scene in
// Min dag. Choosing the earlier offer must not be an employment time record.
global.CivicationLifestoryShellState = { harJobb: true };
const nokConfig = require('../data/Civication/economy/nok-budget-prototype-2026.json');
const contract = { jobId: nokConfig.job.id, sourceId: nokConfig.job.source, employmentPercent: 100 };
const actualPosition = { career_id: 'naeringsliv', role_id: 'naer_ekspeditor', brand_id: 'butikk_fixture',
  hired_at: '2026-01-01', nok_salary_contract: contract };
let active = actualPosition;
let wallet = {};
let shell = {};
let testMode = false;
global.CivicationState = { getActivePosition: () => active, isTestMode: () => testMode,
  getState: () => shell, setState: p => { shell = { ...shell, ...p }; },
  getWallet: () => JSON.parse(JSON.stringify(wallet)),
  updateWallet: w => { wallet = JSON.parse(JSON.stringify(w)); }
};
require('../js/Civication/systems/civicationCareerRoleResolver.js');
assert.equal(global.CivicationCareerRoleResolver.resolveCareerRoleScope(actualPosition), 'ekspeditor');

calendar.setClock({ dayIndex: 8 });
const witnessAtOffer = [];
const attended = reload(saved, work);
day(attended, work, { [p + 'butikk']: 'varsle', [p + 'vakt']: 'jobb_og_overlever' }, (scene, current) => {
  if (scene.id === p + 'vakt') {
    witnessAtOffer.push(calendar.getThursdayAgenda(current).at(-1).status);
    assert.equal(calendar.getThursdayWorkProof(current), null);
  }
});
assert.deepEqual(witnessAtOffer, ['avtalt']);
assert.deepEqual(played(attended), ['butikk', 'vakt', 'varslet']);
assert.equal(calendar.getThursdayWorkProof(reload(attended, work)).minutes, 120);
assert.equal(calendar.getThursdayAgenda(attended).find(x => x.id === 'torsdag_ekstravakt').status, 'gjennomfort');

const didNotWork = reload(saved, work);
day(didNotWork, work, { [p + 'butikk']: 'ikke_varsle', [p + 'vakt']: 'meld_forfall' });
assert.equal(calendar.getThursdayWorkProof(didNotWork), null);
assert.equal(calendar.getThursdayAgenda(didNotWork).at(-1).status, 'avlyst');
const changedJob = reload(saved, work);
const interrupted = new Error('fixture: pause after accepting');
assert.throws(() => day(changedJob, work, { [p + 'butikk']: 'varsle' }, (_, current) => {
  if (current.arkiv.some(e => e.sceneId === p + 'butikk')) throw interrupted;
}), e => e === interrupted);
active = { ...actualPosition, brand_id: 'replacement' };
day(changedJob, work);
assert.deepEqual(played(changedJob), ['butikk', 'varslet']);
assert.equal(calendar.getThursdayWorkProof(changedJob), null);
active = actualPosition;
const declined = reload(saved, work);
day(declined, work, { [p + 'butikk']: 'behold' });
assert.equal(calendar.getThursdayWorkProof(declined), null);
testMode = true;
const debug = reload(saved, work);
day(debug, work, { [p + 'butikk']: 'varsle' });
assert.equal(calendar.getThursdayWorkProof(debug), null);
testMode = false;

const fs = require('node:fs');
const vm = require('node:vm');
// The economy file expects existing shell helpers as browser globals.
global.deriveTierFromPoints = () => ({ tierIndex: 0 });
global.weekKey = () => 'fixture';
const careers = require('../data/Civication/hg_careers.json');
global.HG_CAREERS = careers.careers.map(c => ({ ...c, economy: { ...c.economy,
  risk: { ...c.economy.risk, layoff_chance_per_week: 0 } } }));
global.CIVI_CAREER_RULES = [careers];
global.BADGES = [{ id: 'naeringsliv', tiers: [{ label: 'Ekspeditør' }] }];
vm.runInThisContext(fs.readFileSync(require.resolve('../js/Civication/core/civicationEconomyEngine.js'), 'utf8'));
const economy = global.CivicationEconomyEngine;
const archive = s => { global.CivicationLifestoryState = { load: () => s }; };
for (const noProof of [declined, didNotWork, changedJob, debug, withoutJob]) {
  archive(noProof);
  wallet = { balance: 100, last_tick_day_index: 2 };
  calendar.setClock({ dayIndex: 9 });
  economy.recordCompletedDay(8);
  assert.equal(wallet.thursday_shift_v1, undefined);
}
archive(attended);
wallet = { balance: 100, last_tick_day_index: 2 };
calendar.setClock({ dayIndex: 8 });
economy.recordCompletedDay(8);
assert.equal(wallet.thursday_shift_v1, undefined, 'cannot accrue before the scheduled day closes');
wallet = { balance: 100, last_tick_day_index: 2 };
calendar.setClock({ dayIndex: 9 });
economy.recordCompletedDay(8);
const earned = wallet.thursday_shift_v1;
assert.equal(earned.extraPC, 1);
assert.equal(earned.paidDayIndex, null);
assert.equal(wallet.balance, 100, 'recording work is not payment');
assert.equal(calendar.getThursdayAgenda(attended).find(x => x.id === 'torsdag_ekstravakt').status, 'opptjent');
economy.recordCompletedDay(8);
active = null; // an ended job cannot erase completed work at the later payout
economy.tickWeekly();
assert.equal(wallet.thursday_shift_v1.paidDayIndex, 9);
assert.equal(wallet.balance, 100 + Math.floor(5 / 7) + 1);
assert.equal(calendar.getThursdayAgenda(attended).find(x => x.id === 'torsdag_ekstravakt').status, 'utbetalt');
const afterPC = JSON.stringify(wallet);
economy.tickWeekly();
assert.equal(JSON.stringify(wallet), afterPC, 'weekly retry must be idempotent');
active = actualPosition;

global.CivicationNokBudget = require('../js/Civication/core/civicationNokBudget.js');
wallet = { balance: 200, nok_v1: { active: true, version: 1, startedDayIndex: 1,
  lastRecordedDayIndex: 7, config: nokConfig, earnedDays: [], invoices: [], payrollLedger: [] } };
economy.recordCompletedDay(8);
const earnedNok = wallet.thursday_shift_v1;
assert.equal(earnedNok.mode, 'NOK');
assert.equal(earnedNok.grossCents, Math.round(nokConfig.job.grossMonthlyNok * 12 / (52 * 37.5) * 200));
assert.ok(earnedNok.taxCents > 0);
assert.equal(earnedNok.sourceId, contract.sourceId);
assert.equal(wallet.nok_v1.earnedDays[0].extraShiftId, earnedNok.id);
assert.equal(wallet.balance, 200);
economy.tickWeekly();
assert.equal(wallet.balance, 200, 'not payable before the next game month');
calendar.setClock({ dayIndex: 32 });
const due = wallet.nok_v1.earnedDays[0];
economy.tickWeekly();
assert.equal(wallet.thursday_shift_v1.paidDayIndex, 32);
assert.equal(wallet.balance, (20000 + due.grossCents - due.taxCents) / 100);
const afterNok = JSON.stringify(wallet);
economy.tickWeekly();
assert.equal(JSON.stringify(wallet), afterNok, 'monthly retry must be idempotent');

require('node:test')('actual day-end controller earns and settles the shift once', async () => {
  global.document = { readyState: 'complete' };
  const events = [];
  global.dispatchEvent = event => { events.push(event.type); };
  require('../js/Civication/systems/day/dayCalendarBridge.js');
  require('../js/Civication/systems/day/dayProgressionController.js');
  archive(JSON.parse(JSON.stringify(attended)));
  calendar.setClock({ dayIndex: 8 });
  calendar.setPhase('day_end');
  wallet = { balance: 100, last_tick_day_index: 2 };
  let completed = false;
  global.CivicationLifestoryUI = { getDaySyncState: () => ({ dagFerdig: completed }) };
  const progression = global.CivicationDayProgression;
  const blocked = await progression.advancePhaseIfReady();
  assert.equal(blocked.reason, 'lifestory_day_incomplete');
  assert.equal(calendar.getClock().dayIndex, 8);
  assert.equal(wallet.thursday_shift_v1, undefined);
  completed = true;
  const [advance, retry] = await Promise.all([progression.advancePhaseIfReady(), progression.advancePhaseIfReady()]);
  assert.equal(advance.advanced, true);
  assert.equal(retry.reason, 'advance_in_flight');
  assert.equal(calendar.getClock().dayIndex, 9);
  assert.equal(wallet.thursday_shift_v1.paidDayIndex, 9);
  assert.equal(wallet.balance, 101);
  assert.ok(events.includes('civi:dayPhaseChanged'));
  economy.tickWeekly();
  assert.equal(wallet.balance, 101);
});

require('node:test')('Jonas follows up Friday and keeps only confirmed Sunday plans across reload and job changes', () => {
  active = actualPosition;
  global.CivicationLifestoryShellState = { harJobb: true };
  calendar.setClock({ dayIndex: 8 });
  const letHimWait = reload(saved, work);
  day(letHimWait, work, { [p + 'butikk']: 'ikke_varsle', [p + 'ikke_varslet']: 'beklag' });
  assert.equal(calendar.getThursdayAgenda(letHimWait).some(r => r.id === 'sondag_jonas'), false);
  function finishNext(s, c, dayIndex, choices = {}) {
    s = reload(s, c);
    R.startNextDay(s, c);
    calendar.setClock({ dayIndex });
    s.kalenderDag = dayIndex;
    return day(s, c, choices);
  }
  const giveTime = finishNext(letHimWait, work, 9, { [p + 'fredag']: 'gi_tid' });
  assert.equal(calendar.getThursdayAgenda(giveTime).some(r => r.id === 'sondag_jonas'), false);
  const repair = finishNext(letHimWait, work, 9, { [p + 'fredag']: 'foresla_sondag' });
  assert.deepEqual(calendar.getThursdayAgenda(repair).filter(r => r.id === 'sondag_jonas')
    .map(r => [r.dateISO, r.startMinutes, r.status]), [['2026-01-11', 960, 'avtalt']]);
  const saturday = finishNext(repair, work, 10);
  assert.equal(played(saturday).includes('sondag'), false);
  const sundayWork = finishNext(saturday, work, 11);
  assert.equal(played(sundayWork).filter(x => x === 'sondag').length, 1);
  assert.equal(calendar.getThursdayAgenda(reload(sundayWork, work)).at(-1).status, 'gjennomfort');

  const unemployedSunday = S.selectRole(reload(saturday, work), free);
  unemployedSunday.kalenderDag = 11;
  unemployedSunday.livsdag = 11;
  active = null;
  global.CivicationLifestoryShellState = { harJobb: false };
  day(unemployedSunday, free, { [p + 'sondag']: 'avlys' });
  assert.ok(played(unemployedSunday).includes('sondag'));
  assert.equal(calendar.getThursdayAgenda(unemployedSunday).at(-1).status, 'avlyst');
  assert.equal(calendar.getThursdayWorkProof(unemployedSunday).minutes, 120,
    'a later private cancellation never changes Thursday hours');
});
