// Actual Civication.html UI playthrough. Fresh contexts, canonical content,
// real choice/day buttons and reloads; no production function is replaced.
import assert from 'node:assert/strict';
import { join } from 'node:path';

/** Compare persisted story values, not incidental JSON property order, and
 * report the first actual change instead of dumping 40 KB of serialized state. */
function firstStoryDifference(actual: any, expected: any, path = 'state'): { path: string; actual: any; expected: any } | null {
  if (Object.is(actual, expected)) return null;
  if (Array.isArray(actual) || Array.isArray(expected)) {
    if (!Array.isArray(actual) || !Array.isArray(expected) || actual.length !== expected.length)
      return { path: path + '.length', actual: actual?.length, expected: expected?.length };
    for (let i = 0; i < actual.length; i++) {
      const mismatch = firstStoryDifference(actual[i], expected[i], path + '[' + i + ']');
      if (mismatch) return mismatch;
    }
    return null;
  }
  if (actual && expected && typeof actual === 'object' && typeof expected === 'object') {
    for (const key of new Set([...Object.keys(actual), ...Object.keys(expected)])) {
      if (!Object.hasOwn(actual, key) || !Object.hasOwn(expected, key))
        return { path: path + '.' + key, actual: actual[key], expected: expected[key] };
      const mismatch = firstStoryDifference(actual[key], expected[key], path + '.' + key);
      if (mismatch) return mismatch;
    }
    return null;
  }
  return { path, actual, expected };
}
function assertStorySurvivesReload(actual: any, expectedJson: string, stage: string) {
  const mismatch = firstStoryDifference(actual, JSON.parse(expectedJson));
  assert.equal(mismatch, null, mismatch
    ? stage + ': persisted story mismatch at ' + mismatch.path
      + '; actual=' + String(JSON.stringify(mismatch.actual)).slice(0, 250)
      + '; expected=' + String(JSON.stringify(mismatch.expected)).slice(0, 250)
    : undefined);
}

// Opening the full history is a two-level disclosure in the live Mini UI.
// Click the visible parent first; a child <summary> inside a closed <details>
// is in the DOM but is not visible or clickable to a real player.
async function openFullHistoryViaUi(page: any) {
  const history = page.locator('details[data-lifestory-disclosure="history"]');
  const parentSummary = history.locator(':scope > summary');
  if (!(await parentSummary.isVisible().catch(() => false))) {
    const popupClose = page.locator('#civiSectionPopup.is-open button[data-civi-popup-close]').first();
    if (await popupClose.isVisible().catch(() => false)) await popupClose.click();
    await page.locator('.civi-footer button[data-category="minDag"]').click();
  }
  await parentSummary.waitFor({ state: 'visible', timeout: 20000 });
  if (!(await history.evaluate((el: { open?: boolean }) => el.open))) {
    await parentSummary.click();
  }
  const full = page.locator('details[data-lifestory-symposium]');
  const fullSummary = full.locator(':scope > summary');
  await fullSummary.waitFor({ state: 'visible', timeout: 20000 });
  if (!(await full.evaluate((el: { open?: boolean }) => el.open))) {
    await fullSummary.click();
  }
}

// One browser day through real controls. No direct writes to the game clock
// and no test invocation of the phase-advance API.
export const queuedPointerFallbacks: { scenario: string; day: number; mailId: string }[] = [];

// Follow the authoritative phase gate through visible UI; never set time.
export async function reachStoryPhaseViaUi(page: any, scenarioId: string) {
  await page.waitForFunction(() => typeof (globalThis as any).CivicationDayProgression?.inspectStoryClock === 'function', null, { timeout: 90000 });
  const day = await page.evaluate(() => Number((globalThis as any).CivicationCalendar?.getClock?.().dayIndex));
  await nextDayViaUi(page, scenarioId, day, true);
}

