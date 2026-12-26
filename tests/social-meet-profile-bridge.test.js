const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync('js/social/HGSocialMeetProfileBridge.js', 'utf8');

async function tick(){ await new Promise(resolve => setTimeout(resolve, 0)); }

async function run(){
  const dom = new JSDOM('<!doctype html><body><div id="social-meet-server-status"></div></body>', {
    url:'https://history-go.test/',
    runScripts:'outside-only'
  });
  const w = dom.window;
  let published = null;
  let unpublished = false;
  let privacyPatch = null;

  w.HGUserProfile = { getDisplayName: () => 'Ada Historiker' };
  w.HG_SocialSignals = {
    getPublicProfileSeed: () => ({
      knowledgeDomains:['historie','politikk'],
      learnedConcepts:['grunnlov','demokrati'],
      favoritePlaces:['eidsvolls_plass'],
      quizStrengths:[{quizId:'q1',strength:3}]
    })
  };
  w.HG_PublicProfileReadModel = {
    getReadModel: () => ({identity:{displayName:'Ada Historiker'},privacy:{publicSafe:true}}),
    validate: () => ({publicSafe:true})
  };
  w.getPrivacySettings = () => ({publicProfile:false,visibleInMatchLists:false,allowMeetInvites:false});
  w.savePrivacySettings = (_userId, patch) => { privacyPatch = patch; return patch; };
  w.HG_SocialMeetAdapter = {
    backendMode: () => 'fastapi',
    health: () => ({ok:true,mode:'fastapi'}),
    getMyProfile: async () => ({ok:true,profile:{profileVisibility:'private'}}),
    upsertMyProfile: async payload => {
      published = payload;
      return {ok:true,profile:{profileVisibility:'discoverable',profileId:'p1'}};
    },
    unpublishMyProfile: async () => {
      unpublished = true;
      return {ok:true,profile:{profileVisibility:'private',profileId:'p1'}};
    }
  };

  w.eval(script);
  await tick();

  const bridge = w.HG_SocialMeetProfileBridge;
  assert(bridge);
  const built = bridge.buildProfilePayload('discoverable');
  assert.strictEqual(built.ok, true);
  assert.strictEqual(built.payload.displayName, 'Ada Historiker');
  assert.strictEqual(built.payload.profileVisibility, 'discoverable');
  assert.strictEqual(built.payload.consentVersion, 'social_meet_identity_v1');
  assert.strictEqual(built.payload.previewConfirmed, true);
  assert.deepStrictEqual(Array.from(built.payload.preferredThemes), ['historie','politikk']);
  assert.deepStrictEqual(Array.from(built.payload.interestPlaces), ['eidsvolls_plass']);
  const serialized = JSON.stringify(built.payload).toLowerCase();
  for (const forbidden of ['latitude','longitude','gps','presence','lastseen','distance','nearby']) {
    assert(!serialized.includes(forbidden), 'payload must not contain '+forbidden);
  }

  const publish = await bridge.publish();
  assert.strictEqual(publish.ok, true);
  assert(published);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(privacyPatch)), {
    publicProfile:true,
    visibleInMatchLists:true,
    allowMeetInvites:true
  });
  assert.strictEqual(bridge.health().discoverable, true);
  assert(w.document.getElementById('social-meet-server-status').textContent.includes('stedsstatus aktiveres separat i Møtes'));

  const unpublish = await bridge.unpublish();
  assert.strictEqual(unpublish.ok, true);
  assert.strictEqual(unpublished, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(privacyPatch)), {
    publicProfile:false,
    visibleInMatchLists:false,
    allowMeetInvites:false
  });

  dom.window.close();

  const localDom = new JSDOM('<!doctype html><body><div id="social-meet-server-status"></div></body>', {
    url:'https://history-go.test/',
    runScripts:'outside-only'
  });
  localDom.window.HG_SocialMeetAdapter = {backendMode:()=> 'local',health:()=>({ok:true,mode:'local'})};
  localDom.window.eval(script);
  localDom.window.HG_SocialMeetProfileBridge.render();
  assert(localDom.window.document.body.textContent.includes('Ekte personmatching er ikke koblet til server ennå.'));
  localDom.window.close();

  console.log('Social Meet profile bridge tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

async function testOwnAliasEditor(){
  const dom=new JSDOM('<!doctype html><body><div id="social-meet-server-status"></div></body>',{
    url:'https://history-go.test/',runScripts:'outside-only'
  });
  const w=dom.window;
  const first={profileId:'public-profile-a',profileVisibility:'discoverable',
    consentVersion:'social_meet_identity_v1',displayName:'Historieutforsker'};
  let serverState={...first}, calls=[];
  w.HG_PublicProfileReadModel={
    getReadModel:()=>({identity:{displayName:'Lokalt ikke publisert'}}),
    validate:()=>({publicSafe:true})
  };
  w.HG_SocialMeetAdapter={
    backendMode:()=> 'fastapi',
    health:()=>({ok:true,mode:'fastapi'}),
    getMyProfile:async()=>({ok:true,profile:{...serverState}}),
    updateMyDisplayName:async update=>{
      calls.push(update);
      serverState={...serverState,displayName:update.displayName};
      return {ok:true,profile:{...serverState}};
    },
    upsertMyProfile:async()=>{throw new Error('Must not republish profile');}
  };
  w.eval(script);
  await tick();
  const mount=w.document.getElementById('social-meet-server-status');
  const input=mount.querySelector('[data-hg-social-profile-name]');
  assert(input,'discoverable server-owned profile has explicit name editor');
  assert.strictEqual(input.value,'Historieutforsker');
  assert(!w.localStorage.getItem('hg_social_meet_server_profile_state_v1').includes('Historieutforsker'));
  input.value='  Valgt navn  ';
  input.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.strictEqual(calls.length,0,'editing alone cannot publish');
  mount.querySelector('[data-hg-social-profile-name-save]').click();
  await tick(); await tick();
  assert.strictEqual(calls.length,1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(calls[0])),{
    displayName:'Valgt navn',expectedDisplayName:'Historieutforsker',
    expectedProfileId:'public-profile-a',previewConfirmed:true
  });
  assert.strictEqual(mount.querySelector('[data-hg-social-profile-name]').value,'Valgt navn');
  assert(!w.localStorage.getItem('hg_social_meet_server_profile_state_v1').includes('Valgt navn'));

  // A different auth session must fetch its own alias, never hydrate the old name.
  serverState={...first,profileId:'public-profile-b',displayName:'Annen profil'};
  w.dispatchEvent(new w.CustomEvent('aha:auth-ready'));
  await tick(); await tick();
  assert.strictEqual(mount.querySelector('[data-hg-social-profile-name]').value,'Annen profil');
  assert(!mount.textContent.includes('Valgt navn'));
  serverState={...serverState,profileVisibility:'private'};
  await w.HG_SocialMeetProfileBridge.refresh();
  assert.equal(w.HG_SocialMeetProfileBridge.buildProfilePayload().payload.displayName,'Annen profil');
  assert.equal(mount.querySelector('[data-hg-social-profile-name]'),null);
  dom.window.close();
}

testOwnAliasEditor().catch(error=>{console.error(error);process.exitCode=1;});
