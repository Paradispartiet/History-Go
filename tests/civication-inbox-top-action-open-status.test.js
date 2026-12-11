#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const repoRoot = path.resolve(__dirname, '..');

function loadScript(relPath) {
  const fullPath = path.join(repoRoot, relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  vm.runInThisContext(code, { filename: relPath });
}

function setupDom() {
  const elements = new Map();

  function createElement(id) {
    return {
      id,
      innerHTML: '',
      querySelector() { return null; },
      querySelectorAll() { return []; },
      classList: { toggle() {} }
    };
  }

  return {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, createElement(id));
      return elements.get(id);
    },
    addEventListener() {},
    readyState: 'complete'
  };
}

function run() {
  global.window = global;
  global.localStorage = { getItem() { return '[]'; } };
  global.Event = function Event(type) { this.type = type; };
  global.dispatchEvent = function () {};
  global.addEventListener = function () {};
  global.setTimeout = function (fn) { fn(); return 0; };
  global.CivicationMiniSectionsUI = { openPopup() {} };
  global.document = setupDom();

  const openWithChoices = {
    id: 'mail-open-1',
    status: 'open',
    resolved: false,
    event: {
      id: 'mail-open-1',
      source_type: 'workday',
      subject: 'Valg må tas',
      choices: [{ id: 'accept', label: 'Aksepter' }]
    }
  };

  const resolvedItem = {
    id: 'mail-resolved-1',
    status: 'resolved',
    resolved: true,
    event: {
      id: 'mail-resolved-1',
      source_type: 'workday',
      subject: 'Allerede avklart',
      choices: [{ id: 'noop', label: 'Ignorer' }]
    }
  };

  const inbox = [openWithChoices, resolvedItem];

  global.CivicationMailEngine = {
    getInbox() { return inbox; }
  };
  // To rytmer: arbeidslivsmail (source_type=workday) er en aktiv handling KUN i
  // arbeidsdagsfasen. Mocken rapporterer derfor arbeidsdagsfasen slik at den
  // åpne jobbmailen legitimt kan gjengis som aktiv (i en privat fase ville den
  // aldri vært aktiv — se NextActionSelector-scopingen).
  global.CivicationDayFlow = {
    getCurrentPhase() { return 'workday'; },
    isPrivatePhase(phase) {
      return ['morning', 'lunch', 'afternoon', 'dinner', 'evening', 'day_end'].includes(String(phase || ''));
    }
  };
  global.CivicationDayProgression = {
    inspect() {
      return {
        phase: 'workday',
        phaseLabel: 'Arbeidsdag',
        pendingItem: null,
        nextQueuedItem: null,
        nextActionableItem: null,
        phaseBundle: { items: [], pendingItems: [], queuedItems: [] },
        nextPhase: 'lunch',
        canAdvance: false,
        reason: 'waiting'
      };
    }
  };

  loadScript('js/Civication/systems/civicationEventChannels.js');
  loadScript('js/Civication/systems/civicationNextActionSelector.js');
  loadScript('js/Civication/ui/CivicationInboxTopActionUI.js');

  const actionable = global.CivicationInboxTopActionUI.getActionable();
  assert.strictEqual(actionable.length, 1, 'status=open should be actionable');
  assert.strictEqual(actionable[0].id, 'mail-open-1', 'open item should be returned');

  global.CivicationInboxTopActionUI.renderSections();
  const html = global.document.getElementById('civiInbox').innerHTML;

  assert.ok(html.includes('1 åpne'), 'open count should include status=open item');
  assert.ok(html.includes('is-pending'), 'open item should render with is-pending class');
  assert.ok(html.includes('Åpen'), 'open item should render open status label');
  assert.ok(html.includes('data-civi-inbox-answer'), 'active open item with choices should render answer buttons');
  assert.ok(html.includes('data-choice-id="accept"'), 'active open item should render its own choice id');
  assert.ok(html.includes('Aksepter'), 'active open item should render its own choice label');

  const stale = { status: 'pending', event: {
    id: 'private_morning__calendar_day_30', source_type: 'daily_private_phase',
    mail_type: 'private', subject: 'Meldingen fra den gamle morgenen',
    choices: [{ id: 'expired-choice', label: 'Utdatert svar' }]
  } };
  const actual = { status: 'pending', event: {
    ...stale.event, id: 'private_morning__calendar_day_32',
    subject: 'Dagens frokostvalg', choices: [{ id: 'today-choice', label: 'Spis frokost' }]
  } };
  const personal = { status: 'pending', event: {
    ...stale.event, id: 'personal__calendar_day_29', source_type: 'authored_personal_note',
    subject: 'En personlig hilsen', choices: [{ id: 'personal-choice', label: 'Svar' }]
  } };
  const before = JSON.stringify([stale, actual, personal]);
  inbox.splice(0, inbox.length, stale, actual, personal);
  global.CivicationCalendar = { getClock: () => ({ dayIndex: 32 }) };
  loadScript('js/Civication/systems/day/dayProgressionController.js');
  global.CivicationDayFlow.getCurrentPhase = () => 'morning';
  const render = () => {
    global.CivicationInboxTopActionUI.renderSections();
    return global.document.getElementById('civiInbox').innerHTML;
  };
  const result = render();
  assert.deepEqual(global.CivicationInboxTopActionUI.getActionable().map(item => item.event.id),
    [actual.event.id, personal.event.id]);
  assert.match(result, /2 åpne/);
  assert.match(result, /Vis gamle meldinger \(1\)[\s\S]*Ikke aktiv i dag[\s\S]*Meldingen fra den gamle morgenen/);
  assert.match(result, /data-choice-id="today-choice"/);
  assert.doesNotMatch(result, /data-choice-id="expired-choice"/);
  assert.equal(JSON.stringify([stale, actual, personal]), before, 'rendering does not mark the message answered');
  // The main shell and the fallback renderer share the gameplay rule, even
  // when the mini-sections code is the first script to install its filters.
  delete global.CivicationInboxItemFilters;
  global.document.readyState = "loading";
  loadScript('js/Civication/ui/CivicationMiniSectionsUI.js');
  assert.equal(global.CivicationInboxItemFilters.isOpenInboxItem(stale), false);
  assert.equal(global.CivicationInboxItemFilters.isOpenInboxItem(actual), true);
  assert.equal(global.CivicationInboxItemFilters.isOpenInboxItem(personal), true);

  console.log('PASS: Civication inbox open status rendering test completed.');
}

run();
