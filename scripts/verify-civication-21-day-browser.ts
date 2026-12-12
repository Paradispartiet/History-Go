// Real 30-day Civication UI regression (21-day mode remains available). No injected Life Story days,
// Skills, job offers, Badge points or precompleted chapters.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { nextDayViaUi } from './verify-civication-arbeidsledig-browser.js';

export const readPhaseClock = (page: any) => page.evaluate(() => {
  const calendar = (globalThis as any).CivicationCalendar;
  return { ...calendar.getClock(), phase: calendar.getPhase() };
});

export async function closeTransientDialogs(page: any) {
  const inboxClose = page.locator('#civiNextActionModal.is-open button[data-civi-next-action-close]:visible').first();
  if (await inboxClose.count()) await inboxClose.click({ timeout: 12000 });
  const popupClose = page.locator('#civiSectionPopup.is-open button[data-civi-popup-close]:visible').first();
  if (await popupClose.count()) await popupClose.click({ timeout: 12000 });
}

export async function advanceStoryPhaseViaUi(page: any, day: number) {
  const panel = page.locator('#civiLifestoryPanel');
  const clockBefore = await readPhaseClock(page);
  const advance = panel.locator('[data-jobless-advance]:visible, [data-retail-advance]:visible');
  const followUp = panel.locator('[data-lifestory-next-action]:visible');
  await advance.or(followUp).first().waitFor({ state: 'visible', timeout: 10000 });
  if (await advance.count()) {
    await advance.click({ timeout: 12000 });
    await page.waitForFunction((phase: string) => {
      const app = globalThis as any;
      return app.CivicationCalendar.getPhase() !== phase &&
        !app.CivicationDayProgression.isAdvanceInFlight() &&
        !app.document.querySelector('[data-jobless-advance][disabled], [data-retail-advance][disabled]');
    }, clockBefore.phase, { timeout: 15000 });
  } else {
    await followUp.click({ timeout: 12000 });
    const inbox = page.locator('#civiNextActionModal.is-open');
    await inbox.waitFor({ state: 'visible', timeout: 12000 });
    const next = await page.evaluate(() => (globalThis as any).CivicationNextActionSelector.getCurrent());
    assert.ok(next?.id && !next.canStartNewDay, 'open phase has a real blocking inbox action');
    const action = inbox.locator('[data-civi-next-action-open-queued]:visible, [data-civi-next-action-answer]:visible').first();
    await action.click({ timeout: 12000 });
    await page.waitForFunction((previous: { id: string; status: string }) => {
      const app = globalThis as any;
      const current = app.CivicationNextActionSelector.getCurrent();
      return !app.CivicationNextActionUI.isAnswerInFlight() &&
        (current?.id !== previous.id || current?.status !== previous.status ||
          app.CivicationDayProgression.inspect().canAdvance);
    }, { id: next.id, status: next.status }, { timeout: 15000 });
    await closeTransientDialogs(page);
  }
  const clockAfter = await readPhaseClock(page);
  assert.equal(clockAfter.dayIndex, day, 'a phase action cannot roll the day');
  assert.ok(clockAfter.currentMinutes >= clockBefore.currentMinutes, 'phase action cannot rewind the clock');
  return { clockBefore, clockAfter };
}