export async function nextDayViaUi(page: any, scenarioId: string, day: number, storyPhaseOnly = false) {
  const trace: string[] = [];
  let lastFingerprint = '';
  let unchangedSteps = 0;
  let lastMinute = -1;
  let phaseInteraction = false;
  for (let step = 0; step < 55; step++) {
    const before = await page.evaluate(() => {
      const app = globalThis as any;
      return {
        day: Number(app.CivicationCalendar?.getClock?.().dayIndex),
        phase: app.CivicationCalendar?.getPhase?.(),
        story: app.CivicationLifestoryState?.load?.(),
        next: app.CivicationNextActionSelector?.getCurrent?.(),
        blocking: app.CivicationDayProgression?.inspect?.()?.blockingReason,
        minute: Number(app.CivicationCalendar?.getClock?.().currentMinutes),
        rhythm: app.CivicationDayProgression?.inspectStoryClock?.(),
        canAdvance: app.CivicationDayProgression?.inspect?.()?.canAdvance
      };
    });
    if (before.day === day && before.rhythm) {
      assert.ok(Number.isFinite(before.minute) && before.minute >= lastMinute,
        `${scenarioId}: actual clock cannot rewind on the same day`);
      lastMinute = before.minute;
    }
    if (storyPhaseOnly) {
      assert.equal(before.day, day, `${scenarioId}: story-phase advancement cannot roll the day`);
      if (!before.rhythm?.needsAdvance) {
        if (phaseInteraction) {
          // A resolved inbox can remain open on top of the now-playable
          // scene. Use its real close control, not a forced story click.
          const popup = page.locator('#civiSectionPopup.is-open button[data-civi-popup-close]').first();
          if (await popup.isVisible().catch(() => false)) await popup.click({ timeout: 12000 });
          await page.locator('.civi-footer button[data-category="minDag"]').click({ timeout: 20000 });
        }
        return;
      }
      phaseInteraction = true;
      assert.equal(before.story?.dagFerdig, false);
      if (before.canAdvance === true) {
        const popup = page.locator('#civiSectionPopup.is-open button[data-civi-popup-close]').first();
        if (await popup.isVisible().catch(() => false)) await popup.click({ timeout: 12000 });
        const modalClose = page.locator('#civiNextActionModal.is-open button[data-civi-next-action-close]').first();
        if (await modalClose.isVisible().catch(() => false)) await modalClose.click({ timeout: 12000 });
        await page.locator('.civi-footer button[data-category="minDag"]').click({ timeout: 20000 });
        const gate = page.locator('[data-lifestory-story-clock]:visible').first();
        await gate.waitFor({ state: 'visible', timeout: 20000 });
        await gate.click({ timeout: 20000 });
        await page.waitForFunction(({ phase, minute }: any) => {
          const app = globalThis as any;
          return app.CivicationCalendar?.getPhase?.() !== phase
            || Number(app.CivicationCalendar?.getClock?.().currentMinutes) > minute;
        }, { phase: before.phase, minute: before.minute }, { timeout: 30000 });
        const after = await page.evaluate(() => {
          const app = globalThis as any;
          return { day: Number(app.CivicationCalendar?.getClock?.().dayIndex),
            minute: Number(app.CivicationCalendar?.getClock?.().currentMinutes),
            archive: app.CivicationLifestoryState?.load?.()?.arkiv };
        });
        assert.equal(after.day, day);
        assert.ok(after.minute >= before.minute);
        assert.deepEqual(after.archive, before.story.arkiv, 'phase control cannot consume a story choice');
        continue;
      }
      assert.ok(before.next && !before.next.canStartNewDay, `${scenarioId}: blocked story phase must expose actual inbox action`);
    } else if (before.day === day && before.rhythm?.eveningChoice && before.blocking === 'evening_choice_required') {
      const popup = page.locator('#civiSectionPopup.is-open button[data-civi-popup-close]').first();
      if (await popup.isVisible().catch(() => false)) await popup.click({ timeout: 12000 });
      await page.locator('.civi-footer button[data-category="minDag"]').click({ timeout: 20000 });
      const finish = page.locator('[data-lifestory-finish-evening]:visible').first();
      await finish.click({ timeout: 20000 });
      await page.waitForFunction(() => (globalThis as any).CivicationCalendar?.getPhase?.() === 'day_end', null, { timeout: 30000 });
      continue;
    }
    if (scenarioId === 'earned-museum-21-day' && day >= 9) {
      // Observe the real engine and rendered controls. Keep a compact trail
      // without changing mail/day state, and fail on genuine unchanged action
      // cycles instead of spending 55 UI clicks on the same stale mail.
      const ui = await page.evaluate(() => {
        const app = globalThis as any;
        const inspect = app.CivicationDayProgression?.inspect?.() || {};
        const panel = app.document.getElementById('civiNextActionModal');
        return {
          phase: app.CivicationCalendar?.getPhase?.(),
          reason: inspect.reason, blockingReason: inspect.blockingReason,
          openItems: inspect.openItemsInPhase,
          pendingId: inspect.pendingItem?.id || null,
          queuedId: inspect.nextQueuedItem?.id || null,
          activeAction: app.CivicationNextActionSelector?.getCurrent?.(),
          answerInFlight: app.CivicationNextActionUI?.isAnswerInFlight?.(),
          lastAnswerOutcome: app.CivicationNextActionUI?.getLastAnswerOutcome?.(),
          runtimeRow: (() => {
            const mailId = app.CivicationNextActionSelector?.getCurrent?.()?.id;
            const row = app.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items?.find(
              (item: any) => item?.event?.id === mailId
            );
            if (!row) return null;
            return {
              status: row.status, slot: row.slot,
              eventSource: row.event?.source_type,
              eventType: row.event?.mail_type,
              choiceId: row.choice_id || null,
              taskPayload: !!row.event?.task_payload,
              taskId: row.event?.task_id || null,
              mailStatus: app.CivicationMailEngine?.getMail?.(mailId)?.status || null
            };
          })(),
          buttons: [...(panel?.querySelectorAll?.('button') || [])].filter((b: any) =>
            [...b.attributes].some((a: any) => a.name.startsWith('data-civi-next-action'))
          ).slice(0, 5).map((b: any) => ({
            name: [...b.attributes].find((a: any) => a.name.startsWith('data-civi-next-action'))?.name,
            disabled: b.disabled,
            id: b.getAttribute('data-mail-id'),
            label: b.textContent?.trim()?.slice(0, 60)
          }))
        };
      });
      const fp = JSON.stringify({
        phase: ui.phase, reason: ui.reason, blocking: ui.blockingReason,
        open: ui.openItems, pending: ui.pendingId, queued: ui.queuedId,
        action: ui.activeAction?.id, status: ui.activeAction?.status
      });
      trace.push(fp);
      unchangedSteps = fp === lastFingerprint ? unchangedSteps + 1 : 0;
      lastFingerprint = fp;
      if (step === 0 || step % 5 === 0 || unchangedSteps === 4) {
        console.warn('Civication museum continuation diagnostic',
          JSON.stringify({ scenarioId, day, step, unchangedSteps, ui }));
      }
      if (unchangedSteps >= 7) {
        throw Error(`${scenarioId}: unchanged phase/mail loop on day ${day}: ${JSON.stringify({
          recent: trace.slice(-10), ui
        })}`);
      }
    }
    // Capture the authentic browser state when a role mail keeps recycling.
    // This is observation only: no synthetic dispatch, forced phase, or state write.
    if (scenarioId === 'earned-museum-21-day' && day === 8 &&
        [0, 2, 4, 8, 12, 18, 25, 40, 50].includes(step)) {
      const ui = await page.evaluate(() => {
        const app = globalThis as any;
        const panel = app.document.getElementById('civiNextActionModal');
        const pending = app.CivicationDayProgression?.inspect?.();
        const current = app.CivicationNextActionSelector?.getCurrent?.();
        const mail = current?.id ? app.CivicationMailEngine?.getMail?.(current.id) : null;
        return {
          phase: app.CivicationCalendar?.getPhase?.(),
          pending: pending?.pendingItem, queued: pending?.nextQueuedItem,
          inspection: { reason: pending?.reason, blockingReason: pending?.blockingReason,
            openItemsInPhase: pending?.openItemsInPhase },
          current,
          mail: mail && { status: mail.status, resolved: mail.resolved,
            archived: mail.archived, choiceCount: mail.event?.choices?.length },
          controls: [...(panel?.querySelectorAll?.('button') || [])].map((b: any) => ({
            action: [...b.attributes].filter((a: any) => a.name.startsWith('data-civi-next-action')).map((a: any) => a.name),
            disabled: b.disabled, text: b.textContent?.trim().slice(0, 60)
          })).slice(0, 8)
        };
      });
      console.warn('Civication museum day-8 action diagnostic', JSON.stringify({step, ui}));
    }
    if (before.day === day + 1) {
      assert.equal(before.story.kalenderDag, day + 1, `${scenarioId}: calendar/story day remain synchronized`);
      // The calendar updates before next-day queue delivery finishes. The
      // actual Start ny dag handler must dismiss its inbox and reveal Min dag;
      // never repair this in the test by closing the popup or force-clicking.
      await page.locator('#civiSectionPopup.is-open').waitFor({ state: 'hidden', timeout: 30000 });
      await page.locator('#civiLifestoryPanel').waitFor({ state: 'visible', timeout: 10000 });
      return;
    }
    assert.equal(before.day, day, `${scenarioId}: only one calendar rollover`);
    if (!storyPhaseOnly) assert.equal(before.story?.dagFerdig, true, `${scenarioId}: unfinished Life Story cannot roll over`);

    if (before.next && !before.next.canStartNewDay) {
      // Visit the canonical answer surface, including queued mail and task
      // gates. An actual pending mail cannot be bypassed by this helper.
      const modal = page.locator('#civiNextActionModal.is-open');
      // A prior inbox popup may leave an is-open action card in the DOM
      // while its parent sheet is hidden. DOM presence is not visibility.
      // Reopen the real inbox surface before trying to click its controls.
      if (!(await modal.isVisible().catch(() => false))) {
        await page.locator('[data-lifestory-next-action], #civiTopActionCard [data-civi-top-action], [data-civi-open-next-action]').first().click({ timeout: 12000 });
        await modal.waitFor({ state: 'visible', timeout: 12000 });
      }
      const queued = modal.locator('[data-civi-next-action-open-queued]').first();
      const task = modal.locator('[data-civi-next-action-task]').first();
      const answer = modal.locator('[data-civi-next-action-answer]').first();
      const acknowledge = modal.locator('[data-civi-next-action-acknowledge]').first();
      if (await queued.count()) {
        const mailId = String(await queued.getAttribute('data-mail-id') || '');
        try {
          // Playwright retries detached nodes when an inbox render races a click.
          // Never dispatch a synthetic event or bypass the actual UI.
          await queued.click({ timeout: 12000 });
        } catch (error) {
          const after = await page.evaluate(() => ({
            day: Number((globalThis as any).CivicationCalendar?.getClock?.().dayIndex),
            next: (globalThis as any).CivicationNextActionSelector?.getCurrent?.()
          }));
          // A queued action can turn into its actual mail/task during
          // async delivery without changing the mail ID. Re-query real UI
          // controls rather than clicking a detached node or dispatching
          // a synthetic event. An unchanged visible queued button that cannot
          // be clicked after Playwright retries is still a hard failure.
          const queuedStillPresent = await modal.locator('[data-civi-next-action-open-queued][data-mail-id="' + mailId + '"]').count();
          console.warn('Civication queued-button rerender', JSON.stringify({
            scenarioId, day, mailId, queuedStillPresent, next: after.next?.id || null,
            currentType: after.next?.type || after.next?.source || null
          }));
          if (after.day !== before.day ||
              !after.next ||
              String(after.next.id || '') !== mailId ||
              after.next.canStartNewDay ||
              !queuedStillPresent) continue;
          // No UI workaround may conceal a genuinely blocked action.
          throw error;
        }
      }
      else if (await task.count()) await task.click();
      else if (await acknowledge.count()) {
        // Real player acknowledgement of the read-only day summary, not a
        // synthetic progression or test-only bypass of the mail runtime.
        assert.equal(before.next?.phase, 'day_end');
        assert.ok(['day_summary', 'score_summary', 'role_progress_summary', 'sleep_or_recovery', 'carryover'].includes(before.next?.slot),
          'only a known day-end summary can be acknowledged');
        assert.equal((before.next?.choices || []).length, 0);
        await acknowledge.click({ timeout: 12000 });
      }
      else if (await answer.count()) {
        await answer.click();
        // A Playwright click only waits for DOM dispatch, not for the async
        // Civication mail/day answer to finish. Do not re-click the same
        // decision while its real engine promise is still in flight.
        // A permanently hung answer remains a hard timeout, never a waiver.
        await page.waitForFunction(
          () => (globalThis as any).CivicationNextActionUI?.isAnswerInFlight?.() !== true,
          null,
          { timeout: 30000 }
        );
        if (scenarioId === 'earned-renholder-week') {
          // The earned-job acceptance must not silently retry the same rejected
          // mail dozens of times. Observe the real UI/runtime; never mark it
          // answered or advance the day on behalf of the player.
          const result = await page.evaluate(() => {
            const app = globalThis as any;
            const outcome = app.CivicationNextActionUI?.getLastAnswerOutcome?.() || null;
            if (outcome?.ok !== false) return null;
            const id = String(outcome.mailId || '');
            const row = app.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items?.find(
              (item:any) => String(item?.event?.id || '') === id
            );
            const rt = app.CivicationDailyMailBuilder?.inspect?.()?.runtime;
            const sourceId = String(row?.event?.source_mail_id || '');
            const duplicate = app.CivicationMailEngine?.getInbox?.()?.find((m:any)=>
              String(m?.event?.source_mail_id || m?.event?.id || '') === sourceId);
            return {outcome,day:app.CivicationCalendar?.getClock?.()?.dayIndex,
              storyDay:app.CivicationLifestoryState?.load?.()?.kalenderDag,
              runtimeDay:rt?.calendar_day,runtimeInstanceKey:rt?.runtime_instance_key,
              current:app.CivicationNextActionSelector?.getCurrent?.()?.id,
              runtimeStatus:row?.status,threadKey:row?.event?.thread_key,sourceId,
              inboxPresent:!!app.CivicationMailEngine?.getMail?.(id),
              otherInboxSource:duplicate?.event?.id||null,
              otherInboxThread:duplicate?.event?.thread_key||null};
          });
          if (result) throw Error(`${scenarioId}: rejected real UI mail answer: ${JSON.stringify(result)}`);
        }
      }
      else throw Error(`${scenarioId}: no player answer for ${JSON.stringify(before.next)}`);
      await page.waitForTimeout(160);
      continue;
    }

    assert.equal(storyPhaseOnly, false, 'story-phase helper cannot trigger day rollover');
    const close = page.locator('#civiNextActionModal.is-open button[data-civi-next-action-close]').first();
    // The next-action modal can disappear during an asynchronous re-render
    // between DOM lookup and click. An already-dismissed modal is not a gate.
    if (await close.isVisible().catch(() => false)) {
      try {
        await close.click({ timeout: 2000 });
      } catch (error) {
        if (await close.isVisible().catch(() => false)) throw error;
      }
    }
    // Next-action resolution can leave the Personlig/Innboks popup over Min dag.
    // Use its real day-advance action when visible; otherwise close the popup
    // before clicking the regular day button. Never force-click through overlays.
    const popupAdvance = page.locator('#civiSectionPopup.is-open [data-civi-next-action-advance]').first();
    if (await popupAdvance.isVisible().catch(() => false)) {
      // The real day-advance click can schedule a page navigation on the
      // final authored day. Do not turn Playwright's navigation wait into a
      // false failure after the user click has already been dispatched.
      // The canonical calendar/story rollover is checked below, so this
      // does not skip a pending mail, task, or day-progress requirement.
      await popupAdvance.click({ timeout: 12000, noWaitAfter: true });
    } else {
      const popupClose = page.locator('#civiSectionPopup.is-open button[data-civi-popup-close]').first();
      if (await popupClose.isVisible().catch(() => false)) await popupClose.click({ timeout: 12000 });
      // A real mail may be queued between the initial gate check and this
      // click. Follow the new player-visible action, not a force-click.
      try {
        await page.locator('[data-lifestory-next-day]').click({ timeout: 12000 });
      } catch (error) {
        const changed = await page.evaluate(() => {
          const app = globalThis as any;
          return {
            day: Number(app.CivicationCalendar?.getClock?.().dayIndex),
            next: app.CivicationNextActionSelector?.getCurrent?.(),
            blocking: app.CivicationDayProgression?.inspect?.()?.blockingReason,
            disabled: !!app.document.querySelector('[data-lifestory-next-day]:disabled')
          };
        });
        if (changed.day === day + 1 || (changed.day === day && changed.disabled &&
            changed.next && changed.next.canStartNewDay !== true)) {
          console.warn('Civication newly queued mail during day advance', JSON.stringify({
            scenarioId, day, actionId: changed.next?.id || null, blocking: changed.blocking
          }));
          continue;
        }
        throw error;
      }
    }
    await page.waitForTimeout(180);
    const after = await page.evaluate(() => ({
      day: Number((globalThis as any).CivicationCalendar?.getClock?.().dayIndex),
      phase: (globalThis as any).CivicationCalendar?.getPhase?.(),
      next: (globalThis as any).CivicationNextActionSelector?.getCurrent?.(),
      blocking: (globalThis as any).CivicationDayProgression?.inspect?.()?.blockingReason
    }));
    if (after.day !== day && after.day !== day + 1) throw Error(`${scenarioId}: calendar jumped from day ${day} to ${after.day}`);
    if (after.day === day && after.phase === before.phase && !after.next) {
      throw Error(`${scenarioId}: calendar stuck: ${JSON.stringify({ before: { phase: before.phase, blocking: before.blocking }, after })}`);
    }
  }
  throw Error(`${scenarioId}: more than 55 real UI actions on calendar day ${day}; ${JSON.stringify(trace.slice(-18))}`);
}

