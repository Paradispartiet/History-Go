#!/usr/bin/env node
// Civication — private fase-mailer vs. arbeidslivsmail.
//
// To adskilte innholdssystemer (se js/Civication/README.md «To rytmer»):
//   1) Private fase-mailer  — CivicationPrivatePhaseMailBuilder, faser
//      morning/lunch/afternoon/dinner/evening/day_end. Handler om mat, hvile,
//      økonomi, familie, venner, fritid, helse, søvn, læring, personlig
//      kalender, sosialt liv, energi og psyke. ALDRI jobb.
//   2) Arbeidslivsmail       — CivicationWorkdayMailBuilder, kun forenoon/workday,
//      knyttet til arbeidsgiver/rolle/workday_day_index.
//
// Dekker kravene:
//   - Morgen/lunsj/ettermiddag/middag/kveld/dagslutt har 0 daily_workday.
//   - Private faser har 0 role_scope / career_id / role_id / employer_id.
//   - Private faser inneholder ikke Lillebekk/plankart/utvalg/plansjef/utbygger/varelevering.
//   - NextAction i private faser returnerer aldri jobbmail.
//   - DayProgression lar ikke jobbmail blokkere private faser.
//   - Workday-fasen inneholder arbeidslivsmail.
//   - Etter fullført arbeidsdag vises ingen aktiv jobbmail i private faser.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const repoRoot = path.resolve(__dirname, '..');

function makeStorage() {
  const store = new Map();
  return {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(String(key), String(value)); },
    removeItem(key) { store.delete(key); },
    clear() { store.clear(); }
  };
}

function makeFetch(rootDir) {
  return async function fetchMock(url) {
    const clean = String(url || '').split('?')[0].replace(/^\/+/, '');
    const fullPath = path.resolve(rootDir, clean);
    if (!fullPath.startsWith(rootDir)) return { ok: false, status: 400, async json() { return null; } };
    try {
      const body = await fs.promises.readFile(fullPath, 'utf8');
      return { ok: true, status: 200, async json() { return JSON.parse(body); } };
    } catch {
      return { ok: false, status: 404, async json() { return null; } };
    }
  };
}

function loadScript(relPath) {
  vm.runInThisContext(fs.readFileSync(path.join(repoRoot, relPath), 'utf8'), { filename: relPath });
}

const PRIVATE_PHASES = ['morning', 'lunch', 'afternoon', 'dinner', 'evening', 'day_end'];
const WORK_PHASES = ['forenoon', 'workday'];
const FORBIDDEN_TERMS = ['lillebekk', 'plankart', 'utvalg', 'plansjef', 'utbygger', 'varelevering', 'rolleprogresjon', 'arbeidsleveranse'];

