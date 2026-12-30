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

test('a disabled temporary place status has its own message; ordinary matching is distinct', async () => {
  const {dom, win, writes} = setup({ok:false, reason:'backend_not_enabled'});
  try {
    await settle();
    const sheet=win.document.querySelector('#hgSpotmeetingSheet');
    const candidates=sheet.querySelector('[data-hg-spotmeeting-candidates]');
    assert.match(candidates.textContent,/Midlertidig stedsstatus er ikke aktivert/);
    sheet.querySelector('[data-hg-spotmeeting-action="match"]').click();
    await settle();
    assert.match(sheet.querySelector('[data-hg-spotmeeting-candidates]').textContent,/Personmatching er ikke aktivert/);
    assert.equal(writes(),0);
  }finally{dom.window.close();}
});

function openTestPlace(win, id) {
  win.HG_SpotmeetingUI.open({
    contextType: 'place', contextId: id, title: id,
    sourceSurface: 'placeCardOnSite', preferredAction: 'match'
  });
}
function visibleCandidates(win) {
  return win.document.querySelector('[data-hg-spotmeeting-candidates]');
}
function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

test('a late failed send at place A must not replace current candidates at place B', async () => {
  const {dom, win} = setup({ok:true, suggestions:[{targetUserId:'profile-a',displayName:'Test A'}]});
  try {
    await settle();
    const response = deferred();
    const calls = [];
    win.HG_SocialMeetBackend.createInvite = (context, recipient, preset) => {
      calls.push({contextId:context.contextId,recipient,preset});
      return response.promise;
    };
    const outgoing = win.HG_SpotmeetingUI.sendInvite(visibleCandidates(win).querySelector('button'));
    win.HG_SocialMeetBackend.discoverCandidates = async () => ({ok:true, suggestions:[{targetUserId:'profile-b',displayName:'Test B'}]});
    openTestPlace(win,'p2');
    await settle();
    assert.match(visibleCandidates(win).textContent,/Test B/);
    response.resolve({ok:false,reason:'backend_not_enabled'});
    await outgoing;
    assert.match(visibleCandidates(win).textContent,/Test B/);
    assert.doesNotMatch(visibleCandidates(win).textContent,/Kunne ikke sende/);
    assert.deepEqual(calls.map(x=>x.contextId),['p1']);
  } finally { dom.window.close(); }
});

test('late success is a real global confirmation, not a sent receipt on another place', async () => {
  const {dom, win} = setup({ok:true,suggestions:[{targetUserId:'profile-a',displayName:'Test A'}]});
  try {
    await settle();
    const response=deferred();
    const changes=[];
    win.addEventListener('hg:spotmeetingChanged',e=>changes.push(e.detail.context.contextId));
    win.HG_SocialMeetBackend.createInvite=()=>response.promise;
    const outgoing=win.HG_SpotmeetingUI.sendInvite(visibleCandidates(win).querySelector('button'));
    win.HG_SpotmeetingUI.close();
    win.HG_SocialMeetBackend.discoverCandidates=async()=>({ok:true,suggestions:[{targetUserId:'profile-b',displayName:'Test B'}]});
    openTestPlace(win,'p2');
    await settle();
    response.resolve({ok:true,invite:{id:'invite-a'}});
    await outgoing;
    assert.match(visibleCandidates(win).textContent,/Test B/);
    assert.equal(visibleCandidates(win).querySelectorAll('[data-hg-spotmeeting-state="sent"]').length,0);
    assert.deepEqual(changes,['p1']);
  } finally { dom.window.close(); }
});

test('a detached or already disabled send action cannot initiate an invite for current place', async () => {
  const {dom, win, writes} = setup({ok:true,suggestions:[{targetUserId:'profile-a',displayName:'Test A'}]});
  try {
    await settle();
    const stale=visibleCandidates(win).querySelector('button');
    openTestPlace(win,'p2');
    await settle();
    await win.HG_SpotmeetingUI.sendInvite(stale);
    assert.equal(writes(),0);
    const active=visibleCandidates(win).querySelector('button');
    active.disabled=true;
    await win.HG_SpotmeetingUI.sendInvite(active);
    assert.equal(writes(),0);
  } finally { dom.window.close(); }
});

