const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '..');
const base = 'js/Civication/';
const prefix = 'wave_e_c01_torsdag_';
const role = { career_id: 'naeringsliv', role_id: 'naer_ekspeditor', brand_id: 'fixture',
  title: 'Ekspeditør / butikkmedarbeider', hired_at: '2026-01-01' };
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
function mount(snapshot = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', err => errors.push(err.message));
  vc.on('error', (...args) => errors.push(args.join(' ')));
  const dom = new JSDOM('<!doctype html><main><section id="civiLifestoryPanel"></section></main>', {
    url: 'https://civication.invalid/Civication.html', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc
  });
  const w = dom.window;
  for (const [k, val] of Object.entries(snapshot)) w.localStorage.setItem(k, val);
  w.fetch = async file => {
    try { const data = read(String(file)); return { ok: true, json: async () => JSON.parse(data) }; }
    catch { return { ok: false }; }
  };
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.Math.random = () => .999;
  w.deriveTierFromPoints = () => ({ tierIndex: 0 });
  w.HG_CAREERS = JSON.parse(read('data/Civication/hg_careers.json')).careers;
  w.BADGES = [{ id: 'naeringsliv', tiers: [{ label: 'Ekspeditør' }] }];
  w.CivicationHome = { getCurrentDistrict: () => 'fixture' };
  for (const file of [
    'core/civicationState.js', 'core/civicationCalendar.js', 'core/civicationEconomyEngine.js',
    'systems/day/dayCalendarBridge.js', 'systems/day/dayProgressionController.js',
    'systems/civicationCareerRoleResolver.js',
    'lifestory/lifestoryContent.js', 'lifestory/lifestoryState.js',
    'lifestory/lifestoryRunner.js', 'lifestory/lifestoryEndings.js'
  ]) w.eval(read(base + file) + '\n//# sourceURL=' + file);
  const panel = w.document.querySelector('#civiLifestoryPanel');
  return { w, panel, errors, close: () => w.close(),
    loadUI() {
      // Only housing/mail transport is a fixture. The browser uses the active
      // job, story content, rendering, local saves and day-end economy owners.
      w.CivicationLifestoryShellState = { harJobb: !!w.CivicationState.getActivePosition() };
      w.eval(read(base + 'ui/CivicationLifestoryUI.js') + '\n//# sourceURL=Min-dag.js');
    },
    snapshot: () => Object.fromEntries(Array.from({ length: w.localStorage.length }, (_, i) => {
      const key = w.localStorage.key(i);
      return [key, w.localStorage.getItem(key)];
    }))
  };
}
async function until(check) {
  for (let i = 0; i < 90; i++) {
    const result = check();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail('Min dag rendered no expected control');
}
function clickChoice(fixture, id, choice) {
  const button = fixture.panel.querySelector(
    '[data-lifestory-scene="' + id + '"][data-lifestory-choice="' + choice + '"]'
  );
  assert.ok(button && !button.disabled, id + '/' + choice + ' must be actionable');
  button.click();
}
function toScene(fx, target) {
  for (let n = 0; n < 80; n++) {
    const sceneId = fx.w.CivicationLifestoryUI.getCurrentSceneInfo()?.sceneId;
    if (sceneId === target) return;
    const button = fx.panel.querySelector('[data-lifestory-choice]:not([disabled])');
    assert.ok(button, 'target scene must be reachable: ' + target + ' from ' + sceneId);
    button.click();
  }
  assert.fail('did not reach ' + target);
}
function finishVisibleDay(fx) {
  for (let n = 0; n < 80; n++) {
    const status = fx.w.CivicationLifestoryUI.getDaySyncState();
    if (status.dagFerdig) return;
    const button = fx.panel.querySelector('[data-lifestory-choice]:not([disabled])');
    assert.ok(button, 'the visible day can finish');
    button.click();
  }
  assert.fail('day did not finish');
}
function agenda(fx) {
  return fx.panel.querySelector('[data-lifestory-thursday-agenda]')?.textContent || '';
}

test('actual Min dag DOM: Thursday shift, Sunday follow-up, payday and reload', async () => {
  let fx = mount();
  try {
    let { w } = fx;
    w.CivicationState.setActivePosition(role);
    w.CivicationState.updateWallet({ balance: 100, last_tick_day_index: 2 });
    const pack = await w.CivicationLifestoryContent.loadContent('ekspeditor');
    const S = w.CivicationLifestoryState, R = w.CivicationLifestoryRunner;
    const start = S.createInitialState(pack);
    function finishSeedDay() {
      while (!start.dagFerdig) {
        const next = R.selectNextScene(start, pack);
        if (next) R.applyChoice(start, pack, next.id, next.valg[0].id);
        else R.advance(start, pack);
      }
    }
    for (let d = 1; d < 3; d++) { finishSeedDay(); R.startNextDay(start, pack); }
    start.kalenderDag = 3;
    w.CivicationCalendar.setClock({ dayIndex: 3 });
    S.save(start);
    fx.loadUI();
    await until(() => fx.w.CivicationLifestoryUI?.getCurrentSceneInfo()?.sceneId);
    toScene(fx, 'd3_kveld_jonas_fast_greie');
    clickChoice(fx, 'd3_kveld_jonas_fast_greie', 'avtal_torsdag_seks');
    assert.match(agenda(fx), /8\. januar 2026, kl\. 18:00.*avtalt/);
    finishVisibleDay(fx);
    const beforeThursday = S.load();
    // Intervening unrelated story days are played with the same runner.
    for (let d = 4; d < 8; d++) {
      R.startNextDay(beforeThursday, pack);
      beforeThursday.kalenderDag = d;
      w.CivicationCalendar.setClock({ dayIndex: d });
      while (!beforeThursday.dagFerdig) {
        const next = R.selectNextScene(beforeThursday, pack);
        if (next) {
          assert.ok(!next.id.startsWith(prefix), 'nothing from Thursday arrives early');
          R.applyChoice(beforeThursday, pack, next.id, next.valg[0].id);
        } else R.advance(beforeThursday, pack);
      }
    }
    R.startNextDay(beforeThursday, pack);
    beforeThursday.kalenderDag = 8;
    w.CivicationCalendar.setClock({ dayIndex: 8 });
    S.save(beforeThursday);
    const thursday = fx.snapshot(); fx.close();
    fx = mount(thursday); w = fx.w;
    fx.loadUI();
    await until(() => w.CivicationLifestoryUI?.getCurrentSceneInfo()?.sceneId);
    toScene(fx, prefix + 'butikk');
    clickChoice(fx, prefix + 'butikk', 'varsle');
    assert.match(agenda(fx), /Ekstravakt:.*18:00–20:00 \(avtalt\)/);
    assert.equal(w.CivicationState.getWallet().balance, 100);
    toScene(fx, prefix + 'vakt');
    clickChoice(fx, prefix + 'vakt', 'jobb_og_overlever');
    assert.match(agenda(fx), /Ekstravakt:.*\(gjennomført\)/);
    toScene(fx, prefix + 'varslet');
    clickChoice(fx, prefix + 'varslet', 'svar');
    assert.match(agenda(fx), /Møte med Jonas: 11\. januar 2026, kl\. 16:00 \(avtalt\)/);
    assert.equal(w.CivicationState.getWallet().balance, 100);
    finishVisibleDay(fx);
    w.CivicationCalendar.setPhase('day_end');
    const next = fx.panel.querySelector('[data-lifestory-next-day]');
    assert.ok(next, 'player can roll over from the same Min dag UI');
    next.click();
    await until(() => w.CivicationState.getWallet().thursday_shift_v1?.paidDayIndex === 9
      && w.CivicationLifestoryUI.getDaySyncState().kalenderDag === 9
      && agenda(fx).includes('lønn utbetalt'));
    assert.match(agenda(fx), /Ekstravakt:.*\(lønn utbetalt\)/);
    assert.equal(w.CivicationState.getWallet().balance, 101);
    assert.deepEqual(fx.errors, []);

    await new Promise(resolve => setImmediate(resolve)); // let the UI finish its async click handler
    const paid = fx.snapshot(); fx.close();
    fx = mount(paid); w = fx.w;
    fx.loadUI();
    await until(() => agenda(fx).includes('lønn utbetalt'));
    w.CivicationEconomyEngine.tickWeekly();
    assert.equal(w.CivicationState.getWallet().balance, 101);
    assert.match(agenda(fx), /11\. januar 2026, kl\. 16:00 \(avtalt\)/);
    for (const nextDay of [10, 11]) {
      finishVisibleDay(fx);
      w.CivicationCalendar.setPhase('day_end');
      fx.panel.querySelector('[data-lifestory-next-day]').click();
      await until(() => w.CivicationLifestoryUI.getDaySyncState().kalenderDag === nextDay);
      await new Promise(resolve => setImmediate(resolve));
      if (nextDay === 10) {
        assert.match(agenda(fx), /11\. januar 2026, kl\. 16:00 \(avtalt\)/);
        assert.equal(w.CivicationLifestoryState.load().arkiv.some(row => row.sceneId === prefix + 'sondag'), false);
      }
    }
    toScene(fx, prefix + 'sondag');
    clickChoice(fx, prefix + 'sondag', 'mot');
    assert.match(agenda(fx), /11\. januar 2026, kl\. 16:00 \(gjennomført\)/);
    assert.equal(w.CivicationState.getWallet().balance, 101, 'the Sunday meeting does not affect payroll');
    assert.deepEqual(fx.errors, []);
  } finally { fx.close(); }
});
