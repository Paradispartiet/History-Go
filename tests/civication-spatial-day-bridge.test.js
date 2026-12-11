#!/usr/bin/env node
const assert = require('assert');

function memoryStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); },
    clear() { m.clear(); }
  };
}

global.window = global;
global.document = undefined;
global.localStorage = memoryStorage();
global.CustomEvent = function CustomEvent(type, init) { this.type = type; this.detail = init?.detail; };
global.dispatchEvent = () => true;
global.addEventListener = () => {};

global.CIVI_MAP_DISTRICTS = [
  { id: 'sentrum', name: 'Sentrum' },
  { id: 'sagene', name: 'Sagene' }
];

global.CivicationState = {
  getActivePosition() {
    return {
      title: 'Journalist',
      brand_name: 'Redaksjonen',
      employer_context: { district: 'sentrum', place_id: 'pressehuset' }
    };
  },
  getInbox() { return []; }
};
global.CivicationHome = {
  getState() { return { home: { district: 'sagene', status: 'settled' } }; }
};

const bridge = require('../js/Civication/systems/civicationSpatialDayBridge.js');

{
  const ctx = bridge.normalizeMapContext({ place_id: 'stortinget', district_id: 'sentrum', label: 'Stortinget', purpose: 'meeting' });
  assert.deepStrictEqual(ctx, {
    place_id: 'stortinget', district_id: 'sentrum', label: 'Stortinget', purpose: 'meeting',
    relevance: 'contextual', action_label: 'Vis på kart', source: 'explicit'
  });
}

{
  const ctx = bridge.resolveMailContext({
    id: 'm1', phase_tag: 'workday', place_id: 'stortinget', place_name: 'Stortinget', task_domain: 'meeting'
  });
  assert.strictEqual(ctx.place_id, 'stortinget');
  assert.strictEqual(ctx.label, 'Stortinget');
  assert.strictEqual(ctx.source, 'mail');
}

{
  const ctx = bridge.resolveMailContext({ id: 'm2', phase_tag: 'workday', mail_class: 'daily_workday', subject: 'Skriv saken' });
  assert.strictEqual(ctx.place_id, 'pressehuset');
  assert.strictEqual(ctx.district_id, 'sentrum');
  assert.strictEqual(ctx.label, 'Redaksjonen');
  assert.strictEqual(ctx.purpose, 'work');
  assert.strictEqual(ctx.source, 'active_position');
}

{
  const ctx = bridge.resolveMailContext({ id: 'm3', phase_tag: 'morning', mail_class: 'daily_private' });
  assert.strictEqual(ctx.place_id, null);
  assert.strictEqual(ctx.district_id, 'sagene');
  assert.strictEqual(ctx.label, 'Hjemme i Sagene');
  assert.strictEqual(ctx.purpose, 'home');
}

{
  const ctx = bridge.resolveMailContext({ id: 'm4', phase_tag: 'evening', mail_class: 'daily_private', subject: 'Treff noen' });
  assert.strictEqual(ctx, null, 'bridge must not invent an evening place');
}

{
  // Time of day is not a place: a private evening after an actual
  // library visit cannot silently mark the player as already at home.
  const dinner = { id: 'dinner', phase_tag: 'dinner', source_type: 'daily_private_phase' };
  const ending = { ...dinner, phase_tag: 'day_end' };
  const morning = { ...dinner, phase_tag: 'morning' };
  const home = { placeId: 'civi_home_sagene', status: 'arrived', dayIndex: 31, calendarMinute: 480 };
  let location = { placeId: 'deichman_bjorvika', status: 'arrived', dayIndex: 30, calendarMinute: 726 };
  let clock = { dayIndex: 30, currentMinutes: 1020 };
  global.CivicationCalendar = { getClock: () => clock };
  global.CivicationTravelState = { getCurrentLocation: () => location, getMapHome: () => ({ id: home.placeId }) };
  assert.strictEqual(bridge.resolveMailContext(dinner), null);
  assert.strictEqual(bridge.resolveMailContext(ending), null);
  assert.strictEqual(bridge.resolveMailContext({ ...dinner, place_id: 'en_kafe', place_name: 'Kaféen' }).place_id, 'en_kafe');
  assert.strictEqual(bridge.resolveMailContext({ ...dinner, spatial_appointment: { place_id: 'byporten', place_name: 'Byporten' } }).place_id, 'byporten');
  clock = { dayIndex: 31, currentMinutes: 480 };
  location = home;
  assert.strictEqual(bridge.resolveMailContext(morning).source, 'home');
  delete global.CivicationCalendar;
  delete global.CivicationTravelState;
}

const runtimeItems = [
  { status: 'delivered', event: { id: 'now', subject: 'Møte redaktøren', phase_tag: 'workday', place_id: 'pressehuset', place_name: 'Pressehuset' } },
  { status: 'queued', event: { id: 'next', subject: 'Møte på Stortinget', phase_tag: 'afternoon', place_id: 'stortinget', place_name: 'Stortinget' } },
  { status: 'queued', event: { id: 'later', subject: 'Hjem og oppsummer', phase_tag: 'day_end', mail_class: 'daily_private' } }
];
global.CivicationDailyMailBuilder = { inspect() { return { runtime: { items: runtimeItems } }; } };
global.CivicationNextActionSelector = { getCurrent() { return { id: 'now', subject: 'Møte redaktøren', phase: 'workday' }; } };

