#!/usr/bin/env node
// Regression: a completed sale must not imply an accepted or verified price repair.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const firstId = 'job_ekspeditor_week1_price_error_in_queue';

function harness() {
  const storage = new Map();
  const w = {
    console, Date, Promise, Map, Set, Object, Array, String, Number, Boolean, JSON, Math,
    localStorage: {
      getItem: k => storage.get(String(k)) ?? null,
      setItem: (k, v) => storage.set(String(k), String(v)),
      removeItem: k => storage.delete(String(k))
    },
    document: { readyState: 'complete', addEventListener() {} },
    addEventListener() {}, dispatchEvent() {},
    Event: class Event { constructor(type) { this.type = type; } },
    CivicationCalendar: { getPhase: () => 'morning', advanceByMinutes() {} },
    fetch: async url => {
      const rel = String(url).split('?')[0].replace(/^\/+/, '');
      const file = path.resolve(root, rel);
      assert(file.startsWith(root + path.sep), 'fetch must stay inside repository');
      if (!fs.existsSync(file)) return { ok: false, status: 404, json: async () => null };
      const text = fs.readFileSync(file, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
    }
  };
  w.window = w;
  w.globalThis = w;
  const context = vm.createContext(w);
  for (const file of [
    'core/civicationState.js', 'core/civicationEventEngine.js',
    'systems/civicationEventChannels.js', 'systems/civicationCareerRoleResolver.js',
    'systems/civicationSceneInteraction.js', 'lifestory/civicationSharedPriceCase.js', 'systems/day/dayChoiceDirector.js',
    'systems/day/dayConsequences.js', 'systems/civicationMailRuntime.js',
    'systems/civicationWorkdayMailBuilder.js'
  ]) vm.runInContext(fs.readFileSync(path.join(root, 'js/Civication', file), 'utf8'), context, { filename: file });
  w.CivicationState.setActivePosition({
    career_id: 'naeringsliv', role_scope: 'ekspeditor', role_key: 'ekspeditor',
    role_id: 'naer_ekspeditor', title: 'Ekspeditør / butikkmedarbeider'
  });
  w.CivicationState.setInbox([]);
  const engine = new w.CivicationEventEngine();
  engine.__civiSuppressImmediateFollowup = true;
  w.HG_CiviEngine = engine;
  const flags = () => new Set(w.CivicationState.getMailBranchState().flags || []);
  const pending = () => w.CivicationState.getInbox().find(row => row.status === 'pending')?.event;
  async function answer(id, choiceId) {
    assert.equal(pending()?.id, id, 'answer only the actual pending scene');
    const result = await engine.answer(id, choiceId);
    assert.equal(result.ok, true, `${id}/${choiceId} must succeed`);
    return result;
  }
  return { w, engine, flags, pending, answer };
}

async function start(choiceId) {
  const h = harness();
  await h.engine.onAppOpen({ force: true });
  assert.equal(h.pending()?.id, firstId);
  assert.equal(h.pending().source_type, 'planned');
  assert.equal(h.w.CivicationSceneCatalog.inspect().source_format, 'compiled_scene_registry_v1');
  await h.answer(firstId, choiceId);
  assert(!h.flags().has('ekspeditor_pris_overtatt'), 'sale is not an accepted handover');
  assert(!h.flags().has('ekspeditor_pris_retting_kontrollert'), 'sale is not a verified source repair');
  return h;
}

async function report(h) {
  const thread = h.pending();
  assert(thread?.source_type === 'thread');
  assert(h.w.CivicationSceneInteraction.classify(thread).actionable, 'price consequence must offer a real follow-up action');
  await h.answer(thread.id, 'A');
  assert(h.flags().has('ekspeditor_pris_kontrollert'));
  assert(h.flags().has('ekspeditor_pris_handel_rettet'));
  assert(h.flags().has('ekspeditor_pris_meldt'));
  assert(!h.flags().has('ekspeditor_pris_overtatt'), 'sending report cannot invent receipt');
  assert.equal(h.pending()?.id, 'ekspeditor_prisavvik_mottatt');
}

(async () => {
  // Both sound routes and both repairable mistakes reach the same main story.
  for (const initial of ['A', 'D', 'B', 'C']) {
    const h = await start(initial);
    await report(h);
    await h.answer('ekspeditor_prisavvik_mottatt', 'A');
    assert(h.flags().has('ekspeditor_pris_overtatt'));
    assert(!h.flags().has('ekspeditor_pris_retting_kontrollert'));
    assert.equal(h.pending()?.id, 'ekspeditor_prisavvik_kontroller_retting');
    await h.answer(h.pending().id, 'A');
    assert(h.flags().has('ekspeditor_pris_grunnlag_rettet'));
    assert(h.flags().has('ekspeditor_pris_retting_kontrollert'));
    assert.equal(h.w.CivicationState.getState().mail_runtime_v1.step_index, 1, 'follow-ups do not advance planned sequence');
    const history = h.w.CivicationState.getState().mail_runtime_v1.history;
    assert.equal(history.length, 4, 'sale, report, receipt and verification each recorded once');
    assert.equal(history[0].choice_id, initial);
    await h.engine.onAppOpen({ force: true });
    assert.notEqual(h.pending()?.id, firstId, 'solved price encounter does not repeat');
    assert.equal(h.pending()?.mail_plan_meta?.step_index, 1, 'private-life step still follows');
    const replay = await h.engine.answer(firstId, initial);
    assert.equal(replay.ok, false, 'consumed sale cannot be answered twice');
  }
  const unreported = await start('A');
  await unreported.answer(unreported.pending().id, 'B');
  assert(!unreported.flags().has('ekspeditor_pris_meldt'));
  assert(!unreported.flags().has('ekspeditor_pris_overtatt'));
  assert(!unreported.flags().has('ekspeditor_pris_retting_kontrollert'));

  const deferred = await start('A');
  await report(deferred);
  await deferred.answer(deferred.pending().id, 'A');
  await deferred.answer(deferred.pending().id, 'B');
  assert(deferred.flags().has('ekspeditor_pris_overtatt'));
  assert(deferred.flags().has('ekspeditor_pris_kontroll_venter'));
  assert(!deferred.flags().has('ekspeditor_pris_retting_kontrollert'), 'unfinished checking stays unfinished');

  const delegated = await start('D');
  await report(delegated);
  await delegated.answer(delegated.pending().id, 'B');
  assert(delegated.flags().has('ekspeditor_pris_overtatt'));
  assert(!delegated.flags().has('ekspeditor_pris_retting_kontrollert'));
  assert.equal(delegated.pending()?.id, 'ekspeditor_prisavvik_amir_kontroll');
  await delegated.answer(delegated.pending().id, 'A');
  assert(delegated.flags().has('ekspeditor_pris_kontrollert_av_amir'));
  assert(delegated.flags().has('ekspeditor_pris_retting_kontrollert'));
  // Amir has verified the price, but choosing an additional personal check is
  // only a promise until the player actually answers that follow-up.
  for (const extraChoice of ['A', 'B']) {
    const extra = await start('D');
    await report(extra);
    await extra.answer('ekspeditor_prisavvik_mottatt', 'B');
    assert(extra.flags().has('ekspeditor_pris_kontroll_delegert'));
    assert(!extra.flags().has('ekspeditor_pris_retting_kontrollert'), 'delegation is not a completed check');
    await extra.answer('ekspeditor_prisavvik_amir_kontroll', 'B');
    assert(extra.flags().has('ekspeditor_pris_kontrollert_av_amir'), 'Amir actually completed his check');
    assert(!extra.flags().has('ekspeditor_pris_retting_kontrollert'), 'additional self-check is still outstanding');
    assert(!extra.flags().has('ekspeditor_pris_kontroll_venter'), 'requesting a check is not the same as deferring it');
    assert.equal(extra.pending()?.id, 'ekspeditor_prisavvik_kontroller_retting');
    assert.equal(extra.w.CivicationState.getState().mail_runtime_v1.history.length, 4);
    await extra.answer('ekspeditor_prisavvik_kontroller_retting', extraChoice);
    assert(extra.flags().has('ekspeditor_pris_grunnlag_rettet'));
    assert(extra.flags().has('ekspeditor_pris_kontrollert_av_amir'), 'retain who performed the delegated check');
    assert.equal(extra.flags().has('ekspeditor_pris_retting_kontrollert'), extraChoice === 'A', 'only the completed personal check is marked verified');
    assert.equal(extra.flags().has('ekspeditor_pris_kontroll_venter'), extraChoice === 'B', 'deferral must remain visible');
    assert.equal(extra.w.CivicationState.getState().mail_runtime_v1.step_index, 1, 'extra check does not advance the mail plan');
    const extraHistory = extra.w.CivicationState.getState().mail_runtime_v1.history;
    assert.equal(extraHistory.length, 5, 'both Amir and personal follow-ups are recorded separately');
    assert.deepEqual(Array.from(extraHistory, row => row.choice_id), ['D', 'A', 'B', 'B', extraChoice]);
    await extra.engine.onAppOpen({ force: true });
    assert.notEqual(extra.pending()?.id, firstId, 'price encounter must not repeat after extra check');
    assert.equal(extra.pending()?.mail_plan_meta?.step_index, 1, 'the private-life step remains next');
  }

  // An unrelated current work item and a follow-up can coexist. They may
  // both have an A button; answering one must never trigger the other.
  const parallel = await start('A');
  const reportRow = parallel.w.CivicationState.getInbox().find(row => row.status === 'pending');
  const inventory = {
    id: 'other_stock_matter', mail_type: 'job', phase_tag: 'forenoon',
    subject: 'Sjekk lageret', situation: ['Finn varen på lageret.'],
    choices: [{ id: 'A', label: 'Sjekk varen', effect: 0 }]
  };
  parallel.w.CivicationState.setInbox([reportRow, { status: 'pending', event: inventory }]);
  assert.equal((await parallel.engine.answer(inventory.id, 'A')).ok, true);
  assert.equal(parallel.pending()?.id, reportRow.event.id);
  assert(!parallel.flags().has('ekspeditor_pris_meldt'), 'an inventory answer cannot report the price error');
  await report(parallel);
  assert.equal(parallel.pending()?.id, 'ekspeditor_prisavvik_mottatt');

  // The app may expose the same planned decision from Min dag. The existing
  // mail contract, not the Life Story runner, still owns work outcomes here.
  const united = harness();
  const bridge = united.w.CivicationSharedPriceCase;
  await united.engine.onAppOpen({ force: true });
  const unlinked = united.pending();
  assert.equal(unlinked.shared_price_case, undefined);
  const candidate = { ...unlinked, daily_mail_meta: { source_mail_id: firstId } };
  united.w.CivicationLifestoryState = { load: () => ({
    rolle: 'ekspeditor', dag: 1, spilteScener: ['prisfeil_02_koen']
  }) };
  assert.equal(bridge.preparePlannedEvent(candidate), candidate, 'do not guess the meaning of old story-only answers');
  const closing = { id: 'ekspeditor_lukking_001' };
  assert.equal(bridge.useSupplementalMail(closing, candidate, 'ekspeditor'), true, 'existing day is not reinterpreted');
  delete united.w.CivicationLifestoryState;
  assert.equal(bridge.useSupplementalMail(closing, candidate, 'ekspeditor'), false, 'the first shift has its own handover');
  assert.equal(bridge.useSupplementalMail(closing, { id: 'another-case' }, 'ekspeditor'), true);
  assert.equal(bridge.useSupplementalMail(closing, candidate, 'renholder'), true);
  assert.equal(bridge.useSupplementalMail(inventory, candidate, 'ekspeditor'), true);
  const sameShiftDuplicates = [
    'ekspeditor_lager_001', 'ekspeditor_conflict_lager_001', 'job_ekspeditor_week1_item_not_available',
    'ekspeditor_kundemote_001', 'job_ekspeditor_week1_customer_thinks_you_decide',
    'ekspeditor_event_lager_001', 'ekspeditor_people_lager_001', 'job_ekspeditor_week1_first_week_behind_counter',
    'ekspeditor_people_salg_001', 'ekspeditor_salg_003'
  ];
  for (const id of sameShiftDuplicates) {
    assert.equal(bridge.useSupplementalMail({ id }, candidate, 'ekspeditor'), false, id + ' is not a first-shift extra');
    assert.equal(bridge.useSupplementalMail({ id }, { id: 'another-case' }, 'ekspeditor'), true, id + ' remains in the catalog');
  }
  for (const id of ['personal_ekspeditor_week1_reading_faces_at_home', 'personal_ekspeditor_week1_customer_service_dinner']) {
    const privateMail = { id, channel: 'private', mail_class: 'private_message' };
    assert.equal(bridge.useSupplementalMail(privateMail, candidate, 'ekspeditor'), false);
    assert.equal(bridge.useSupplementalMail(privateMail, { id: 'another-case' }, 'ekspeditor'), true);
  }
  for (const id of ['ekspeditor_lager_002', 'ekspeditor_lager_003', 'ekspeditor_people_kollega_001']) {
    assert.equal(bridge.useSupplementalMail({ id }, candidate, 'ekspeditor'), true, id + ' is a distinct task');
  }

  const event = bridge.preparePlannedEvent(candidate);
  assert.deepEqual(Array.from(event.choices, c => c.id), ['A', 'B', 'C', 'D', 'E']);
  assert.equal(event.choices[2], candidate.choices[2], 'C keeps its distinct outcome');
  assert.equal(event.choices[3].skills_practice.activity_type, 'correct_till_price');
  assert.equal(candidate.choices.length, 4, 'canonical source is never mutated');
  united.w.CivicationState.setInbox([{ event, status: 'pending' }]);
  const noPractice = await united.engine.answer(firstId, 'E');
  assert.equal(noPractice.reason, 'price_choice_requires_practice');
  assert.equal(united.pending()?.id, firstId, 'refused branch leaves the real action pending');
  united.w.CivicationSkills = { checkRequirement: (requirement) => ({
    available: requirement.skill_id === 'practical_mastery' && requirement.min_score === 2
  }) };
  await united.answer(firstId, 'E');
  assert(united.flags().has('ekspeditor_pris_meldt'));
  assert(!united.flags().has('ekspeditor_pris_overtatt'), 'reporting does not mean Lene received or acted on it');
  assert.equal(united.pending()?.id, 'ekspeditor_prisavvik_mottatt', 'no second report after the explicit combined action');
  assert.equal((await united.engine.answer(firstId, 'C')).ok, false, 'no replay from a second surface');
  const receiptRow = { event, status: 'answered', answered_at: '2026-12-04T12:00:00Z', choice_id: 'E' };
  assert.equal(bridge.receipt(receiptRow), null, 'do not render an optimistic queue write as a receipt');
  united.w.CivicationMailEngine = { getMail: () => ({ event, resolved: true, answeredChoiceId: 'E' }) };
  const receipt = bridge.receipt(receiptRow);
  const displayState = { dag: 1, rolle: 'ekspeditor', fase: 'formiddag',
    spilteScener: [], arkiv: [], threadState: { prisfeilen_i_koen: {} }, meters: { integritet: 4 }, opplaasteScener: [] };
  const viewScene = { id: bridge.sceneId, tittel: 'Prisfeilen i køen', threadId: 'prisfeilen_i_koen' };
  assert.equal(bridge.recordReceipt(displayState, viewScene, receipt), true);
  assert.equal(bridge.recordReceipt(displayState, viewScene, receipt), false);
  assert.equal(displayState.arkiv.length, 1);
  assert.equal(displayState.arkiv[0].canonicalMailId, firstId);
  assert.equal(displayState.meters.integritet, 4, 'the second view has no gameplay side effects');
  assert.equal(displayState.opplaasteScener.length, 0, 'the second view must not open a second report');
  const nextStep = 'ekspeditor_prisavvik_mottatt';
  united.w.CivicationNextActionSelector = { getCurrent: () => ({ id: nextStep }) };
  united.w.CivicationMailEngine = { getMail: () => ({
    status: 'pending', event: { id: nextStep, subject: 'Lene overtar avviket', _triggered_by: 'other_case' }
  }) };
  assert.equal(bridge.currentFollowUp(displayState), null, 'a follow-up must belong to the actual shared choice');
  united.w.CivicationMailEngine = { getMail: () => ({
    status: 'pending', event: { id: nextStep, subject: 'Lene overtar avviket', _triggered_by: firstId }
  }) };
  assert.equal(bridge.currentFollowUp(displayState)?.subject, 'Lene overtar avviket');

  console.log('Ekspeditør price handover: 4 original paths and shared case, skills, receipt and no replay OK');
})().catch(error => { console.error(error); process.exitCode = 1; });
