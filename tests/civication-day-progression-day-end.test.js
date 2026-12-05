#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const repoRoot = path.resolve(__dirname, '..');

function loadScript(relPath) {
  const source = fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
  vm.runInThisContext(source, { filename: relPath });
}

function setup() {
  global.window = global;
  global.Event = class Event { constructor(type) { this.type = type; } };
  global.dispatchEvent = () => {};

  let phase = 'day_end';
  let dayIndex = 7;
  const DAY_PHASES = ['morning', 'lunch', 'afternoon', 'evening', 'day_end'];

  // PR F: ved day_end-rullnings skal dagens summary ferdigstilles til uken. advancePhase ved
  // day_end nullstiller dagen og fjerner dailySummary, så DayProgression må lese den FØR.
  let dailySummary = { dayIndex: 7, completedPhases: 4, score: 2, quality: 'sterk', choiceLog: [] };

  global.CivicationCalendar = {
    DAY_PHASES,
    getPhase: () => phase,
    getPhaseLabel: (p) => String(p || ''),
    getClock: () => ({ dayIndex }),
    getDailySummary: () => dailySummary,
    advancePhase: () => {
      if (phase === 'day_end') {
        dayIndex += 1;
        phase = 'morning';
        dailySummary = null;
        return;
      }
      const idx = DAY_PHASES.indexOf(phase);
      phase = DAY_PHASES[idx + 1] || phase;
    }
  };

  global.CivicationDailyMailBuilder = {
    inspect: () => ({ runtime: { items: [] } })
  };

  global.CivicationState = {
    getActivePosition: () => ({ career_id: 'naeringsliv' })
  };

  // Spioner på ukesavslutningen.
  global.__weekly = { savedSummaries: [], finalizeCareerIds: [], economyTickDays: [], economyRecordedDays: [], order: [] };
  global.CivicationEconomyEngine = {
    recordCompletedDay: (day) => { global.__weekly.economyRecordedDays.push(day); global.__weekly.order.push('record'); },
    tickWeekly: () => { global.__weekly.economyTickDays.push(dayIndex); global.__weekly.order.push('settle'); }
  };
  global.saveDailySummaryToWeek = (summary) => { global.__weekly.savedSummaries.push(summary); return summary; };
  global.finalizeWeekIfNeeded = (careerId) => { global.__weekly.finalizeCareerIds.push(careerId); return null; };

  loadScript('js/Civication/systems/day/dayProgressionController.js');
}

async function run() {
  setup();

  // Reopening a saved night loads the calendar before the daily mail builder.
  // A user must not be able to skip an unread summary in that window.
  const readyBuilder = global.CivicationDailyMailBuilder;
  const pendingSummary = { phase: 'day_end', status: 'delivered',
    event: { id: 'saved-summary', phase_tag: 'day_end', choices: [] } };
  global.CivicationState.getState = () => ({ mail_day_runtime_v1: { items: [pendingSummary] } });
  delete global.CivicationDailyMailBuilder;
  assert.strictEqual(global.CivicationDayProgression.inspect().reason, 'restoring_day_end');
  assert.strictEqual((await global.CivicationDayProgression.advancePhaseIfReady()).advanced, false);
  assert.strictEqual(global.CivicationCalendar.getClock().dayIndex, 7);
  assert.deepStrictEqual(global.__weekly.order, [], 'boot must not trigger settlement');
  global.CivicationDailyMailBuilder = { inspect: () => ({ runtime: { items: [pendingSummary] } }) };
  assert.strictEqual(global.CivicationDayProgression.inspect().pendingItem?.id, 'saved-summary');
  assert.strictEqual((await global.CivicationDayProgression.advancePhaseIfReady()).advanced, false);
  global.CivicationDailyMailBuilder = readyBuilder;

  const before = global.CivicationDayProgression.inspect();
  assert.strictEqual(before.phase, 'day_end');
  assert.strictEqual(before.reason, 'at_last_phase');
  assert.strictEqual(before.canAdvance, false);

  const result = await global.CivicationDayProgression.advancePhaseIfReady();
  assert.strictEqual(result.advanced, true, 'day_end should allow advancing into next day');
  assert.strictEqual(result.fromPhase, 'day_end');
  assert.strictEqual(result.toPhase, 'morning');

  const after = global.CivicationDayProgression.inspect();
  assert.strictEqual(after.phase, 'morning');
  assert.strictEqual(after.dayIndex, 8);

  // PR F: rullnings fra day_end skal ha ferdigstilt ukesoppsummeringen FØR dagen ble nullstilt.
  assert.strictEqual(global.__weekly.savedSummaries.length, 1, 'day_end rollover should save the daily summary to the week');
  assert.strictEqual(global.__weekly.savedSummaries[0]?.dayIndex, 7, 'the captured summary should be the day_end day (before reset)');
  assert.strictEqual(global.__weekly.savedSummaries[0]?.quality, 'sterk', 'the full summary should be passed to the week');
  assert.deepStrictEqual(global.__weekly.finalizeCareerIds, ['naeringsliv'], 'day_end rollover should finalize the week for the active career');
  assert.deepStrictEqual(global.__weekly.economyRecordedDays, [7], 'day end records prior day employment');
  assert.deepStrictEqual(global.__weekly.order, ['record', 'settle'], 'snapshot must precede weekly settlement');
  assert.deepStrictEqual(global.__weekly.economyTickDays, [8], 'real day-end rollover calls the wallet engine after the calendar advances');

  console.log('civication day progression day_end rollover ok');
}

run();