test('production invite write gate leaves real candidate list intact and explains the disabled action', async () => {
  const {dom, win} = setup({ok:true,suggestions:[
    {targetUserId:'profile-a',displayName:'Valgt alias A'},
    {targetUserId:'profile-b',displayName:'Valgt alias B'}
  ]});
  try {
    await settle();
    const candidates=visibleCandidates(win);
    const first=candidates.querySelector('button');
    const before=win.HG_Spotmeeting.getSpotmeetingInbox().pending.length;
    let calls=0;
    win.HG_SocialMeetBackend.createInvite=async()=> {
      calls++;
      return {ok:false,reason:'backend_not_enabled',detail:'internal details not for display'};
    };
    await win.HG_SpotmeetingUI.sendInvite(first);
    assert.equal(candidates.querySelectorAll('[data-hg-spotmeeting-send]').length,2);
    assert.match(candidates.textContent,/Valgt alias A/);
    assert.match(candidates.textContent,/Valgt alias B/);
    assert.match(candidates.textContent,/Møteforslag er ikke aktivert på serveren/);
    assert.doesNotMatch(candidates.textContent,/internal details/);
    assert.equal(first.disabled,false);
    await win.HG_SpotmeetingUI.sendInvite(first);
    assert.equal(calls,2);
    assert.equal(candidates.querySelectorAll('[data-hg-spotmeeting-send-error]').length,1);
    assert.equal(win.HG_Spotmeeting.getSpotmeetingInbox().pending.length,before);
    win.HG_SocialMeetBackend.createInvite=async()=>({ok:true,invite:{id:'test-invite'}});
    await win.HG_SpotmeetingUI.sendInvite(first);
    assert.equal(first.textContent,'Sendt');
    assert.equal(candidates.querySelectorAll('[data-hg-spotmeeting-send-error]').length,0);
    assert.match(candidates.textContent,/Forslag sendt/);
  } finally {dom.window.close();}
});

test('friends mode uses only explicit AHA friends and marks the invite for server recheck', async () => {
  const { dom,win } = setup({ok:true,suggestions:[]});
  try {
    await settle();
    let mode; let sent;
    win.HG_SocialMeetBackend.discoverCandidates=async (_ctx,options)=>{
      mode=options.mode;
      return {ok:true,mode:'friends',suggestions:[
        {targetUserId:'friend-public',displayName:'Bekreftet venn',matchReasons:['aha_friend']},
        {targetUserId:'stranger-public',displayName:'Ikke venn',matchReasons:['shared_theme']}
      ]};
    };
    win.HG_SocialMeetBackend.createInvite=async (ctx,target,preset)=>{
      sent={ctx,target,preset};return {ok:true,invite:{inviteId:'fixture'}};
    };
    const sheet=win.document.querySelector('#hgSpotmeetingSheet');
    const choice=sheet.querySelector('[data-hg-spotmeeting-action="friends"]');
    assert.ok(choice,'explicit AHA friends action');
    choice.click();await settle();
    assert.equal(mode,'friends');
    const panel=visibleCandidates(win);
    assert.match(panel.textContent,/Bekreftet venn/);
    assert.doesNotMatch(panel.textContent,/Ikke venn/);
    const btn=panel.querySelector('[data-hg-spotmeeting-send]');
    await win.HG_SpotmeetingUI.sendInvite(btn);
    assert.equal(sent.ctx.sourceSurface,'aha_friends');
    assert.equal(sent.target,'friend-public');
    assert.equal(sent.preset,'compare_place_learning');
  } finally { dom.window.close(); }
});

test('friends discovery refuses an ordinary or unavailable backend result, including test mode', async () => {
  const { dom,win } = setup({ok:true,suggestions:[]});
  try {
    await settle();
    win.localStorage.setItem('HG_TEST_MODE','1');
    let calls=0;
    win.HG_SocialMeetBackend.discoverCandidates=async ()=>{
      calls++;
      return {ok:true,mode:'match',suggestions:[{targetUserId:'not-a-friend',displayName:'Fake'}]};
    };
    const choice=win.document.querySelector('[data-hg-spotmeeting-action="friends"]');
    assert.ok(choice);
    choice.click();await settle();
    assert.equal(calls,1);
    assert.equal(visibleCandidates(win).querySelectorAll('[data-hg-spotmeeting-send]').length,0);
    assert.doesNotMatch(visibleCandidates(win).textContent,/Fake/);
    win.HG_SocialMeetBackend.discoverCandidates=async ()=>({ok:false,reason:'backend_not_enabled'});
    win.document.querySelector('[data-hg-spotmeeting-action="friends"]').click();await settle();
    assert.match(visibleCandidates(win).textContent,/Venner.*ikke aktivert/i);
    assert.equal(visibleCandidates(win).querySelectorAll('[data-hg-spotmeeting-send]').length,0);
  } finally { dom.window.close(); }
});