export default async function verifyThreeWeekLife(browser: any, origin: string, outputDir: string, days: 21 | 30 = 30) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  const dayCounts: number[] = [];
  const trace: { day: number; scene: string; choice: string }[] = [];
  const phaseTrace: { day: number; from: string; to: string }[] = [];
  const readClock = () => readPhaseClock(page);
  page.on('pageerror', (error: Error) => pageErrors.push(error.message));
  const readState = () => page.evaluate(() => (globalThis as any).CivicationLifestoryState.load());
  const readEconomy = () => page.evaluate(() => {
    const app = globalThis as any;
    const wallet = app.CivicationState.getWallet();
    const clock = app.CivicationCalendar.getClock();
    const snapshot = app.CivicationEconomyEngine.getEconomySnapshot();
    return {
      day: Number(clock.dayIndex),
      balance: Number(wallet.balance ?? 0),
      lastSettledDay: Number(wallet.last_tick_day_index),
      completedDays: (wallet.completed_game_days_v1 || []).map((r: any) => ({
        day: Number(r.dayIndex), career: String(r.careerId || ''), net: Number(r.weeklyNet)
      })),
      gameWeek: snapshot.tickStatus.currentWeekKey,
      nextSettlement: !!snapshot.tickStatus.canTickNow
    };
  });
  const weeklyBalances: { day: number; balance: number; lastSettledDay: number }[] = [];

  try {
    await page.goto(origin + '/Civication.html', { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => {
      const app = globalThis as any;
      return !!app.CivicationLifestoryUI?.getCurrentSceneInfo?.()
        && !!app.CivicationLifestoryState?.load
        && !!app.CivicationLifePositions?.getUnlockedPositions
        && !!app.CivicationCalendar?.getClock
        && !!app.CivicationDayProgression?.inspect
        && !!app.CivicationEconomyEngine?.getEconomySnapshot;
    }, null, { timeout: 90000 });
    const initial = await readState();
    assert.equal(initial.rolle, 'arbeidsledig', 'fresh player starts without formal work');
    assert.equal(initial.livsdag, 1, 'fresh player starts on life day 1');
    assert.equal(initial.arkiv.length, 0, 'no preseeded played story');
    assert.equal(await page.evaluate(() => (globalThis as any).CivicationState.getActivePosition()), null);
    assert.equal(await page.evaluate(() => (globalThis as any).CivicationLifePositions.getUnlockedPositions('liv_treuker').length), 0);

    const selectedChoices: Record<string, string> = {
      d2_en_retning: 'skape',
      wave_e_life21_d8_foerste_spor: 'skape',
      wave_e_life21_d15_tredje_uke: 'skape',
      wave_e_life21_d21_skape_veien: 'skaper'
    };
    const earliestSceneMinute: Record<string, number> = {
      d4_kveld_loggen: 19 * 60,
      d7_skape_videre: 15 * 60,
      wave_e_life21_d9_utkastet: 9 * 60,
      wave_e_life21_d21_skape_veien: 19 * 60
    };
    const timedScenes = new Set<string>();
    let totalSteps = 0;
    for (let day = 1; day <= days; day++) {
      let scenesPlayedToday = 0;
      let phaseActions = 0;
      while (true) {
        const before = await readState();
        assert.equal(before.livsdag, day, 'life day not skipped or duplicated');
        const panel = page.locator('#civiLifestoryPanel');
        const closingPhase = panel.locator('[data-jobless-wait="day_end"], [data-retail-wait="day_end"]');
        // Finishing a storyline does not finish the shared calendar day.
        if (before.dagFerdig && !(await closingPhase.count())) break;
        await closeTransientDialogs(page);
        const sceneId: string | null = before.dagFerdig ? null : await page.evaluate(
          () => (globalThis as any).CivicationLifestoryUI.getCurrentSceneInfo()?.sceneId || null
        );
        if (!sceneId) {
          // A finished phase can have no visible story scene. Follow the
          // player-facing phase control; never set the game clock in the test.
          assert.ok(++phaseActions <= 30, 'day ' + day + ': phase actions must make progress');
          const { clockBefore, clockAfter } = await advanceStoryPhaseViaUi(page, day);
          if (clockBefore.phase !== clockAfter.phase) phaseTrace.push({ day, from: clockBefore.phase, to: clockAfter.phase });
          assert.equal((await readState()).arkiv.length, before.arkiv.length, 'a phase action does not play a story choice');
          continue;
        }
        const locator = page.locator('[data-lifestory-scene="' + sceneId + '"][data-lifestory-choice]:not([disabled])');
        const ordinary = locator.filter({ hasNot: page.locator('.civi-lifestory-action-hint') });
        const candidates = await ordinary.count() ? ordinary : locator;
        assert.ok(await candidates.count(), 'day ' + day + ': playable, non-locked choice exists in ' + sceneId);
        const selected = selectedChoices[sceneId];
        const choice = selected
          ? page.locator('[data-lifestory-scene="' + sceneId + '"][data-lifestory-choice="' + selected + '"]:not([disabled])')
          : candidates.first();
        assert.equal(await choice.count(), 1, 'day ' + day + ': expected choice is available: ' + (selected || sceneId));
        if (Object.prototype.hasOwnProperty.call(earliestSceneMinute, sceneId)) {
          const sceneClock = await readClock();
          assert.equal(sceneClock.dayIndex, day, 'authored phase uses the shared calendar day');
          assert.ok(sceneClock.currentMinutes >= earliestSceneMinute[sceneId],
            sceneId + ' must not be playable before its authored phase');
          timedScenes.add(sceneId);
        }
        const choiceId = await choice.getAttribute('data-lifestory-choice');
        assert.ok(choiceId);
        await choice.click({ timeout: 20000 });
        const after = await readState();
        assert.equal(after.arkiv.length, before.arkiv.length + 1, 'exactly one archived choice');
        assert.equal(after.arkiv.at(-1).sceneId, sceneId);
        assert.equal(after.arkiv.at(-1).valgId, choiceId);
        scenesPlayedToday++;
        trace.push({ day, scene: sceneId, choice: choiceId });

        await closeTransientDialogs(page);
        if (!(await page.locator('#civiLifestoryPanel').isVisible())) {
          await page.locator('.civi-footer button[data-category="minDag"]').click({ timeout: 20000 });
        }
        if ([9, 15, 20, 26, 29].includes(day) && scenesPlayedToday === 1) {
          const snapshot = await readState();
          const moneyBeforeReload = await readEconomy();
          const archivedChoices = snapshot.arkiv.map((row: any) => [row.sceneId, row.valgId, row.livsdag]);
          await page.reload({ waitUntil: 'load', timeout: 90000 });
          await page.waitForFunction(() => {
            const app = globalThis as any;
            const panel = app.document.getElementById('civiLifestoryPanel');
            return !!app.CivicationDayProgression?.inspect && !!app.CivicationEconomyEngine?.getEconomySnapshot &&
              !!panel?.querySelector('[data-lifestory-choice], [data-jobless-advance], [data-retail-advance], [data-lifestory-next-action], [data-lifestory-next-day]');
          }, null, { timeout: 25000 });
          const restored = await readState();
          const moneyAfterReload = await readEconomy();
          assert.deepEqual(moneyAfterReload, moneyBeforeReload,
            'reload never creates another payment or loses daily earnings on day ' + day);
          // A boot may normalize the private-history mirror or recompute
          // transient pointers; those are not lost player progress.
          assert.equal(restored.livsdag, day, 'reloading retains the life day');
          assert.deepEqual(restored.arkiv.map((row: any) => [row.sceneId, row.valgId, row.livsdag]),
            archivedChoices, 'reloading retains every actual played choice on day ' + day);
          assert.equal(restored.tidligereValg.life21_initial_focus, snapshot.tidligereValg.life21_initial_focus,
            'reloading retains the week-one personal direction');
          assert.equal(restored.tidligereValg.life21_week3_focus, snapshot.tidligereValg.life21_week3_focus,
            'reloading retains the week-three personal direction');
          for (const meter of ['penger', 'psyke', 'energi']) {
            assert.equal(restored.meters[meter], snapshot.meters[meter],
              'reloading cannot reset ' + meter + ' on day ' + day);
          }
        }
        assert.ok(++totalSteps < days * 50, 'life journey terminates without repeated scenes');
      }
      assert.ok(scenesPlayedToday > 0, 'no empty Life Story day ' + day);
      assert.equal((await readClock()).phase, 'day_end', 'the calendar closes before day ' + day + ' can roll over');
      if (day >= 22) {
        const monthState = await readState();
        const rows = monthState.arkiv.filter((row: any) =>
          row.livsdag === day && new RegExp('^wave_e_life21_d' + day + '_').test(row.sceneId));
        assert.equal(rows.length, 1, 'one authored month scene on day ' + day);
        assert.equal(monthState.privatHistorie.flagg['life21_month_d' + day], rows[0].valgId,
          'month choice persists in private history on day ' + day);
      }
      dayCounts.push(scenesPlayedToday);
      // Follow the canonical wallet and calendar, not narrative meters.
      // A seven-day salary/NAV settlement occurs on day 8 and 15; the
      // third week has been *played* at day 21 but can only be paid after
      // the next real game-clock rollover to day 22.
      const economy = await readEconomy();
      assert.equal(economy.day, day, 'calendar matches personal life day ' + day);
      if ([8, 15, 21, 22, 28, 29, 30].includes(day)) {
        const expectedCheckpoint = 1 + 7 * Math.floor((day - 1) / 7);
        assert.equal(economy.lastSettledDay, expectedCheckpoint,
          'only fully elapsed game weeks are settled on day ' + day);
        assert.ok(Number.isFinite(economy.balance), 'canonical wallet stays numeric');
        weeklyBalances.push({ day, balance: economy.balance,
          lastSettledDay: economy.lastSettledDay });
        assert.equal(new Set(economy.completedDays.map(r => r.day)).size, economy.completedDays.length,
          'one economic record per played day, including after reload');
        assert.ok(economy.completedDays.every(r => !r.career && r.net === 0),
          'no fabricated salary while unemployed');
        assert.ok(economy.completedDays.every(r => r.day >= expectedCheckpoint),
          'settled days cannot remain payable for a second time');
        assert.equal(economy.nextSettlement, false, 'no duplicate week settlement available');
      }
      if (day < 21) {
        assert.equal(await page.evaluate(() => (globalThis as any).CivicationLifePositions.getUnlockedPositions('liv_treuker').length),
          0, 'identity is not unlocked before real day-21 choice');
      }
      if (day === 21) await page.screenshot({ path: join(outputDir, 'civication-organic-21-day.png'), fullPage: true });
      if (day < days) await nextDayViaUi(page, 'organic-21-day', day);
    }
    const final = await readState();
    assert.equal(final.livsdag, days);
    if (days === 30) {
      assert.equal(final.arkiv.filter((row: any) => /^wave_e_life21_d(2[2-9]|30)_/.test(row.sceneId)).length, 9,
        'all nine month scenes played exactly once');
    }
    assert.deepEqual([...timedScenes], Object.keys(earliestSceneMinute),
      'the run plays morning-to-evening phase gates after the first three days');
    assert.ok(phaseTrace.some(step => step.day === 1 && step.from === 'morning'),
      'day 1 follows the visible phase action after the morning choices');
    assert.equal(final.rolle, 'arbeidsledig', 'voluntary personal path does not invent employment');
    assert.deepEqual(final.rolleBytter, [], 'no fabricated job transfer');
    assert.ok(final.arkiv.some((row: any) => row.sceneId === 'wave_e_life21_d21_skape_veien'
      && row.valgId === 'skaper' && row.livsdag === 21), 'the final authored choice is played and archived');
    const unlocked = await page.evaluate(() => ({
      paths: (globalThis as any).CivicationLifePositions.getUnlockedPositions('liv_treuker'),
      primary: (globalThis as any).CivicationLifePositions.getLifeContext().primary_life_position,
      job: (globalThis as any).CivicationState.getActivePosition(),
      merits: localStorage.getItem('merits_by_category')
    }));
    assert.equal(unlocked.paths.length, 1, 'one optional documented 21-day life path available');
    assert.equal(unlocked.paths[0].label, 'Skaper');
    assert.equal(unlocked.primary, null, 'life path is offered, never activated automatically');
    assert.equal(unlocked.job, null, 'no job assigned for Life Story progress');
    assert.equal(unlocked.merits, null, 'ordinary private days do not award History Go merit points');
    assert.deepEqual(weeklyBalances.map(row => row.lastSettledDay), days === 30 ? [8, 15, 15, 22, 22, 29, 29] : [8, 15, 15],
      'all completed weekly settlement checkpoints audited; never pay a partial week');
    assert.equal(weeklyBalances[0].lastSettledDay, 8);
    assert.equal(weeklyBalances[1].lastSettledDay, 15);
    assert.equal(weeklyBalances[2].lastSettledDay, 15,
      'do not settle a third week early at the end of day 21');
    assert.deepEqual(pageErrors, [], 'no browser JavaScript errors');
    if (days === 30) await page.screenshot({ path: join(outputDir, 'civication-organic-30-day.png'), fullPage: true });
    console.log('PASS: ' + days + ' actual browser days, no empty days, saved/reloaded private actions, optional documented Skaper, no synthetic job or merits.');
    return { passed: true, completedDays: dayCounts.length, totalScenes: totalSteps,
      weeklyBalances, dayCounts, phaseTrace, trace: trace.slice(-30) };
  } catch (error) {
    await page.screenshot({ path: join(outputDir, 'civication-organic-21-day-failure.png'), fullPage: true }).catch(() => {});
    console.error('Civication 21-day browser failure, recent trace:', JSON.stringify({ choices: trace.slice(-20), phases: phaseTrace.slice(-10) }));
    throw error;
  } finally {
    await context.close();
  }
}
