const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const source = rel => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
function setup(result) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://example.test/index.html', runScripts: 'outside-only'
  });
  const win = dom.window;
  let reads = 0;
  let writes = 0;
  win.HG_SocialMeetBackend = {
    backendMode: () => 'fastapi',
    getMyProfile: async () => ({ ok: false, reason: 'database_unavailable' }),
    discoverCandidates: async () => { reads += 1; return result; },
    createInvite: async () => { writes += 1; return { ok: true }; },
    setPlaceStatus: async () => { writes += 1; return { ok: true }; }
  };
  for (const file of ['js/social/HGSpotmeeting.js', 'js/social/HGSpotmeetingUI.js']) {
    vm.runInContext(source(file), dom.getInternalVMContext(), { filename: file });
  }
  win.HG_SpotmeetingUI.open({
    contextType: 'place', contextId: 'p1', title: 'Test place',
    sourceSurface: 'placeCardOnSite', preferredAction: 'here'
  });
  return { dom, win, reads: () => reads, writes: () => writes };
}

test('database failure displays one follow-up entry and does not fabricate matches', async () => {
  const {dom, win, reads, writes} = setup({ ok: false, reason: 'database_unavailable' });
  try {
    await settle();
    const sheet = win.document.querySelector('#hgSpotmeetingSheet');
    assert.equal(sheet.querySelectorAll('[data-hg-spotmeeting-social-followup]').length, 1);
    assert.match(sheet.textContent, /database/i);
    assert.match(sheet.textContent, /prøv igjen senere/i);
    assert.equal(sheet.querySelectorAll('[data-hg-spotmeeting-send]').length, 0);
    assert.equal(sheet.querySelectorAll('[data-hg-social-profile-publish-here]').length, 0);
    assert.equal(reads(), 1);
    assert.equal(writes(), 0);
  } finally { dom.window.close(); }
});

test('empty real match result keeps one follow-up entry and no fake candidates', async () => {
  const {dom, win, writes} = setup({ok:true, suggestions:[]});
  try {
    await settle();
    const sheet = win.document.querySelector('#hgSpotmeetingSheet');
    assert.equal(sheet.querySelectorAll('[data-hg-spotmeeting-social-followup]').length, 1);
    assert.match(sheet.textContent, /Ingen andre har valgt/);
    assert.equal(sheet.querySelectorAll('[data-hg-spotmeeting-send]').length, 0);
    assert.equal(writes(),0);
  } finally { dom.window.close(); }
});

test('real candidate send preserves one follow-up and does not create local demo invites', async () => {
  const {dom, win, writes} = setup({ok:true, suggestions:[
    {targetUserId:'profile-1', displayName:'Test profile', reason:'Shared learning'}
  ]});
  try {
    await settle();
    const sheet = win.document.querySelector('#hgSpotmeetingSheet');
    const button=sheet.querySelector('[data-hg-spotmeeting-send]');
    assert.ok(button);
    assert.equal(sheet.querySelectorAll('[data-hg-spotmeeting-social-followup]').length,1);
    const before=win.HG_Spotmeeting.getSpotmeetingInbox().pending.length;
    await win.HG_SpotmeetingUI.sendInvite(button);
    assert.equal(writes(),1);
    assert.equal(win.HG_Spotmeeting.getSpotmeetingInbox().pending.length,before);
    assert.equal(sheet.querySelectorAll('[data-hg-spotmeeting-social-followup]').length,1);
    assert.match(sheet.textContent,/Forslag sendt/);
  } finally { dom.window.close(); }
});

test('disabled discovery does not present itself as a server outage', async () => {
  const {dom, win, writes} = setup({ok:false, reason:'backend_not_enabled'});
  try {
    await settle();
    const candidates=win.document.querySelector('[data-hg-spotmeeting-candidates]');
    assert.ok(candidates.querySelector('[data-hg-spotmeeting-state="backendDisabled"]'));
    assert.match(candidates.textContent,/ikke aktivert/);
    assert.equal(candidates.querySelectorAll('[data-hg-spotmeeting-send]').length,0);
    assert.equal(writes(),0);
  } finally { dom.window.close(); }
});
