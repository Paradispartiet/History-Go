const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(path.join(__dirname,'../js/social/HGSocialMeetUI.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const invite=(id,status,actorCanAct={})=>({inviteId:id,status,actorCanAct,version:7,context:{contextId:'place1',title:id},presetLabel:'Kunnskapsmøte',targetUserId:'opaque-private-id'});
function setup(result,onAction=async()=>({ok:false,reason:'conflict'})){
 const dom=new JSDOM('<!doctype html><body></body>',{url:'https://example.test/',runScripts:'outside-only'});
 const win=dom.window;const calls=[];
 win.HG_SocialMeetBackend={backendMode:()=> 'fastapi',health:()=>({mode:'fastapi'}),listInvites:async()=>typeof result==='function'?await result():result};
 for(const action of ['accept','decline','cancel','complete'])win.HG_SocialMeetBackend[action+'Invite']=async(id,version)=>{calls.push([action,id,version]);return onAction(action,id,version)};
 win.HG_Spotmeeting={acceptSpotmeetingInvite:()=>{calls.push(['LOCAL']);return {ok:true}},cancelSpotmeetingInvite:()=>{calls.push(['LOCAL']);return{ok:true}}};
 vm.runInContext(source,dom.getInternalVMContext());return{dom,win,calls};
}
const card=(w,id)=>[...w.document.querySelectorAll('.hg-social-card')].find(n=>n.querySelector('strong').textContent===id);
const actions=n=>[...n.querySelectorAll('[data-hg-social-meet-action]')].map(b=>b.getAttribute('data-hg-social-meet-action'));
test('real inbox only displays server-authorized controls for sender and recipient',async()=>{
 const {dom,win,calls}=setup({ok:true,backend:'fastapi',invites:[invite('sent','pending',{canCancel:true}),invite('received','pending',{canAccept:true,canDecline:true}),invite('unknown','pending')]});
 try{await win.HG_SocialMeetUI.open();
  assert.deepEqual(actions(card(win,'sent')),['cancel']);
  assert.deepEqual(actions(card(win,'received')),['accept','decline']);
  assert.deepEqual(actions(card(win,'unknown')),[]);
  assert.match(card(win,'sent').textContent,/Sendt/);
  assert.match(card(win,'received').textContent,/Mottatt/);
  assert(!win.document.querySelector('#hgSocialMeetSheet').textContent.includes('opaque-private-id'));
  assert.equal(calls.length,0);
 }finally{dom.window.close()}
});
test('real transitions pass current version, reject forged actions and never fall back to local demo',async()=>{
 const {dom,win,calls}=setup({ok:true,backend:'fastapi',invites:[invite('sent','pending',{canCancel:true})]});
 try{await win.HG_SocialMeetUI.open();let c=card(win,'sent');
  const forged=win.document.createElement('button');forged.setAttribute('data-hg-social-meet-action','accept');forged.setAttribute('data-hg-social-meet-invite-id','sent');c.append(forged);forged.click();await tick();assert.deepEqual(calls,[]);
  c=card(win,'sent');c.querySelector('[data-hg-social-meet-action="cancel"]').click();await tick();await tick();
  assert.deepEqual(calls,[['cancel','sent',7]]);
  assert.match(win.document.querySelector('#hgSocialMeetSheet').textContent,/Kunne ikke oppdatere/);
  assert(win.document.querySelector('[data-hg-social-meet-retry]'), 'failed server mutation offers a read-only refresh');
 }finally{dom.window.close()}
});
test('expired, reported and blocked invites move out of pending and expose no mutations',async()=>{
 const {dom,win}=setup({ok:true,backend:'fastapi',invites:['expired','reported','blocked'].map(state=>invite(state,state,{canCancel:true,canAccept:true}))});
 try{await win.HG_SocialMeetUI.open();assert.match(win.document.querySelector('[data-hg-social-meet-tab="pending"]').textContent,/\(0\)/);
  win.document.querySelector('[data-hg-social-meet-tab="declinedCancelled"]').click();
  for(const state of ['expired','reported','blocked'])assert.deepEqual(actions(card(win,state)),[]);
 }finally{dom.window.close()}
});
test('database failure does not claim there are zero meetings and lets user retry read-only',async()=>{
 let reads=0;
 const {dom,win,calls}=setup(()=>{reads++;return reads===1?{ok:false,reason:'database_unavailable'}:{ok:true,backend:'fastapi',invites:[invite('sent','pending',{canCancel:true})]}});
 try{await win.HG_SocialMeetUI.open();let sheet=win.document.querySelector('#hgSocialMeetSheet');
  assert.match(sheet.textContent,/database/i);assert(!sheet.textContent.includes('Ingen møteforslag'));
  assert.equal(sheet.querySelectorAll('[data-hg-social-meet-tab]').length,0);
  const retry=sheet.querySelector('[data-hg-social-meet-retry]');assert(retry);retry.click();await tick();await tick();
  assert(card(win,'sent'));assert.equal(reads,2);assert.equal(calls.length,0);
 }finally{dom.window.close()}
});

test('partial real inbox exposes load-more, follows cursor once and preserves unique records',async()=>{
 const {dom,win,calls}=setup({ok:true,backend:'fastapi',invites:[]});
 const queries=[];
 win.HG_SocialMeetBackend.listInvites=async(options)=>{
  queries.push(options.cursor||0);
  if(!options.cursor)return {ok:true,backend:'fastapi',invites:[invite('first','pending',{canCancel:true})],cursor:101,hasMore:true};
  assert.equal(options.cursor,101);
  return {ok:true,backend:'fastapi',invites:[invite('first','pending',{canCancel:true}),invite('second','pending',{canAccept:true})],cursor:102,hasMore:false};
 };
 try{
  await win.HG_SocialMeetUI.open({filter:'place',placeId:'place1'});
  let sheet=win.document.querySelector('#hgSocialMeetSheet');
  assert.match(sheet.textContent,/flere møter/i);
  assert.equal(win.HG_SocialMeetUI.getPlaceSummary('place1').known,false);
  sheet.querySelector('[data-hg-social-meet-more]').click();await tick();await tick();
  assert.deepEqual(queries,[0,101]);
  assert.equal(sheet.querySelectorAll('.hg-social-card').length,2);
  assert(!sheet.querySelector('[data-hg-social-meet-more]'));
  assert.equal(win.HG_SocialMeetUI.getPlaceSummary('place1').known,true);
  assert.equal(calls.length,0);
 }finally{dom.window.close()}
});

test('pending transition cannot be submitted twice while server response is outstanding',async()=>{
 let resolve;
 const pending=new Promise(r=>{resolve=r});
 const {dom,win,calls}=setup({ok:true,backend:'fastapi',invites:[invite('request','pending',{canAccept:true,canDecline:true})]},()=>pending);
 try{
  await win.HG_SocialMeetUI.open();let c=card(win,'request');
  const accept=c.querySelector('[data-hg-social-meet-action="accept"]');
  const decline=c.querySelector('[data-hg-social-meet-action="decline"]');
  accept.click();decline.click();await tick();assert.equal(calls.length,1);
  assert(decline.disabled);
  resolve({ok:false,reason:'conflict'});await tick();await tick();
  assert(!card(win,'request').querySelector('[data-hg-social-meet-action="decline"]').disabled);
 }finally{dom.window.close()}
});

test('private chat cannot be opened from an unrelated opaque invite id',async()=>{
 const {dom,win}=setup({ok:true,backend:'fastapi',invites:[]});
 try{
  await win.HG_SocialMeetUI.open();
  const sheet=win.document.querySelector('#hgSocialMeetSheet');
  const fake=win.document.createElement('button');fake.setAttribute('data-hg-social-meet-chat','22222222-2222-4222-8222-222222222222');sheet.append(fake);
  fake.click();assert.equal(sheet.querySelectorAll('iframe').length,0);
 }finally{dom.window.close()}
});