export default async function verifyArbeidsledig(browser: any, origin: string, outputDir: string) {
  const cases: any[] = [
    { id: 'musikk_booket', route: 'musikk', choices: { d7_musikk_videre: 'rolleflaten' } },
    { id: 'musikk_avslaatt', route: 'musikk', choices: { d5_booker: 'avsta' } },
    { id: 'musikk_sen_prove', route: 'musikk', choices: { d3_mira_telefon: 'lytte_forst', d4_mira_lyttingen: 'prove_dag6' } },
    { id: 'miljo_avbrutt', route: 'miljo', choices: { d5_amir_oppmotet: 'ga_hjem', d7_miljo_videre: 'rolleflaten' } },
    { id: 'kunnskap_referanse_utsatt', route: 'kunnskap', choices: { soknad_01_hullet: 'referanse', d2_referansen_venter: 'vent', d3_soknad_uten_svar: 'send_na', meldekort_01_fristen: 'utsett', d2_frist_stress: 'utsett_igjen' } },
    { id: 'prosjekt_laaset', route: 'prosjekt', suggestion: 'Sideprosjektbygger', choices: { d7_prosjekt_videre: 'naeringsliv_sideprosjektbygger' } },
    { id: 'skape_sen', route: 'skape', suggestion: 'Skrivebordspoet', choices: { d3_skape_invitasjon: 'dag6', d7_skape_videre: 'litteratur_skrivebordspoet' } },
    { id: 'fellesskap_uten_vakt', route: 'fellesskap', suggestion: 'Klubbmenneske', choices: { d4_fellesskap_moetet: 'avgrens', d7_fellesskap_videre: 'sport_klubbmenneske' } },
    { id: 'byhistorie_avslaatt', route: 'byhistorie', suggestion: 'Lokalhistoriker', choices: { d3_byhistorie_invitasjon: 'egen_tid', d7_byhistorie_videre: 'historie_lokalhistoriker' } },
    { id: 'utforsking_null', route: 'utforsking', suggestion: 'Folkeforsker', choices: { d4_utforsking_moetet: 'avgrens', d7_utforsking_videre: 'vitenskap_folkeforsker' } },
    { id: 'kultur_sen', route: 'kultur', suggestion: 'Filmklubbmenneske', choices: { d3_kultur_invitasjon: 'dag6', d7_kultur_videre: 'film_tv_filmklubbmenneske' } },
    { id: 'prosjekt_valgt', route: 'prosjekt', suggestion: 'Sideprosjektbygger', activate: true, choices: { d7_prosjekt_videre: 'naeringsliv_sideprosjektbygger' } },
    { id: 'mira_videre_spilt', route: 'musikk', suggestion: 'Frilansmusiker', activate: true, continue: true, choices: { d7_musikk_videre: 'rolleflaten' } },
    { id: 'lea_sideprosjekt_videre', route: 'prosjekt', suggestion: 'Sideprosjektbygger', activate: true, continue: true, continuation: 'sideprosjekt_med_lea', nextContinuation: 'frilans_neste_steg', nextRole: 'Frilanser', expectedOpening: 'd8_sideprosjekt_uten_mote', choices: { d3_prosjekt_invitasjon: 'egen_tid', d7_prosjekt_videre: 'naeringsliv_sideprosjektbygger', d8_sideprosjekt_uten_mote: 'egen_tid' } },
    { id: 'lea_frilans_videre', route: 'prosjekt', suggestion: 'Frilanser', activate: true, continue: true, continuation: 'frilans_med_lea', nextContinuation: 'grunder_neste_steg', nextRole: 'Gründerdrømmer', expectedOpening: 'd8_frilans_etter_samtalen', choices: { d3_prosjekt_invitasjon: 'dag6', d6_prosjekt_moetet: 'avgrens', d7_prosjekt_videre: 'naeringsliv_frilanser', d9_frilans_forberedelse: 'avlys', d11_grunder_nytt_sporsmal: 'avsta' } },
    { id: 'lea_grunder_videre', route: 'prosjekt', suggestion: 'Gründerdrømmer', activate: true, continue: true, continuation: 'grunder_med_lea', nextContinuation: 'sideprosjekt_neste_steg', nextRole: 'Sideprosjektbygger', expectedOpening: 'd8_grunder_etter_modellen', choices: { d7_prosjekt_videre: 'naeringsliv_grunderdrommer' } },
    { id: 'mira_videre_avlyst', route: 'musikk', suggestion: 'Frilansmusiker', activate: true, continue: true, choices: { d5_booker: 'avsta', d7_musikk_videre: 'rolleflaten', d9_mira_forberedelse: 'avlys' } },
    { id: 'arvid_videre_gjennomfort', route: 'miljo', suggestion: 'Gangster', activate: true, continue: true, continuation: 'miljo_med_arvid', nextContinuation: 'miljo_navnet_ditt', expectedOpening: 'd8_arvid_etter_oppdraget', choices: { d7_miljo_videre: 'rolleflaten', d9_arvid_praten: 'lov', d10_arvid_loftet: 'rett', d11_arvid_med_kontakt: 'navn', d12_arvid_navnet: 'la_staa', d13_arvid_forventningen: 'rett' } },
    { id: 'arvid_videre_avbrutt', route: 'miljo', suggestion: 'Gangster', activate: true, continue: true, continuation: 'miljo_med_arvid', nextContinuation: 'miljo_navnet_ditt', expectedOpening: 'd8_arvid_etter_avbruddet', choices: { d5_amir_oppmotet: 'ga_hjem', d7_miljo_videre: 'rolleflaten', d9_arvid_praten: 'ga', d10_arvid_etter_praten: 'avstand', d11_arvid_med_avstand: 'kontakt', d12_arvid_avklaringen: 'nei' } },
    { id: 'arvid_videre_avstand', route: 'miljo', suggestion: 'Gangster', activate: true, continue: true, continuation: 'miljo_med_arvid', nextContinuation: 'miljo_navnet_ditt', expectedOpening: 'd8_arvid_etter_avstanden', choices: { d4_amir_rammen: 'trekk_deg', d5_amir_uten_oppmote: 'avstand', d7_miljo_videre: 'rolleflaten', d8_arvid_etter_avstanden: 'avstand', d10_arvid_uten_prat: 'avstand', d11_arvid_med_avstand: 'avstand' } }
  ];
  const representatives: Record<string, any> = {
    lea_sideprosjekt_videre: { type: 'lea', id: 'jens_jacob_jensen_myrens', name: 'Jens Jacob Jensen' },
    lea_frilans_videre: { type: 'lea', id: 'peter_emil_steen', name: 'Peter Emil Steen' },
    mira_videre_spilt: { type: 'mira', id: 'bugge_wesseltoft', name: 'Bugge Wesseltoft' },
    mira_videre_avlyst: { type: 'mira', id: 'mari_boine', name: 'Mari Boine' },
    arvid_videre_gjennomfort: { type: 'amir', id: 'attila_horvath', name: 'Attila Horvath' },
    arvid_videre_avbrutt: { type: 'amir', id: 'sossen_krohg', name: 'Sossen Krohg' }
  };
  const reports: any[] = [];
  const failures: any[] = [];
  // Optional narrow diagnostic replay. Production and normal full CI run all cases.
  const focusId = process.env.CIVICATION_ARBEIDSL_FOCUS || '';
  if (focusId) assert.ok(cases.some((c: any) => c.id === focusId), 'Unknown focused scenario ' + focusId);
  const selectedCases = focusId ? cases.filter((c: any) => c.id === focusId) : cases;
  for (const scenario of selectedCases) {
    const representative = representatives[scenario.id];
    const context = await browser.newContext({ viewport: scenario.id === 'musikk_booket' ? { width: 1024, height: 768 } : { width: 390, height: 844 } });
    if (representative) await context.addInitScript((person: any) => {
      if (!localStorage.getItem('arbeidsledig_browser_people_seeded')) {
        localStorage.setItem('people_collected', JSON.stringify({ [person.id]: true }));
        localStorage.setItem('arbeidsledig_browser_people_seeded', '1');
      }
    }, representative);
    if (scenario.activate) await context.addInitScript(() => {
      // Fixture data before boot; all role choices still use real UI/API.
      if (!localStorage.getItem('arbeidsledig_browser_merits_seeded')) {
        localStorage.setItem('merits_by_category', JSON.stringify({ by: { points: 5 }, naeringsliv: { points: 85 }, musikk: { points: 85 }, subkultur: { points: 60 } }));
        localStorage.setItem('arbeidsledig_browser_merits_seeded', '1');
      }
    });
    const page = await context.newPage();
    const errors: string[] = [];
    const trace: any[] = [];
    page.on('pageerror', (error: Error) => errors.push(error.message));
    try {
      await page.goto(`${origin}/Civication.html`, { waitUntil: 'load' });
      await page.waitForFunction(() => !!(globalThis as any).CivicationLifestoryUI?.getCurrentSceneInfo?.());
      await page.waitForFunction(() => {
        const app = globalThis as any;
        return app.document.body.classList.contains('civi-mini-mode') && app.HG_CiviEngine && app.CivicationLifePositions?.getLifeContext;
      });
      const readState = () => page.evaluate(() => (globalThis as any).CivicationLifestoryState.load());
      let state: any = await readState();
      if (representative) {
        await page.waitForFunction((person: any) => (globalThis as any).CivicationLifestoryState.load().personRepresentanter?.[person.type]?.personId === person.id, representative);
        state = await readState();
        assert.equal(state.personRepresentanter[representative.type].navn, representative.name);
      }
      assert.equal(state.rolle, 'arbeidsledig');
      assert.equal(state.dag, 1);
      let guard = 0;
      const reloadedDays = new Set<number>();
      while (true) {
        state = await readState();
        if (state.dagFerdig) {
          if (state.dag === 7) break;
          await nextDayViaUi(page, scenario.id, state.dag);
          continue;
        }
        await reachStoryPhaseViaUi(page, scenario.id);
        const sceneId = await page.evaluate(() => (globalThis as any).CivicationLifestoryUI.getCurrentSceneInfo().sceneId);
        const choices = page.locator(`[data-lifestory-scene="${sceneId}"]`);
        let choiceId = scenario.choices[sceneId] || (sceneId === 'd2_en_retning' ? scenario.route : null);
        if (!choiceId) {
          // Keep this playthrough in Min dag; navigation actions have their
          // independent action contract test. All story choices are genuine.
          const eligible = choices.filter({ hasNot: page.locator('.civi-lifestory-action-hint') });
          choiceId = await (await eligible.count() ? eligible.first() : choices.first()).getAttribute('data-lifestory-choice');
        }
        assert.ok(choiceId);
        await page.locator(`[data-lifestory-scene="${sceneId}"][data-lifestory-choice="${choiceId}"]`).click();
        const after: any = await readState();
        assert.equal(after.arkiv.length, state.arkiv.length + 1, `${scenario.id}/${sceneId}: one choice, one archive event`);
        assert.equal(after.arkiv.at(-1).sceneId, sceneId);
        assert.equal(after.arkiv.at(-1).valgId, choiceId);
        if (choiceId === 'rolleflaten' || (scenario.suggestion && sceneId === `d7_${scenario.route}_videre`)) {
          await page.locator('#civiSectionPopup [data-civi-life-position]').waitFor({ state: 'visible' });
          // A profile update may render the parent job card after the child
          // profile. The open profile must survive that actual event path.
          await page.evaluate(async () => {
            const app = globalThis as any;
            app.dispatchEvent(new app.Event('updateProfile'));
            await new Promise(resolve => app.requestAnimationFrame(() => app.requestAnimationFrame(resolve)));
          });
          await page.locator('#civiSectionPopup [data-civi-life-position]').waitFor({ state: 'visible' });
          assert.equal(await page.locator('#civiSectionPopup [data-civi-life-position]').count(), 1);
          assert.equal(await page.evaluate(() => (globalThis as any).CivicationState.getActivePosition()), null);
          assert.equal(await page.evaluate(() => (globalThis as any).CivicationLifePositions.getLifeContext().primary_life_position), null);
          if (scenario.suggestion) {
            const suggestion = page.locator('#civiSectionPopup [data-civi-life-suggestion]');
            assert.ok((await suggestion.innerText()).includes(scenario.suggestion));
            if (scenario.activate) {
              const select = page.locator('#civiLifePositionSelect');
              await select.selectOption('by|Byvandrer');
              const activate = page.locator('#civiSectionPopup [data-civi-life-suggestion-activate]');
              await activate.click();
              await page.waitForFunction((label: string) => (globalThis as any).CivicationLifePositions.getLifeContext().primary_life_position?.label === label, scenario.suggestion);
              const life = await page.evaluate(() => (globalThis as any).CivicationLifePositions.getLifeContext());
              assert.equal(life.employment.formal_status, 'no_formal_job');
              assert.ok(life.active_life_positions.some((p: any) => p.label === 'Byvandrer'));
              assert.ok(life.active_life_positions.some((p: any) => p.label === scenario.suggestion));
              const snapshot = await page.evaluate(() => (globalThis as any).CivicationNarrativeSceneSource.getActivationSnapshot({ active: null }));
              assert.ok(snapshot.matched_stream_ids.includes(scenario.route === 'musikk' ? 'musikk_frilansmusiker_stream' : scenario.route === 'miljo' ? 'subkultur_gangster_stream' : scenario.suggestion === 'Frilanser' ? 'naeringsliv_frilanser_stream' : scenario.suggestion === 'Gründerdrømmer' ? 'naeringsliv_grunderdrommer_stream' : 'naeringsliv_sideprosjektbygger_stream'));
            } else {
              assert.ok((await suggestion.innerText()).includes('Ikke tilgjengelig ennå'));
              assert.equal(await suggestion.locator('[data-civi-life-suggestion-activate]').count(), 0);
            }
          }
          await page.locator('#civiSectionPopup button[data-civi-popup-close]').click();
        }
        // A real action can leave Min dag (career on day 7). Return through
        // the user's footer so the next story choice stays reachable.
        await page.locator('.civi-footer button[data-category="minDag"]').click();
        trace.push({ day: state.dag, phase: state.fase, sceneId, choiceId });
        if ([2, 5, 6].includes(after.dag) && !reloadedDays.has(after.dag)) {
          reloadedDays.add(after.dag);
          const before = JSON.stringify(after);
          await page.reload({ waitUntil: 'load' });
          await page.waitForFunction(() => !!(globalThis as any).CivicationLifestoryUI?.getCurrentSceneInfo?.());
          assert.equal(JSON.stringify(await readState()), before, `${scenario.id}: reload on day ${after.dag} preserves story`);
        }
        assert.ok(++guard < 250, `${scenario.id}: week terminates`);
      }
      assert.equal(reloadedDays.size, 3);
      assert.ok(state.tidligereValg.arbeidsledig_uke_avsluttet);
      assert.equal(new Set(state.spilteScener).size, state.spilteScener.length);
      if (scenario.id === 'musikk_booket') assert.ok(state.spilteScener.includes('d6_spillejobben'));
      if (scenario.id === 'musikk_avslaatt') assert.ok(!state.spilteScener.includes('d6_spillejobben'));
      if (scenario.id === 'musikk_sen_prove') assert.ok(state.spilteScener.includes('d6_sen_prove') && !state.spilteScener.includes('d4_mira_proven'));
      if (scenario.id === 'miljo_avbrutt') assert.ok(state.tidligereValg.amir_oppdrag_avbrutt && !state.tidligereValg.amir_oppdrag_gjennomfort);
      if (scenario.id === 'kunnskap_referanse_utsatt') assert.ok(state.spilteScener.includes('d3_soknad_uten_svar') && !state.spilteScener.includes('d3_soknad_svar') && state.spilteScener.includes('d3_nav_etter_fristen'));
      if (scenario.id === 'byhistorie_avslaatt') assert.ok(!state.spilteScener.includes('d4_byhistorie_moetet') && !state.spilteScener.includes('d6_byhistorie_moetet') && !state.tidligereValg.byhistorie_mote_gjennomfort);
      if (scenario.id === 'skape_sen' || scenario.id === 'kultur_sen') assert.ok(!state.spilteScener.includes(`d4_${scenario.route}_moetet`) && state.spilteScener.includes(`d6_${scenario.route}_moetet`));
      if (scenario.continue) {
        const weekArchive = JSON.stringify(state.arkiv);
        const archiveLength = state.arkiv.length;
        const chapterId = scenario.continuation || 'musikk_med_mira';
        const badge = scenario.route === 'prosjekt' ? 'naeringsliv' : scenario.route === 'miljo' ? 'subkultur' : 'musikk';
        const roleLabel = scenario.suggestion;
        await page.locator(`[data-lifestory-continue="${chapterId}"]`).click();
        await page.waitForFunction(() => (globalThis as any).CivicationLifestoryState.load().dag === 8);
        state = await readState();
        assert.equal(state.fortsettelseId, chapterId,
          `${scenario.id}: selected continuation must be committed before day 8`);
        assert.equal(state.kapittelArkiv?.length, 1,
          `${scenario.id}: completed chapter is archived before day 8`);
        assert.equal(state.kalenderDag, await page.evaluate(() => (globalThis as any).CivicationCalendar.getClock().dayIndex),
          `${scenario.id}: chapter and shell share one calendar day`);
        const frozenEnding = JSON.stringify(state.kapittelArkiv[0]);
        const pending = await page.evaluate(() => (globalThis as any).CivicationLifestoryUI.getCurrentSceneInfo().sceneId);
        assert.equal(pending, scenario.expectedOpening || (scenario.id === 'mira_videre_spilt' ? 'd8_mira_etter_settet' : 'd8_mira_uten_sett'));
        assert.equal(JSON.stringify(state.arkiv), weekArchive);
        // Change the primary life position through the real profile, reload
        // while paused, then restore it through the same player control.
        await openFullHistoryViaUi(page);
        await page.locator('[data-lifestory-symposium] [data-lifestory-life-profile]').click();
        await page.locator('#civiLifePositionSelect').selectOption('by|Byvandrer');
        await page.locator('#civiSectionPopup button[data-civi-popup-close]').click();
        await page.locator('.civi-footer button[data-category="minDag"]').click();
        await page.locator('[data-lifestory-paused]').waitFor();
        assert.equal(await page.locator('[data-lifestory-choice]').count(), 0);
        const paused = JSON.stringify(await readState());
        await page.reload({ waitUntil: 'load' });
        await page.locator('[data-lifestory-paused]').waitFor();
        await page.waitForFunction(() => !!(globalThis as any).CivicationLifePositions?.getLifeContext);
        assertStorySurvivesReload(await readState(), paused, scenario.id + ': paused profile');
        await page.locator('[data-lifestory-paused] [data-lifestory-life-profile]').click();
        await page.locator('#civiLifePositionSelect').selectOption(`${encodeURIComponent(badge)}|${encodeURIComponent(roleLabel)}`);
        await page.locator('#civiSectionPopup button[data-civi-popup-close]').click();
        await page.locator('.civi-footer button[data-category="minDag"]').click();
        assert.equal(await page.evaluate(() => (globalThis as any).CivicationLifestoryUI.getCurrentSceneInfo().sceneId), pending);
        let nativeGuard = 0;
        const nativeReloadDays = new Set<number>();
        while (true) {
          state = await readState();
          if (state.dagFerdig) {
            if (state.dag === 10) break;
            await nextDayViaUi(page, scenario.id, state.dag);
            continue;
          }
          await reachStoryPhaseViaUi(page, scenario.id);
          const sceneId = await page.evaluate(() => (globalThis as any).CivicationLifestoryUI.getCurrentSceneInfo().sceneId);
          const choices = page.locator(`[data-lifestory-scene="${sceneId}"]`);
          const choiceId = scenario.choices[sceneId] || await choices.first().getAttribute('data-lifestory-choice');
          await page.locator(`[data-lifestory-scene="${sceneId}"][data-lifestory-choice="${choiceId}"]`).click();
          const after = await readState();
          assert.equal(after.arkiv.length, state.arkiv.length + 1);
          assert.equal(JSON.stringify(after.arkiv.slice(0, archiveLength)), weekArchive);
          assert.equal(JSON.stringify(after.kapittelArkiv[0]), frozenEnding);
          trace.push({ day: state.dag, phase: state.fase, sceneId, choiceId });
          const beforeReload = JSON.stringify(after);
          if (scenario.route === 'musikk' || !nativeReloadDays.has(after.dag)) {
          nativeReloadDays.add(after.dag);
          await page.reload({ waitUntil: 'load' });
          await page.waitForFunction((expectedRole: string) => {
            const app = globalThis as any;
            return app.CivicationLifestoryUI?.getCurrentSceneInfo?.() && app.CivicationLifePositions?.getLifeContext?.().primary_life_position?.label === expectedRole
              && !app.document.querySelector('[data-lifestory-paused]');
          }, roleLabel);
          assertStorySurvivesReload(await readState(), beforeReload, scenario.id + ': chapter 2 day ' + after.dag);
          }
          assert.ok(++nativeGuard < 20);
        }
        if (scenario.route === 'musikk') {
          assert.ok(state.tidligereValg.musikk_kapittel_avsluttet);
          assert.equal(!!state.tidligereValg.mira_ny_prove_gjennomfort, scenario.id === 'mira_videre_spilt');
          assert.equal(!!state.tidligereValg.mira_ny_prove_avbrutt, scenario.id === 'mira_videre_avlyst');
        } else if (scenario.route === 'miljo') {
          assert.ok(state.tidligereValg.arvid_kapittel10_avsluttet);
          if (scenario.id === 'arvid_videre_avbrutt') assert.ok(state.tidligereValg.amir_oppdrag_avbrutt && state.tidligereValg.arvid_prat9_avbrutt && !state.tidligereValg.arvid_prat9_gjennomfort);
          if (scenario.id === 'arvid_videre_avstand') assert.ok(state.tidligereValg.amir_trakk_seg && !state.tidligereValg.arvid_prat9_avtalt && !state.spilteScener.includes('d9_arvid_praten'));
        } else {
          const prefix = chapterId.replace('_med_lea', '');
          assert.ok(state.tidligereValg[prefix + '_kapittel_avsluttet']);
          if (scenario.id === 'lea_frilans_videre') assert.ok(state.tidligereValg.frilans_mote_avbrutt && !state.tidligereValg.frilans_mote_gjennomfort);
          if (scenario.id === 'lea_sideprosjekt_videre') assert.ok(!state.tidligereValg.sideprosjekt_mote_gjennomfort && !state.tidligereValg.prosjekt_mote_gjennomfort);
          if (scenario.id === 'lea_grunder_videre') assert.ok(state.tidligereValg.grunder_mote_gjennomfort);
        }
        const firstChapterArchive = JSON.stringify(state.arkiv);
        const firstChapterLength = state.arkiv.length;
        const previousChapters = JSON.stringify(state.kapittelArkiv);
        const secondRole = scenario.nextRole || roleLabel;
        if (secondRole !== roleLabel) {
          await openFullHistoryViaUi(page);
          await page.locator('[data-lifestory-symposium] [data-lifestory-life-profile]').click();
          await page.locator('#civiLifePositionSelect').selectOption(`${encodeURIComponent(badge)}|${encodeURIComponent(secondRole)}`);
          await page.locator('#civiSectionPopup button[data-civi-popup-close]').click();
          await page.locator('.civi-footer button[data-category="minDag"]').click();
          assert.equal(await page.locator('[data-lifestory-paused]').count(), 0);
        }
        const secondId = scenario.nextContinuation || 'musikk_foresporselen';
        await page.locator(`[data-lifestory-continue="${secondId}"]`).click();
        await page.waitForFunction(() => (globalThis as any).CivicationLifestoryState.load().dag === 11);
        state = await readState();
        assert.deepEqual(state.fortsettelser, [chapterId, secondId]);
        assert.equal(state.kapittelArkiv.length, 2);
        assert.equal(JSON.stringify(state.kapittelArkiv.slice(0, 1)), previousChapters);
        const chapters = JSON.stringify(state.kapittelArkiv);
        const secondReloadDays = new Set<number>();
        while (true) {
          state = await readState();
          if (state.dagFerdig) {
            if (state.dag === 13) break;
            await nextDayViaUi(page, scenario.id, state.dag);
            continue;
          }
          await reachStoryPhaseViaUi(page, scenario.id);
          const sceneId = await page.evaluate(() => (globalThis as any).CivicationLifestoryUI.getCurrentSceneInfo().sceneId);
          const choices = page.locator(`[data-lifestory-scene="${sceneId}"]`);
          const choiceId = scenario.choices[sceneId] || (scenario.id === 'mira_videre_avlyst' && sceneId === 'd12_musikk_omfang' ? 'avsta' : await choices.first().getAttribute('data-lifestory-choice'));
          await page.locator(`[data-lifestory-scene="${sceneId}"][data-lifestory-choice="${choiceId}"]`).click();
          const after = await readState();
          assert.equal(JSON.stringify(after.arkiv.slice(0, firstChapterLength)), firstChapterArchive);
          assert.equal(JSON.stringify(after.kapittelArkiv), chapters);
          trace.push({ day: state.dag, phase: state.fase, sceneId, choiceId });
          if (!secondReloadDays.has(after.dag)) {
            secondReloadDays.add(after.dag);
            const before = JSON.stringify(after);
            await page.reload({ waitUntil: 'load' });
            await page.waitForFunction((label: string) => {
              const app = globalThis as any;
              return app.CivicationLifestoryUI?.getCurrentSceneInfo?.() && app.CivicationLifePositions?.getLifeContext?.().primary_life_position?.label === label && !app.document.querySelector('[data-lifestory-paused]');
            }, secondRole);
            assertStorySurvivesReload(await readState(), before, scenario.id + ': chapter 3 day ' + after.dag);
          }
          assert.ok(++nativeGuard < 40);
        }
        assert.equal(secondReloadDays.size, 3);
        // The authored story continues beyond day 13 (next chapter begins
        // on day 14). A completed chapter must offer the eligible, exact
        // continuation, rather than incorrectly look like the end of the game.
        const nextChapterByCurrent: Record<string, string> = {
          musikk_foresporselen: 'musikk_etter_foresporselen',
          sideprosjekt_neste_steg: 'sideprosjekt_etter_neste_steg',
          frilans_neste_steg: 'frilans_etter_neste_steg',
          grunder_neste_steg: 'grunder_etter_neste_steg',
          miljo_navnet_ditt: 'miljo_etter_invitasjonen'
        };
        const expectedNextChapter = nextChapterByCurrent[secondId];
        assert.ok(expectedNextChapter, scenario.id + ': documented continuation exists');
        const availableNextChapter = page.locator('[data-lifestory-continue]');
        assert.equal(await availableNextChapter.count(), 1, scenario.id + ': one eligible chapter follows day 13');
        assert.equal(await availableNextChapter.getAttribute('data-lifestory-continue'), expectedNextChapter,
          scenario.id + ': exact canonical third-chapter ID');
        assert.equal(await page.locator('[data-lifestory-next-day]').count(), 0,
          scenario.id + ': chapter transition is not an ordinary next-day rollover');
        assert.ok(state.threadState[scenario.route === 'musikk' ? 'musikk_omfang_og_tid' : scenario.route === 'miljo' ? 'arvid_navnet_pa_invitasjonen' : secondId.replace('_neste_steg', '_etter_forste_kapittel')].status === 'completed');
        if (scenario.route === 'miljo') {
          assert.ok(state.tidligereValg.arvid_kapittel13_avsluttet);
          if (scenario.id === 'arvid_videre_gjennomfort') assert.ok(state.tidligereValg.arvid_rettet_loftet && state.tidligereValg.arvid_retning13 === 'kontakt');
          if (scenario.id === 'arvid_videre_avstand') assert.ok(state.tidligereValg.arvid_retning13 === 'avstand' && !state.spilteScener.includes('d12_arvid_avklaringen'));
        }
        assert.equal(state.threadState.nav_og_meldekortet.status, 'completed');
      }
      await openFullHistoryViaUi(page);
      const storyText = await page.locator('[data-lifestory-symposium]').innerText();
      if (representative) {
        assert.ok(storyText.includes(representative.name));
        assert.ok(!/\b(?:Lea|Mira|Arvid)\b/.test(storyText));
        assert.ok(state.arkiv.some((e: any) => e.personRepresentanter?.[representative.type]?.personId === representative.id));
        const cast = JSON.stringify(state.personRepresentanter[representative.type]);
        // Collection changes after the meeting cannot change this story's cast.
        await page.evaluate(() => localStorage.setItem('people_collected', '{}'));
        await page.reload({ waitUntil: 'load' });
        await page.waitForFunction(() => !!(globalThis as any).CivicationLifestoryUI?.getCurrentSceneInfo?.());
        assert.equal(JSON.stringify((await readState()).personRepresentanter[representative.type]), cast);
        await openFullHistoryViaUi(page);
      }
      assert.ok(storyText.includes('Tidslinje') && storyText.includes('Møter og avtaler'));
      assert.ok(storyText.includes(state.arkiv[0].valgTekst));
      assert.ok(storyText.includes(state.arkiv.at(-1).valgTekst));
      if (scenario.suggestion) {
        assert.ok(storyText.includes(scenario.suggestion));
        await page.reload({ waitUntil: 'load' });
        await page.waitForFunction(() => !!(globalThis as any).CivicationLifestoryUI?.getRoleSuggestion?.());
        await openFullHistoryViaUi(page);
        await page.locator('[data-lifestory-symposium] [data-lifestory-life-profile]').click();
        await page.locator('#civiSectionPopup [data-civi-life-suggestion]').waitFor({ state: 'visible' });
        if (scenario.activate) assert.equal(await page.evaluate(() => (globalThis as any).CivicationLifePositions.getLifeContext().primary_life_position.label), scenario.nextRole || scenario.suggestion);
        await page.locator('#civiSectionPopup button[data-civi-popup-close]').click();
        await page.locator('.civi-footer button[data-category="minDag"]').click();
      }
      assert.equal(errors.length, 0, `${scenario.id}: no page errors`);
      await page.screenshot({ path: join(outputDir, `arbeidsledig-${scenario.id}.png`), fullPage: true });
      reports.push({ id: scenario.id, days: state.dag, representative: representative || null, reloadedDays: Array.from(reloadedDays), trace, pageErrors: errors });
    } catch (error) {
      const snapshot = await page.evaluate(() => {
        const app = globalThis as any, doc = app.document;
        return { scene: app.CivicationLifestoryUI?.getCurrentSceneInfo?.(),
          hasProfileUi: !!app.CivicationLifePositionUI, profileCount: doc.querySelectorAll('[data-civi-life-position]').length,
          popup: doc.querySelector('#civiSectionPopup')?.getAttribute('aria-hidden'),
          popupText: doc.querySelector('#civiSectionPopupBody')?.innerText?.slice(0, 1800) };
      }).catch(() => null);
      console.error('Arbeidsledig browser failure', JSON.stringify({ scenario: scenario.id, trace, snapshot, pageErrors: errors }));
      await page.screenshot({ path: join(outputDir, `arbeidsledig-${scenario.id}-failure.png`), fullPage: true }).catch(() => {});
      failures.push({ id: scenario.id, error: String((error as Error)?.message || error), trace, snapshot, pageErrors: errors });
    } finally { await context.close(); }
  }
  if (failures.length) {
    throw new Error('Arbeidsledig full browser acceptance: ' + reports.length + '/' + selectedCases.length
      + ' passed; failures=' + JSON.stringify(failures.map(({ id, error }) => ({ id, error }))));
  }
  return { cases: reports, fullShell: true, productionFunctionsReplaced: false };
}
