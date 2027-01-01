#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const repoRoot = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

function makeWindow(html = '<!doctype html><body></body>') {
  const dom = new JSDOM(html, {
    url: 'http://localhost/index.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.__ctx = dom.getInternalVMContext();
  window.console = console;
  window.showToast = () => {};
  return window;
}

function runScript(window, rel) {
  vm.runInContext(read(rel), window.__ctx, { filename: rel });
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function fakeFastApiClient(overrides = {}) {
  return {
    health: () => ({ ok: true, enabled: true, hasBaseUrl: true, baseUrl: 'https://api.example.test' }),
    getMe: async () => ({ ok: true, status: 200, data: { profileId: 'profile-me' } }),
    upsertProfile: async (payload) => ({ ok: true, status: 200, data: payload }),
    setPlaceStatus: async (payload) => ({ ok: true, status: 200, data: { active: true, placeId: payload.placeId } }),
    clearPlaceStatus: async () => ({ ok: true, status: 200, data: { active: false } }),
    discoverCandidates: async () => ({
      ok: true,
      status: 200,
      data: {
        contextType: 'place',
        contextId: 'akershus_festning',
        generatedAt: '2026-07-20T18:00:00Z',
        staleAfterSeconds: 300,
        candidates: [
          {
            profile: {
              profileId: '11111111-1111-4111-8111-111111111111',
              displayName: 'Ada',
              preferredThemes: ['history']
            },
            matchReasons: ['contextTheme', 'sharedLearningGoal']
          }
        ]
      }
    }),
    createInvite: async (payload) => ({
      ok: true,
      status: 201,
      data: {
        inviteId: '22222222-2222-4222-8222-222222222222',
        senderProfileId: '33333333-3333-4333-8333-333333333333',
        recipientProfileId: payload.recipientProfileId,
        context: payload.context,
        presetMessageId: payload.presetMessageId,
        state: 'pending',
        createdAt: '2026-07-20T18:00:00Z',
        updatedAt: '2026-07-20T18:00:00Z',
        expiresAt: '2026-08-03T18:00:00Z',
        version: 1,
        syncVersion: 10,
        actorCanAct: { canCancel: true }
      }
    }),
    listInbox: async () => ({ ok: true, status: 200, data: { invites: [], cursor: 0, hasMore: false } }),
    transitionInvite: async () => ({ ok: false, status: 409, reason: 'conflict' }),
    ...overrides
  };
}

async function testAdapterUsesPublicProfileIdsAndFastApiPayloads() {
  const window = makeWindow();
  window.HG_SOCIAL_MEET_BACKEND = 'fastapi';
  window.HG_SOCIAL_MEET_API = { enabled: true, baseUrl: 'https://api.example.test' };
  let createdPayload = null;
  window.HG_SocialMeetFastApiClient = fakeFastApiClient({
    createInvite: async (payload) => {
      createdPayload = payload;
      return fakeFastApiClient().createInvite(payload);
    }
  });

  runScript(window, 'js/social/HGSocialMeetAdapter.js');

  assert.strictEqual(window.HG_SocialMeetAdapter.backendMode(), 'fastapi');
  const discovery = await window.HG_SocialMeetAdapter.discoverCandidates(
    {
      contextType: 'place',
      contextId: 'akershus_festning',
      title: 'Akershus festning',
      reason: 'Kunnskapsmøte rundt festningen',
      sourceSurface: 'placeCardPeople'
    },
    { signals: { themeTags: ['history'], learningGoalTags: ['architecture'] } }
  );

  assert.strictEqual(discovery.ok, true);
  assert.strictEqual(discovery.suggestions.length, 1);
  assert.strictEqual(
    discovery.suggestions[0].targetUserId,
    '11111111-1111-4111-8111-111111111111',
    'candidate target is the public profile id'
  );
  assert(discovery.suggestions[0].reason.includes('Matcher temaet her'));
  assert(!JSON.stringify(discovery).includes('authUserId'));

  const invite = await window.HG_SocialMeetAdapter.createInvite(
    {
      contextType: 'place',
      contextId: 'akershus_festning',
      title: 'Akershus festning',
      reason: 'Kunnskapsmøte rundt festningen',
      sourceSurface: 'placeCardPeople'
    },
    discovery.suggestions[0].targetUserId,
    'compare_place_learning'
  );

  assert.strictEqual(invite.ok, true);
  assert(createdPayload, 'FastAPI invite payload was captured');
  assert.strictEqual(createdPayload.recipientProfileId, discovery.suggestions[0].targetUserId);
  assert.strictEqual(createdPayload.context.reason, 'Kunnskapsmøte rundt festningen');
  assert(String(createdPayload.idempotencyKey).startsWith('spotmeeting-'));
  assert.strictEqual(invite.invite.targetUserId, discovery.suggestions[0].targetUserId);
  assert.strictEqual(invite.invite.backend, 'fastapi');
}

async function testPlaceStatusUsesCanonicalPlaceOnly() {
  const window = makeWindow();
  window.HG_SOCIAL_MEET_BACKEND = 'fastapi';
  window.HG_SOCIAL_MEET_API = { enabled: true, baseUrl: 'https://api.example.test' };
  let discoveryPayload = null;
  let statusPayload = null;
  window.HG_SocialMeetFastApiClient = fakeFastApiClient({
    discoverCandidates: async (payload) => {
      discoveryPayload = payload;
      return {
        ok: true,
        status: 200,
        data: {
          mode: 'place_status',
          contextType: 'place',
          contextId: 'akershus_festning',
          generatedAt: '2026-09-13T10:00:00Z',
          staleAfterSeconds: 300,
          candidates: []
        }
      };
    },
    setPlaceStatus: async (payload) => {
      statusPayload = payload;
      return { ok: true, status: 200, data: { active: true, placeId: payload.placeId } };
    }
  });

  runScript(window, 'js/social/HGSocialMeetAdapter.js');

  const status = await window.HG_SocialMeetAdapter.setPlaceStatus('akershus_festning', 60);
  assert.strictEqual(status.ok, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(statusPayload)), {
    placeId: 'akershus_festning',
    durationMinutes: 60,
    consentVersion: 'social_meet_place_status_v1',
    previewConfirmed: true
  });
  const serializedStatus = JSON.stringify(statusPayload).toLowerCase();
  for (const forbidden of ['latitude','longitude','gps','distance','coords']) {
    assert(!serializedStatus.includes(forbidden), 'place status must not contain '+forbidden);
  }

  const discovery = await window.HG_SocialMeetAdapter.discoverCandidates(
    {
      contextType: 'place',
      contextId: 'akershus_festning',
      title: 'Akershus festning',
      reason: 'Folk her nå',
      sourceSurface: 'placeCardOnSite'
    },
    { mode: 'place_status', signals: {}, limit: 8 }
  );
  assert.strictEqual(discovery.ok, true);
  assert.strictEqual(discoveryPayload.mode, 'place_status');
  assert.strictEqual(discoveryPayload.context.contextId, 'akershus_festning');
  assert.deepStrictEqual(Array.from(discoveryPayload.context.themeTags), []);

  const cleared = await window.HG_SocialMeetAdapter.clearPlaceStatus();
  assert.strictEqual(cleared.ok, true);
  assert.strictEqual(cleared.placeStatus.active, false);
}

async function testLazyLoadsTypedClientOnce() {
  const window = makeWindow();
  window.HG_SOCIAL_MEET_BACKEND = 'fastapi';
  window.HG_SOCIAL_MEET_API = { enabled: true, baseUrl: 'https://api.example.test' };
  const originalAppend = window.document.head.appendChild.bind(window.document.head);
  let scriptLoads = 0;

  window.document.head.appendChild = (node) => {
    if (node?.dataset?.hgSocialMeetFastapiClient === '1') {
      scriptLoads += 1;
      assert(new URL(node.src).pathname.endsWith('/dist/web/hgSocialMeetFastApiClient.js'));
      assert.equal(new URL(node.src).searchParams.get('v'),'20270101-motes-json1-motes-alias1');
      window.HG_SocialMeetFastApiClient = fakeFastApiClient();
      queueMicrotask(() => node.dispatchEvent(new window.Event('load')));
    }
    return originalAppend(node);
  };

  runScript(window, 'js/social/HGSocialMeetAdapter.js');
  const first = await window.HG_SocialMeetAdapter.getMyProfile();
  const second = await window.HG_SocialMeetAdapter.getMyProfile();

  assert.strictEqual(first.ok, true);
  assert.strictEqual(second.ok, true);
  assert.strictEqual(scriptLoads, 1, 'typed FastAPI client bundle is loaded only once');
}

async function testProductionFailureDoesNotCreateLocalInvite() {
  const window = makeWindow(`<!doctype html><body>
    <div id="placeCard" data-current-place-id="factory_memory"></div>
  </body>`);
  window.HG_SOCIAL_MEET_BACKEND = 'fastapi';
  window.HG_SOCIAL_MEET_API = { enabled: true, baseUrl: 'https://api.example.test' };
  window.PLACES = [{ id: 'factory_memory', name: 'Factory Memory', category: 'historie' }];
  window.HG_SocialMeetFastApiClient = fakeFastApiClient({
    createInvite: async () => ({ ok: false, status: 429, reason: 'rate_limited' })
  });

  runScript(window, 'js/social/HGSpotmeeting.js');
  runScript(window, 'js/social/HGSocialMeetAdapter.js');
  runScript(window, 'js/social/HGSpotmeetingUI.js');

  window.HG_SpotmeetingUI.open({
    contextType: 'place',
    contextId: 'factory_memory',
    title: 'Factory Memory',
    reason: 'Kunnskapsmøte rundt dette stedet',
    sourceSurface: 'placeCardPeople'
  });
  await tick();
  await tick();

  const sendButton = window.document.querySelector('[data-hg-spotmeeting-send]');
  assert(sendButton, 'production FastAPI discovery renders a send button');
  const before = window.HG_Spotmeeting.getSpotmeetingInbox().pending.length;
  sendButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await tick();
  await tick();

  const after = window.HG_Spotmeeting.getSpotmeetingInbox().pending.length;
  assert.strictEqual(after, before, 'server failure must not create a local production invite');
  assert(window.document.getElementById('hgSpotmeetingSheet').textContent.includes('Kunne ikke sende møteforslag'));
}

async function testDisplayNameUsesOnlyExplicitOwnAliasContract(){
  const window=makeWindow();
  window.HG_SOCIAL_MEET_BACKEND='fastapi';
  window.HG_SOCIAL_MEET_API={enabled:true,baseUrl:'https://api.example.test'};
  let calls=[];
  window.HG_SocialMeetFastApiClient=fakeFastApiClient({
    updateDisplayName:async payload=>{
      calls.push(payload);
      return {ok:true,data:{displayName:payload.displayName,profileId:payload.expectedProfileId}};
    },
    upsertProfile:async()=>{throw Error('Must not republish');}
  });
  runScript(window,'js/social/HGSocialMeetAdapter.js');
  const api=window.HG_SocialMeetAdapter;
  const update={displayName:' Valgt navn ',expectedDisplayName:'Historieutforsker',
    expectedProfileId:'11111111-1111-4111-8111-111111111111',previewConfirmed:true};
  assert.equal((await api.updateMyDisplayName({...update,previewConfirmed:false})).ok,false);
  assert.equal((await api.updateMyDisplayName({...update,gps:true})).ok,false);
  assert.equal(calls.length,0);
  const result=await api.updateMyDisplayName(update);
  assert.equal(result.ok,true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(calls[0])),{...update,displayName:'Valgt navn'});
  window.close();
}

async function testCompiledNameClientRequiresAuthAndUsesNarrowRoute(){
  const window=makeWindow();
  window.HG_SOCIAL_MEET_BACKEND='fastapi';
  window.HG_SOCIAL_MEET_API={enabled:true,baseUrl:'https://api.example.test'};
  let syntheticToken='', requests=[];
  window.HG_SocialMeetSupabaseClient={getClient:()=>({ok:true,client:{auth:{
    getSession:async()=>({data:{session:{access_token:syntheticToken}}})
  }}})};
  window.Headers=global.Headers;
  window.fetch=async(url,init)=>{
    requests.push({url,method:init.method,body:JSON.parse(init.body),
      authenticated:init.headers.get('Authorization')==='Bearer fixture-token'});
    return {ok:true,status:200,text:async()=>JSON.stringify({displayName:'Valgt navn'})};
  };
  runScript(window,'dist/web/hgSocialMeetFastApiClient.js');
  const client=window.HG_SocialMeetFastApiClient;
  const payload={displayName:'Valgt navn',expectedDisplayName:'Historieutforsker',
    expectedProfileId:'11111111-1111-4111-8111-111111111111',previewConfirmed:true};
  assert.equal((await client.updateDisplayName(payload)).ok,false);
  assert.equal(requests.length,0);
  syntheticToken='fixture-token';
  assert.equal((await client.updateDisplayName(payload)).ok,true);
  assert.deepStrictEqual(requests,[{url:'https://api.example.test/api/v1/social-meet/profile/display-name',
    method:'PUT',body:payload,authenticated:true}]);
  window.close();
}

async function testFriendAdapterRejectsFallbackAndNonFriendRows() {
  const window=makeWindow();
  window.HG_SOCIAL_MEET_BACKEND='fastapi';
  window.HG_SOCIAL_MEET_API={enabled:true,baseUrl:'https://api.example.test'};
  let mode='match', payload;
  window.HG_SocialMeetFastApiClient=fakeFastApiClient({
    discoverCandidates:async p=>{
      payload=p;
      return {ok:true,data:{mode,candidates:[
        {profile:{profileId:'friend-public',displayName:'Venn'},matchReasons:['aha_friend']},
        {profile:{profileId:'not-friend',displayName:'Andre'},matchReasons:['shared_theme']}
      ]}};
    }
  });
  runScript(window,'js/social/HGSocialMeetAdapter.js');
  const ctx={contextType:'place',contextId:'p1',title:'Sted',reason:'Møte',sourceSurface:'aha_friends'};
  const fail=await window.HG_SocialMeetAdapter.discoverCandidates(ctx,{mode:'friends',signals:{}});
  assert.strictEqual(fail.ok,false);
  mode='friends';
  const result=await window.HG_SocialMeetAdapter.discoverCandidates(ctx,{mode:'friends',signals:{}});
  assert.strictEqual(payload.mode,'friends');
  assert.strictEqual(result.mode,'friends');
  assert.strictEqual(result.suggestions.length,1);
  assert.strictEqual(result.suggestions[0].profileId,'friend-public');
  assert.strictEqual(result.suggestions[0].reason,'Bekreftet AHA-venn');
  window.close();
}

async function testRenderInterstitialIsNotAConfirmedMeetResponse(){
  const window=makeWindow();
  window.HG_SOCIAL_MEET_BACKEND='fastapi';
  window.HG_SOCIAL_MEET_API={enabled:true,baseUrl:'https://api.example.test'};
  window.HG_SocialMeetSupabaseClient={getClient:()=>({ok:true,client:{auth:{
    getSession:async()=>({data:{session:{access_token:'fixture-token'}}})
  }}})};
  window.Headers=global.Headers;
  let status=200, body='<html><title>Service is spinning up</title></html>', calls=0;
  window.fetch=async()=>{calls+=1;return {ok:status>=200&&status<300,status,text:async()=>body};};
  runScript(window,'dist/web/hgSocialMeetFastApiClient.js');
  const api=window.HG_SocialMeetFastApiClient;
  try{
    for (const invoke of [()=>api.discoverCandidates({}),()=>api.createInvite({}),()=>api.getMe()]){
      const before=calls;
      const result=await invoke();
      assert.strictEqual(result.ok,false,'HTML 200 must never confirm a discovery, invitation or profile');
      assert.strictEqual(result.reason,'backend_unavailable');
      assert.strictEqual(calls,before+1,'do not automatically retry a request or a mutation');
      assert(!JSON.stringify(result).includes('<html>'),'do not pass interstitial HTML through result');
    }
    status=503;
    const unavailable=await api.getMe();assert.strictEqual(unavailable.ok,false);
    assert.strictEqual(unavailable.reason,'backend_unavailable');
    status=200;
    for(const malformed of ['', 'null', 'true', '42', '"success"']){
      body=malformed;assert.strictEqual((await api.getMe()).ok,false,'success requires JSON object or array');
    }
    body=JSON.stringify({profileId:'fixture-profile'});assert.strictEqual((await api.getMe()).ok,true);
    body=JSON.stringify([]);assert.deepStrictEqual(JSON.parse(JSON.stringify((await api.listPresets()).data)),[]);
    status=429;body=JSON.stringify({detail:{code:'rate_limited'}});
    assert.equal((await api.createInvite({})).reason,'rate_limited','known JSON error codes survive');
  }finally{window.close();}
}


async function testStructuredResponseNeedsCorrelatedInviteAndCandidateList(){
  const window=makeWindow();
  window.HG_SOCIAL_MEET_BACKEND='fastapi';
  window.HG_SOCIAL_MEET_API={enabled:true,baseUrl:'https://api.example.test'};
  window.HG_SocialMeetSupabaseClient={getClient:()=>({ok:true,client:{auth:{
    getSession:async()=>({data:{session:{access_token:'fixture-token'}}})
  }}})};
  window.Headers=global.Headers;
  let status=201, body={}, calls=0;
  window.fetch=async()=>{calls++;return {ok:status>=200&&status<300,status,text:async()=>JSON.stringify(body)};};
  runScript(window,'dist/web/hgSocialMeetFastApiClient.js');
  runScript(window,'js/social/HGSocialMeetAdapter.js');
  const api=window.HG_SocialMeetAdapter;
  const context={contextType:'place',contextId:'akershus_festning',title:'Akershus',reason:'Møte',sourceSurface:'placeCardPeople'};
  const target='11111111-1111-4111-8111-111111111111';
  const preset='compare_place_learning';
  const valid={inviteId:'22222222-2222-4222-8222-222222222222',
    recipientProfileId:target,senderProfileId:'33333333-3333-4333-8333-333333333333',
    context,presetMessageId:preset,state:'pending',version:1};
  try{
    for(const malformed of [{},[],{...valid,inviteId:''},{...valid,recipientProfileId:'44444444-4444-4444-8444-444444444444'},{...valid,context:{...context,contextId:'other'}},{...valid,presetMessageId:'quiz_together'}]){
      body=malformed;
      const before=calls;
      const result=await api.createInvite(context,target,preset);
      assert.strictEqual(result.ok,false,'structured HTTP success is not proof of a matching invite receipt');
      assert.strictEqual(result.reason,'backend_unavailable');
      assert.strictEqual(calls,before+1,'no duplicate write');
    }
    body=valid;const receipt=await api.createInvite(context,target,preset);
    assert.strictEqual(receipt.ok,true);assert.strictEqual(receipt.invite.inviteId,valid.inviteId);
    status=200;
    for(const malformed of [{},[],{candidates:null},{candidates:{}}]){
      body=malformed;
      const result=await api.discoverCandidates(context,{mode:'match'});
      assert.strictEqual(result.ok,false,'missing candidate list must not masquerade as confirmed empty results');
      assert.strictEqual(result.reason,'backend_unavailable');
    }
    body={mode:'match',contextType:'place',contextId:context.contextId,candidates:[]};
    const empty=await api.discoverCandidates(context,{mode:'match'});
    assert.strictEqual(empty.ok,true);
    assert.strictEqual(empty.suggestions.length,0,'explicit empty list remains a valid result');
    status=409;body={detail:{code:'duplicate_active_invite'}};
    assert.strictEqual((await api.createInvite(context,target,preset)).reason,'duplicate_active_invite');
  }finally{window.close();}
}

(async () => {
  await testStructuredResponseNeedsCorrelatedInviteAndCandidateList();
  await testRenderInterstitialIsNotAConfirmedMeetResponse();
  await testCompiledNameClientRequiresAuthAndUsesNarrowRoute();
  await testDisplayNameUsesOnlyExplicitOwnAliasContract();
  await testAdapterUsesPublicProfileIdsAndFastApiPayloads();
  await testPlaceStatusUsesCanonicalPlaceOnly();
  await testFriendAdapterRejectsFallbackAndNonFriendRows();
  await testLazyLoadsTypedClientOnce();
  await testProductionFailureDoesNotCreateLocalInvite();
  console.log('Social Meet FastAPI adapter tests passed.');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