async function run() {
  global.window = global;
  global.localStorage = makeStorage();
  global.location = { href: 'http://localhost/Civication.html' };
  global.Event = class Event { constructor(type) { this.type = type; } };
  global.document = { readyState: 'complete', addEventListener() {} };
  global.addEventListener = () => {};
  global.dispatchEvent = () => {};
  const fetchFile = makeFetch(repoRoot);
  const privateReads = new Map();
  global.fetch = async url => {
    const key = String(url);
    if (key.includes('privatePhaseMailFamilies/')) privateReads.set(key, (privateReads.get(key) || 0) + 1);
    return fetchFile(url);
  };
  loadScript('js/Civication/core/civicationJsonStore.js');

  loadScript('js/Civication/core/civicationState.js');
  loadScript('js/Civication/core/civicationCalendar.js');
  loadScript('js/Civication/systems/day/dayCalendarBridge.js');
  loadScript('js/Civication/systems/civicationEventChannels.js');
  loadScript('js/Civication/systems/civicationCareerRoleResolver.js');
  loadScript('js/Civication/systems/civicationMailEngine.js');
  loadScript('js/Civication/systems/civicationMailRuntime.js');
  loadScript('js/Civication/systems/civicationWorkdayRuntime.js');
  loadScript('js/Civication/systems/civicationDayFlow.js');
  loadScript('js/Civication/systems/civicationPrivatePhaseMailBuilder.js');
  loadScript('js/Civication/systems/civicationWorkdayMailBuilder.js');
  loadScript('js/Civication/systems/civicationDailyMailBuilder.js');
  loadScript('js/Civication/systems/day/dayProgressionController.js');
  loadScript('js/Civication/systems/civicationNextActionSelector.js');

  const builder = global.CivicationDailyMailBuilder;
  const privateBuilder = global.CivicationPrivatePhaseMailBuilder;
  const workdayBuilder = global.CivicationWorkdayMailBuilder;
  const workday = global.CivicationWorkdayRuntime;
  const dayFlow = global.CivicationDayFlow;
  const calendar = global.CivicationCalendar;
  const channels = global.CivicationEventChannels;

  const active = {
    career_id: 'by',
    title: 'Arealplanlegger',
    role_key: 'by_radgiver_plan',
    role_id: 'by_radgiver_plan',
    brand_id: 'plan_og_bygningsetaten'
  };
  global.CivicationState.setActivePosition(active);
  calendar.setPhase('morning');

  // ============================================================
  // A) CivicationPrivatePhaseMailBuilder — standalone kontrakt
  // ============================================================
  assert(privateBuilder, 'CivicationPrivatePhaseMailBuilder skal finnes');

  const morningPath = 'data/Civication/privatePhaseMailFamilies/morning.json';
  const simultaneous = await Promise.all([
    privateBuilder.loadPhaseFamily('morning'),
    privateBuilder.loadPhaseFamily('morning'),
    global.CivicationJsonStore.fetchJson(morningPath)
  ]);
  assert.strictEqual(privateReads.get(morningPath), 1, 'concurrent private and shared consumers fetch the source once');
  assert(simultaneous[0] && simultaneous.every(value => value === simultaneous[0]), 'all consumers share the actual loaded source');
  assert.strictEqual(global.CivicationJsonStore.getCached(morningPath), simultaneous[0]);
  const calmStart = simultaneous[0].mails.find(mail => mail.id === 'private_morning_rutine_001').choices[0];
  assert.strictEqual(calmStart.duration_minutes, 15);
  assert.doesNotMatch(calmStart.reply, /ti rolige minutter/i);

  const privateItems = await privateBuilder.buildPrivatePhaseItems(active, { date: '2026-06-22' });
  // Maks 1 aktiv mail per private fase.
  for (const phase of PRIVATE_PHASES) {
    const rows = privateItems.filter(row => row.phase === phase);
    assert(rows.length <= 1, `private fase «${phase}» skal ha maks 1 aktiv mail (fant ${rows.length})`);
  }
  for (const phase of PRIVATE_PHASES) assert.strictEqual(privateReads.get(`data/Civication/privatePhaseMailFamilies/${phase}.json`), 1, 'each private source is fetched once');
  assert(privateItems.length >= 5, `private builder skal produsere mailer for de private fasene (fant ${privateItems.length})`);
  const eveningReflection = (await privateBuilder.loadPhaseFamily('evening')).mails
    .find(mail => mail.id === 'private_evening_laering_profile_006').choices[0];
  assert.strictEqual(eveningReflection.duration_minutes, 20);
  assert.match(eveningReflection.label, /spørsmål/);
  assert.doesNotMatch(eveningReflection.reply, /en time/i);
  assert.doesNotMatch(eveningReflection.feedback, /samlingen/i);

  for (const row of privateItems) {
    const ev = row.event;
    assert.strictEqual(ev.source_type, 'daily_private_phase', `${ev.id} skal ha source_type daily_private_phase`);
    assert.strictEqual(ev.channel, 'private', `${ev.id} skal ha channel private`);
    assert.strictEqual(ev.messageChannel, 'private', `${ev.id} skal ha messageChannel private`);
    assert.strictEqual(ev.mail_class, 'daily_private', `${ev.id} skal ha mail_class daily_private`);
    assert.strictEqual(ev.role_scope, '', `${ev.id} skal ha tom role_scope`);
    assert.strictEqual(ev.career_id, '', `${ev.id} skal ha tom career_id`);
    assert.strictEqual(ev.role_id, '', `${ev.id} skal ha tom role_id`);
    assert.strictEqual(ev.employer_id, '', `${ev.id} skal ha tom employer_id`);
    assert.strictEqual(ev.workday_related, false, `${ev.id} skal ha workday_related=false`);
    assert.strictEqual(channels.getMessageChannel(ev), 'private', `${ev.id} skal klassifiseres som private`);
    assert.strictEqual(channels.isJobMail(ev), false, `${ev.id} skal aldri være jobbmail`);

    const text = JSON.stringify(ev).toLowerCase();
    for (const term of FORBIDDEN_TERMS) {
      assert(!text.includes(term), `private mail ${ev.id} må ikke inneholde jobbordet «${term}»`);
    }
  }

  // The family dinner fallback used to put the player at a shared dinner
  // table even when the actual map location was the library.
  let dinnerPlan = null;
  for (let day = 1; day <= 14 && !dinnerPlan; day += 1) {
    const date = `2026-12-${String(day).padStart(2, '0')}`;
    const event = await privateBuilder.buildPhaseMail('dinner', active, { date, signals: { profileTags: [] } });
    if (event?.source_mail_id === 'private_dinner_familie_002') dinnerPlan = event;
  }
  assert(dinnerPlan, 'family dinner planning remains in the normal dinner rotation');
  assert(!dinnerPlan.spatial_appointment, 'thinking of a suggestion does not book a meeting');
  assert.deepStrictEqual(dinnerPlan.choices.map(({ id, duration_minutes }) => [id, duration_minutes ?? 0]), [['A', 5], ['B', 0]]);
  assert.match(dinnerPlan.choices[0].feedback, /Ingenting er avtalt/);
  assert.doesNotMatch([dinnerPlan.summary, ...dinnerPlan.situation].join(' '), /samlet rundt bordet|mens du spiser/i);

  // An unaddressed idea is a private choice, not an accepted invitation.
  const socialIdeas = [
    ['private_afternoon_venn_004', 'afternoon', [], /Ingen avtale er lagt inn/],
    ['private_dinner_venn_004', 'dinner', [], /Ingen er invitert/],
    ['private_dinner_nettverk_profile_001', 'dinner', ['social'], /Ingen melding er sendt/]
  ];
  for (const [id, phase, profileTags, clarify] of socialIdeas) {
    let idea = null;
    for (let day = 1; day <= 14 && !idea; day += 1) {
      const date = `2026-12-${String(day).padStart(2, '0')}`;
      const event = await privateBuilder.buildPhaseMail(phase, active, { date, signals: { profileTags } });
      if (event?.source_mail_id === id) idea = event;
    }
    assert(idea, `${id} remains available to the same play style`);
    assert.strictEqual(idea.daily_mail_meta.profile_matched, profileTags.length > 0);
    assert(!idea.spatial_appointment && !idea.activityProposal);
    assert.deepStrictEqual(idea.choices.map(({ id, duration_minutes }) => [id, duration_minutes ?? 0]), [['A', 5], ['B', 0]]);
    assert.match(idea.choices[0].feedback, clarify);
    assert(!idea.choices.some(choice => /^Si ja|avtal noe konkret/i.test(choice.label)));
  }

  loadScript('js/Civication/systems/day/dayContacts.js');
  const privatePhaseSource = { source_type: 'daily_private_phase' };
  const privatePhaseClass = { mail_class: 'daily_private' };
  assert.strictEqual(global.maybeCreateContactFromChoice('afternoon', privatePhaseSource, { id: 'A' }, { effect: 1 }), false);
  assert.strictEqual(global.maybeCreateContactFromChoice('lunch', privatePhaseClass, { id: 'B' }, { effect: 1 }), false);
  assert.strictEqual(global.maybeCreateContactFromChoice('evening', privatePhaseSource, { id: 'C' }, { effect: 1 }), false);
  assert.deepStrictEqual(global.getCiviContacts(), [], 'choosing a private activity cannot invent a lunch, work or evening contact');
  assert.strictEqual(global.maybeCreateContactFromChoice('afternoon', { mail_class: 'daily_workday' }, { id: 'A' }, { effect: 1 }), true);
  assert.strictEqual(global.getCiviContacts()[0].name, 'Arbeidskontakt', 'preserve the existing work contact rule');
  global.localStorage.removeItem('hg_civi_contacts_v1');

  // ============================================================
  // B) CivicationWorkdayMailBuilder — kun forenoon/workday
  // ============================================================
  assert(workdayBuilder, 'CivicationWorkdayMailBuilder skal finnes');
  const workdayItems = await workdayBuilder.buildWorkdayItems(active, { date: '2026-06-22' });
  assert(workdayItems.length >= 1, 'workday builder skal produsere arbeidslivsmail');
  for (const row of workdayItems) {
    const ev = row.event;
    assert(WORK_PHASES.includes(ev.phase_tag), `arbeidslivsmail ${ev.id} skal kun ha phase_tag forenoon/workday (fant «${ev.phase_tag}»)`);
    assert.strictEqual(ev.mail_class, 'daily_workday', `${ev.id} skal ha mail_class daily_workday`);
    assert.strictEqual(ev.workday_related, true, `${ev.id} skal ha workday_related=true`);
    assert(ev.role_scope, `${ev.id} skal ha en role_scope`);
    assert.strictEqual(channels.getMessageChannel(ev), 'job', `${ev.id} skal klassifiseres som jobbmail`);
  }

  // ============================================================
  // C) DailyMailBuilder som adaptor: privat + arbeid i én kø
  // ============================================================
  const runtime = await builder.buildQueue(active, { date: '2026-06-22' });
  const itemsIn = phases => runtime.items.filter(row => phases.includes(row.phase));

  // Ingen daily_workday i private faser.
  for (const phase of PRIVATE_PHASES) {
    const rows = itemsIn([phase]);
    const workClass = rows.filter(row => row.event?.mail_class === 'daily_workday');
    assert.strictEqual(workClass.length, 0, `${phase} skal ha 0 daily_workday-mailer (fant ${workClass.length})`);
  }

  // Private faser: 0 role_scope/career_id/role_id/employer_id + ingen jobbord.
  const privateRows = itemsIn(PRIVATE_PHASES);
  for (const row of privateRows) {
    const ev = row.event || {};
    assert(!ev.role_scope, `${ev.id} i privat fase skal ha tom role_scope (fant «${ev.role_scope}»)`);
    assert(!ev.career_id, `${ev.id} i privat fase skal ha tom career_id (fant «${ev.career_id}»)`);
    assert(!ev.role_id, `${ev.id} i privat fase skal ha tom role_id (fant «${ev.role_id}»)`);
    assert(!ev.employer_id, `${ev.id} i privat fase skal ha tom employer_id (fant «${ev.employer_id}»)`);
    assert.notStrictEqual(channels.getMessageChannel(ev), 'job', `${ev.id} i privat fase skal aldri være jobbmail`);
  }
  const privateText = JSON.stringify(privateRows.map(r => r.event || {})).toLowerCase();
  for (const term of FORBIDDEN_TERMS) {
    assert(!privateText.includes(term), `private faser må ikke inneholde jobbordet «${term}»`);
  }

  // Arbeidsfasen bærer arbeidslivsmailene.
  const workRows = itemsIn(WORK_PHASES);
  const workRoleMails = workRows.filter(row => channels.getMessageChannel(row.event) === 'job');
  assert(workRoleMails.length >= 1, `arbeidsfasene skal bære arbeidslivsmail (fant ${workRoleMails.length})`);

  // ============================================================
  // D) DayProgression: åpen jobbmail blokkerer ikke private faser
  // ============================================================
  global.CivicationState.setState({ [builder.DAY_RUNTIME_KEY]: runtime });
  const openJobMail = {
    id: 'lekk_jobbmail_1',
    status: 'pending',
    event: {
      id: 'lekk_jobbmail_1',
      subject: 'Åpen arbeidsleveranse',
      mail_class: 'daily_workday',
      source_type: 'daily_workday',
      channel: 'job',
      messageChannel: 'job',
      role_scope: 'by_radgiver_plan',
      choices: [{ id: 'A', label: 'Svar' }]
    }
  };
  const originalGetInbox = global.CivicationMailEngine.getInbox;
  global.CivicationMailEngine.getInbox = () => [openJobMail];

  for (const phase of ['lunch', 'dinner', 'evening', 'day_end']) {
    calendar.setPhase(phase);
    const inspection = global.CivicationDayProgression.inspect();
    assert.strictEqual(inspection.openInboxItems, 0, `åpen jobbmail skal ikke telle som blokkerende i «${phase}» (fant ${inspection.openInboxItems})`);
  }

  // Arbeidsdagsfasen: jobbmail i inbox SKAL kunne blokkere.
  calendar.setPhase('workday');
  const workInspection = global.CivicationDayProgression.inspect();
  assert.strictEqual(workInspection.openInboxItems, 1, 'åpen jobbmail skal blokkere arbeidsdagsfasen');

  // ============================================================
  // E) NextAction i private faser returnerer aldri jobbmail
  // ============================================================
  for (const phase of ['lunch', 'dinner', 'evening', 'day_end']) {
    calendar.setPhase(phase);
    const current = global.CivicationNextActionSelector.getCurrent();
    if (current) {
      assert.notStrictEqual(current.id, 'lekk_jobbmail_1', `NextAction i «${phase}» skal aldri returnere den åpne jobbmailen`);
    }
  }
  // I arbeidsdagsfasen KAN NextAction returnere den åpne jobbmailen.
  calendar.setPhase('workday');
  const workAction = global.CivicationNextActionSelector.getCurrent();
  assert(workAction && workAction.id === 'lekk_jobbmail_1', 'NextAction i arbeidsdagsfasen skal kunne returnere jobbmailen');

  // ============================================================
  // F) Etter fullført arbeidsdag: ingen aktiv jobbmail i private faser
  // ============================================================
  workday.reset();
  calendar.setPhase('morning');
  workday.startWorkday(active, { date: '2026-06-22' });
  workday.completeWorkday({ date: '2026-06-22' });
  assert.strictEqual(workday.isWorkdayCompletedToday('2026-06-22'), true, 'arbeidsdagen skal være markert fullført');

  dayFlow.finishWorkday();
  assert.strictEqual(dayFlow.getCurrentPhase(), 'lunch', 'etter arbeidsdagen skal spilleren tilbake til privat rytme (lunsj)');

  for (const phase of ['lunch', 'dinner', 'evening', 'day_end']) {
    calendar.setPhase(phase);
    const current = global.CivicationNextActionSelector.getCurrent();
    if (current) {
      assert.notStrictEqual(current.id, 'lekk_jobbmail_1', `etter arbeidsdagen skal «${phase}» ikke ha aktiv jobbmail`);
    }
  }

  // The exact rest duplicate is a route to the authored choice, not a
  // second choice, and does not consume a distinct appointment.
  global.CivicationMailEngine.getInbox = originalGetInbox;
  const clerk = { career_id: 'naeringsliv', title: 'Ekspeditør', role_key: 'ekspeditor', role_id: 'naer_ekspeditor' };
  global.CivicationState.setActivePosition(clerk);
  calendar.setClock({ dayIndex: 1, phase: 'lunch', currentMinutes: 720 });
  let story = { rolle: 'ekspeditor', dag: 1, livsdag: 1, kalenderDag: 1, spilteScener: [], arkiv: [] };
  global.CivicationLifestoryState = { load: () => story };
  loadScript('js/Civication/lifestory/civicationSharedPriceCase.js');
  const ordinary = await builder.buildQueue(clerk, { date: '2026-12-04' });
  const firstShiftWork = ordinary.items.filter(row => WORK_PHASES.includes(row.phase));
  assert(firstShiftWork.some(row => row.event.shared_price_case), 'the first planned price case stays in the work queue');
  assert(firstShiftWork.some(row => row.event.source_type === 'daily_extra'), 'distinct supplemental work stays eligible');
  const workSources = new Set(firstShiftWork.map(row => row.event.daily_mail_meta?.source_mail_id));
  for (const duplicate of [
    'ekspeditor_lager_001', 'ekspeditor_conflict_lager_001', 'job_ekspeditor_week1_item_not_available',
    'ekspeditor_kundemote_001', 'job_ekspeditor_week1_customer_thinks_you_decide',
    'ekspeditor_event_lager_001', 'ekspeditor_people_lager_001', 'job_ekspeditor_week1_first_week_behind_counter',
    'ekspeditor_people_salg_001', 'ekspeditor_salg_003',
    'personal_ekspeditor_week1_reading_faces_at_home', 'personal_ekspeditor_week1_customer_service_dinner'
  ]) assert(!workSources.has(duplicate), duplicate + ' must not appear in the first work queue');
  const lunch = ordinary.items.find(row => row.phase === 'lunch').event;
  assert.strictEqual(lunch.source_mail_id, 'private_lunch_hvile_002');
  assert.equal(lunch.shared_lunch, 'ekspeditor_day1_lunch_v1');
  assert.equal(lunch.choices.length, 0);
  global.CivicationState.setState({ [builder.DAY_RUNTIME_KEY]: ordinary });
  assert.equal(global.CivicationNextActionSelector.getCurrent().isStoryCheckpoint, true);
  assert.equal(await builder.reconcileSharedLunch(), false, 'nothing was answered just by reaching lunch');

  const restored = { ...story, spilteScener: ['lunsj_01_pausen'], arkiv: [
    { rolle: 'ekspeditor', dag: 1, livsdag: 1, sceneId: 'lunsj_01_pausen', valgId: 'hopp_over' }
  ] };
  story = { ...restored, kalenderDag: 2 };
  assert.equal(await builder.reconcileSharedLunch(), false, 'an archive from another day cannot close the event');
  story = restored;
  global.CivicationMailEngine.sendMail({ id: lunch.id, status: 'pending', event: lunch });
  assert.equal(await builder.reconcileSharedLunch(), true);
  assert.equal(await builder.reconcileSharedLunch(), false, 'reconciliation is idempotent');
  assert.equal(builder.inspect().runtime.items.find(row => row.event.id === lunch.id).choice_id, 'hopp_over');
  assert.equal(global.CivicationMailEngine.getMail(lunch.id).answeredChoiceId, 'hopp_over');

  story = { ...restored, spilteScener: [], arkiv: [] };
  global.CivicationProfileSignalBridge = { getSignals: async () => ({ profileTags: ['social'], capital: { social: 90 }, privatePhaseWeights: { social: 2 } }) };
  const social = await builder.buildQueue(clerk, { date: '2026-12-04' });
  const invitation = social.items.find(row => row.phase === 'lunch').event;
  assert.equal(invitation.source_mail_id, 'private_lunch_nettverk_profile_002');
  assert.equal(invitation.spatial_appointment.place_id, 'deichman_bjorvika');
  assert.equal(invitation.spatial_appointment.deadline_minute, 750);
  assert.equal(invitation.shared_lunch, undefined);
  global.CivicationState.setState({ [builder.DAY_RUNTIME_KEY]: social });
  story = restored;
  assert.equal(await builder.reconcileSharedLunch(), false);
  assert.equal(builder.inspect().runtime.items.find(row => row.event.id === invitation.id).status, 'queued');

  // In a staged transition into formiddag, don't deliver a later invitation
  // and let its delivery jump the clock straight to lunsj.
  calendar.setClock({ dayIndex: 1, phase: 'forenoon', currentMinutes: 540 });
  const today = new Date().toISOString().slice(0, 10);
  global.CivicationState.setState({ [builder.DAY_RUNTIME_KEY]: {
    ...social, date: today, calendar_day: 1, items: social.items.filter(row => row.phase === 'lunch')
  } });
  const futurePhase = await builder.enqueueNext(null, { samePhaseOnly: true });
  assert.equal(futurePhase.enqueued, false);
  assert.equal(calendar.getPhase(), 'forenoon');
  assert.equal(builder.inspect().runtime.items[0].status, 'queued');

  // Authored private role-plan step has one evening row; it still advances
  // the same plan, but neither the workday nor the morning owns that choice.
  const homeId = 'personal_ekspeditor_week1_reading_faces_at_home';
  const catalog = require('../data/Civication/mailFamilies/naeringsliv/people/ekspeditor_people.json');
  const source = catalog.families.flatMap(f => f.mails || []).find(event => event.id === homeId);
  const home = { ...source, source_type: 'planned', mail_plan_meta: { plan_id: 'ekspeditor', step_index: 1 } };
  global.CivicationMailRuntime.makeCandidateMailsForActiveRole = async () => [home];
  calendar.setClock({ dayIndex: 2, phase: 'forenoon', currentMinutes: 540 });
  story = { ...story, dag: 2, livsdag: 2, kalenderDag: 2, arkiv: [
    { rolle: 'ekspeditor', dag: 1, livsdag: 1, sceneId: 'varen_01_som_ikke_finnes', valgId: 'sjekk_selv' }
  ] };
  const second = await builder.buildQueue(clerk, { date: today });
  const homeRows = second.items.filter(row => row.event.id === homeId || row.event.daily_mail_meta?.source_mail_id === homeId);
  assert.equal(homeRows.length, 1);
  const personal = homeRows[0];
  assert.equal(personal.phase, 'evening');
  assert.equal(channels.getMessageChannel(personal.event), 'private');
  assert.equal(channels.isJobMail(personal.event), false);
  assert.equal(builder.isWorkContentEvent(personal.event), false);
  assert.equal(personal.event.source_type, 'planned');
  assert.equal(personal.event.daily_mail_meta.advances_role_plan, true);
  assert.deepEqual(personal.event.mail_plan_meta, home.mail_plan_meta);
  assert.equal(personal.event.workday_related, false);
  const completedWork = { ...second, items: second.items.map(row =>
    WORK_PHASES.includes(row.phase) ? { ...row, status: 'answered' } : row) };
  assert.equal(builder.workPhaseRequiredComplete(completedWork), true, 'home mail is not needed to complete the shift');
  const originalGetMail = global.CivicationMailEngine.getMail;
  try {
    const retired = { phase: 'forenoon', status: 'queued',
      event: { id: 'old-once-only-case', source_type: 'planned' } };
    const answered = { phase: 'workday', status: 'answered',
      event: { id: 'real-work-today', source_type: 'daily_extra' } };
    const shift = (...items) => ({ items });
    global.CivicationMailEngine.getMail = id => id === retired.event.id
      ? { id, status: 'resolved', resolved: true } : null;
    assert.equal(builder.workPhaseRequiredComplete(shift(retired, answered)), true,
      'one retired case must not keep a genuinely worked shift open');
    assert.equal(builder.workPhaseRequiredComplete(shift(retired)), false,
      'old work cannot complete an otherwise empty shift');
    assert.equal(builder.workPhaseRequiredComplete(shift(retired, { ...answered, status: 'queued' })), false,
      'an unanswered current work task is still required');
    assert.equal(builder.workPhaseRequiredComplete(shift({ ...retired, event: { ...retired.event, repeatable: true } }, answered)), false,
      'an earlier answer does not resolve a repeatable assignment');
  } finally {
    global.CivicationMailEngine.getMail = originalGetMail;
  }
  assert(second.items.some(row => WORK_PHASES.includes(row.phase) && channels.isJobMail(row.event)));
  const reserved = [
    'ekspeditor_lukking_001', 'ekspeditor_lukking_002', 'job_ekspeditor_week1_first_week_behind_counter',
    'ekspeditor_kundemote_001', 'job_ekspeditor_week1_customer_thinks_you_decide',
    'ekspeditor_lager_001', 'ekspeditor_conflict_lager_001', 'job_ekspeditor_week1_item_not_available',
    'ekspeditor_salg_003'
  ];
  for (const id of reserved) {
    assert.equal(global.CivicationSharedPriceCase.useSupplementalMail({ id }, home, 'ekspeditor'), false);
    assert(!second.items.some(row => row.event.daily_mail_meta?.source_mail_id === id), JSON.stringify(second.items.filter(row => row.event.daily_mail_meta?.source_mail_id === id).map(row => [row.phase,row.event.id,row.event.source_type])));
  }
  const stock = { id: 'job_ekspeditor_week1_item_not_available' };
  const archived = story.arkiv;
  for (const id of ['ekspeditor_people_salg_001', 'ekspeditor_lager_002']) {
    assert.equal(global.CivicationSharedPriceCase.useSupplementalMail({ id }, home, 'ekspeditor'), true);
  }
  story = { ...story, arkiv: [{ ...archived[0], livsdag: 0 }] };
  assert.equal(global.CivicationSharedPriceCase.useSupplementalMail(stock, home, 'ekspeditor'), true,
    'without an exact earlier answer this fuller variant remains eligible');
  story = { ...story, arkiv: archived };
  calendar.setClock({ dayIndex: 3, phase: 'morning', currentMinutes: 480 });
  assert.equal(global.CivicationSharedPriceCase.useSupplementalMail(stock, home, 'ekspeditor'), true,
    'do not apply the second shift filter to an unsynced day');
  calendar.setClock({ dayIndex: 2, phase: 'forenoon', currentMinutes: 540 });
  story = { ...story, dag: 3 };
  for (const id of reserved) {
    assert.equal(global.CivicationSharedPriceCase.useSupplementalMail({ id }, home, 'ekspeditor'), true,
      'later shifts retain the original catalog candidates');
  }
  story = { ...story, dag: 2 };
  assert(second.items.filter(row => row.phase === 'evening').every(row => row.slot === 'private_planned' || row.slot === 'private_npc'));
  assert.deepEqual(personal.event.choices.map(c => c.id), ['A', 'B', 'C']);
  assert.equal(second.items.some(row => row.phase === 'day_end'), true);

  const oldRow = { ...personal, phase: 'forenoon', slot: 'primary_work_mail',
    event: { ...personal.event, channel: 'job', mail_class: 'daily_workday', phase_tag: 'forenoon',
      daily_mail_meta: { ...personal.event.daily_mail_meta, phase: 'forenoon', slot: 'primary_work_mail' } } };
  global.CivicationState.setState({ [builder.DAY_RUNTIME_KEY]: { ...second, items: [oldRow] } });
  const hold = await builder.enqueueNext(null, { samePhaseOnly: true, ignorePending: true });
  assert.equal(hold.enqueued, false);
  assert.equal(builder.inspect().runtime.items[0].phase, 'evening');
  assert.equal(calendar.getPhase(), 'forenoon');
  assert(!global.CivicationNextActionSelector.getCurrent()?.id?.includes(homeId));
  calendar.setPhase('evening');
  assert.equal(builder.getQueuedItemsForPhase('evening')[0].id, homeId);
  assert.equal((await builder.enqueueNext(null, { samePhaseOnly: true, ignorePending: true })).event.id, homeId);
  assert.equal(global.CivicationNextActionSelector.getCurrent().id, homeId);

  const delivered = { ...oldRow, status: 'delivered' };
  global.CivicationState.setState({ [builder.DAY_RUNTIME_KEY]: { ...second, items: [delivered] } });
  await builder.enqueueNext(null, { samePhaseOnly: true, ignorePending: true });
  assert.deepEqual(builder.inspect().runtime.items[0], delivered, 'never rewrite an already delivered message');

  console.log('civication-private-phase-mailers.test.js passed');
}

run().catch(error => {
  console.error(error);
  process.exit(1);
});