{
  const plan = bridge.getDayPlan();
  assert.deepStrictEqual(plan.map((x) => x.state), ['now', 'next', 'later']);
  assert.deepStrictEqual(plan.map((x) => x.id), ['now', 'next', 'later']);
  assert.strictEqual(plan[0].map_context.place_id, 'pressehuset');
  assert.strictEqual(plan[1].map_context.place_id, 'stortinget');
  assert.strictEqual(plan[2].map_context.district_id, 'sagene');
}

{
  // Accepting a new formal job must not leave the old unemployed NAV mail
  // in the live "Dagens steder" map/sidebar projection.
  const priorBuilder = global.CivicationDailyMailBuilder;
  const priorSelector = global.CivicationNextActionSelector;
  const priorPosition = global.CivicationState.getActivePosition;
  global.CivicationCareerRoleResolver = { resolveCareerRoleScope: active => active.role_scope };
  global.CivicationState.getActivePosition = () => ({
    role_scope: 'publikum_formidling', title: 'Vertskap (museum/galleri)'
  });
  global.CivicationDailyMailBuilder = { inspect: () => ({ runtime: {
    role_scope: 'arbeidsledig',
    items: [{ status: 'queued', event: {
      id: 'nav_meldekort', subject: 'Meldekort må sendes innen fristen',
      role_scope: 'arbeidsledig', phase_tag: 'morning', place_name: 'Hjemme'
    } }]
  } }) };
  global.CivicationNextActionSelector = { getCurrent: () => ({
    id: 'nav_meldekort', subject: 'Meldekort må sendes innen fristen',
    source: 'day_phase_queued'
  }) };
  assert.deepStrictEqual(bridge.getDayPlan(), [],
    'former unemployment tasks cannot survive into the new formal job map');
  global.CivicationDailyMailBuilder = { inspect: () => ({ runtime: {
    role_scope: 'publikum_formidling',
    items: [{ status: 'queued', event: {
      id: 'museum_task', subject: 'Ta imot publikum',
      role_scope: 'publikum_formidling', phase_tag: 'workday',
      place_id: 'munch_museet', place_name: 'Munchmuseet'
    } }]
  } }) };
  global.CivicationNextActionSelector = { getCurrent: () => ({
    id: 'museum_task', subject: 'Ta imot publikum',
    source: 'day_phase_queued'
  }) };
  assert.deepStrictEqual(bridge.getDayPlan().map(row => row.id), ['museum_task'],
    'the museum mail replaces the old NAV mail on the same day');
  global.CivicationState.getActivePosition = priorPosition;
  global.CivicationDailyMailBuilder = priorBuilder;
  global.CivicationNextActionSelector = priorSelector;
  delete global.CivicationCareerRoleResolver;
}

{
  let store = {
    byId: { task_now: { id: 'task_now', mail_id: 'now', status: 'open' } },
    byMailId: { now: 'task_now' },
    order: ['task_now']
  };
  global.CivicationTaskEngine = {
    getStore() { return JSON.parse(JSON.stringify(store)); },
    setStore(next) { store = next; return next; },
    getTaskByMailId(mailId) { const id = store.byMailId[mailId]; return id ? store.byId[id] : null; }
  };
  const count = bridge.backfillOpenTaskContexts();
  assert.strictEqual(count, 1);
  assert.strictEqual(store.byId.task_now.map_context.place_id, 'pressehuset');
  assert.strictEqual(bridge.backfillOpenTaskContexts(), 0, 'backfill must be idempotent');
}

console.log('civication spatial day bridge ok');

{
  const row = (id, dayIndex, kind, startMinute, endMinute, payload = {}) => ({
    id, dayIndex, kind, startMinute, endMinute,
    placeId: 'deichman_bjorvika', placeName: 'Deichman Bjørvika', ...payload
  });
  const earlier = global.CivicationCalendar;
  global.CivicationCalendar = { getClock: () => ({ dayIndex: 19, leisureHistory: [
    row('cinema', 19, 'culture_event', 1080, 1200, {
      eventTitle: 'Film <&>', placeName: 'Cinemateket'
    }),
    row('old', 18, 'culture_event', 1120, 1200, { eventTitle: 'Gårsdagens film' }),
    row('walk', 19, 'shared_walk', 550, 580, { friendName: 'Jonas <' }),
    row('reading', 19, 'library_read', 1026, 1056),
    row('duplicate', 19, 'library_read', 1056, 1056),
    row('reading', 19, 'library_read', 1026, 1056)
  ], culturePlanIds: ['plan_not_completed'] }) };
  try {
    const recap = bridge.renderDayLeisureRecap();
    assert.match(recap, /Jonas &lt;[\s\S]*09\.10–09\.40[\s\S]*Leseøkt[\s\S]*17\.06–17\.36 · Deichman Bjørvika[\s\S]*Film &lt;&amp;&gt;[\s\S]*18\.00–20\.00 · Cinemateket/);
    assert.equal((recap.match(/<li>/g) || []).length, 3);
    assert.doesNotMatch(recap, /Gårsdagens film|plan_not_completed/);
    assert.match(bridge.renderDayLeisureRecap(18), /Gårsdagens film/);
    assert.equal(bridge.renderDayLeisureRecap(20), '');
    assert.equal(bridge.renderDayLeisureRecap(null), '');
  } finally { global.CivicationCalendar = earlier; }
}
