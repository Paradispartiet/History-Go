const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(path.join(__dirname,'../js/social/HGSocialMeetUI.js'),'utf8');
const id='44444444-4444-4444-8444-444444444444',sender='11111111-1111-4111-8111-111111111111',recipient='22222222-2222-4222-8222-222222222222';
const row=(patch={})=>({inviteId:id,senderProfileId:sender,recipientProfileId:recipient,version:5,status:'accepted',targetDisplayName:'Syntetisk navn',context:{contextId:'p1',title:'Sted'},actorCanAct:{canBlock:true,canReport:true},...patch});
function boot(invites=[row()],allow=true,backend='fastapi'){
 const dom=new JSDOM('<!doctype html><body></body>',{url:'https://example.test',runScripts:'outside-only'}),w=dom.window,calls=[],prompts=[];
 w.confirm=msg=>{prompts.push(msg);return allow};
 w.HG_SocialMeetBackend={backendMode:()=>backend,health:()=>({mode:backend}),listInvites:async()=>({ok:true,backend,invites}),
 blockInviteParticipant:async invite=>{calls.push(['block',invite.inviteId]);return {ok:true,block:{blockId:'55555555-5555-4555-8555-555555555555',status:'active'}}},
 reportInviteParticipant:async (invite,reason)=>{calls.push(['report',invite.inviteId,reason]);return {ok:true,receipt:{reportId:'66666666-6666-4666-8666-666666666666',status:'submitted'}}}};
 vm.runInContext(source,dom.getInternalVMContext());return {dom,w,calls,prompts};
}
const get=(w,action)=>w.document.querySelector('[data-hg-social-meet-safety="'+action+'"]');
const after=()=>new Promise(r=>setImmediate(r));
test('only actual FastAPI participant with safety capability sees the controls; forged invite is ignored',async()=>{
 for(const [r,backend] of [[row({actorCanAct:{}}),'fastapi'],[row({status:'blocked'}),'fastapi'],[row(),'supabase'],[row({senderProfileId:'bad'}),'fastapi']]){
  const {dom,w,calls}=boot([r],true,backend);try{await w.HG_SocialMeetUI.open();assert(!get(w,'block'));assert(!get(w,'report'));assert.deepEqual(calls,[]);}finally{dom.window.close()}
 }
 const {dom,w,calls}=boot();try{await w.HG_SocialMeetUI.open();assert(get(w,'block'));assert(get(w,'report'));
  const fake=w.document.createElement('button');fake.setAttribute('data-hg-social-meet-safety','block');fake.setAttribute('data-hg-social-meet-invite-id','00000000-0000-4000-8000-000000000000');w.document.body.append(fake);fake.click();await after();assert.deepEqual(calls,[]);
 }finally{dom.window.close()}
});
test('user can cancel the explicit block confirmation without server write',async()=>{
 const {dom,w,calls,prompts}=boot([row()],false);try{await w.HG_SocialMeetUI.open();get(w,'block').click();await after();assert.equal(prompts.length,1);assert.match(prompts[0],/Syntetisk navn/);assert.deepEqual(calls,[])}finally{dom.window.close()}
});
test('only an explicitly confirmed report with a selected allowed reason writes once and shows receipt',async()=>{
 const {dom,w,calls,prompts}=boot();try{await w.HG_SocialMeetUI.open();get(w,'report').click();await after();assert.deepEqual(calls,[]);assert.equal(prompts.length,0);
  const select=w.document.querySelector('[data-hg-social-meet-report-reason]');assert(select);select.value='harassment';get(w,'report').click();await after();
  assert.deepEqual(calls,[['report',id,'harassment']]);assert.equal(prompts.length,1);assert.match(w.document.getElementById('hgSocialMeetSheet').textContent,/Rapport mottatt/);
 }finally{dom.window.close()}
});
test('a confirmed block suppresses chat for the affected participant in the current inbox and reports server success',async()=>{
 const {dom,w,calls}=boot();try{await w.HG_SocialMeetUI.open();assert(w.document.querySelector('[data-hg-social-meet-chat]'));get(w,'block').click();get(w,'block')?.click();await after();
 assert.deepEqual(calls,[['block',id]]);assert.match(w.document.getElementById('hgSocialMeetSheet').textContent,/Blokkering registrert/);assert(!w.document.querySelector('[data-hg-social-meet-chat]'));assert(!get(w,'block'));
 }finally{dom.window.close()}
});
test('backend failure is not shown as success, does not auto retry or fall back',async()=>{
 const {dom,w,calls}=boot();try{w.HG_SocialMeetBackend.blockInviteParticipant=async invite=>{calls.push(invite.inviteId);return {ok:false,reason:'network_error'}};await w.HG_SocialMeetUI.open();get(w,'block').click();await after();assert.deepEqual(calls,[id]);assert.match(w.document.getElementById('hgSocialMeetSheet').textContent,/Kunne ikke bekrefte/);assert(!w.document.getElementById('hgSocialMeetSheet').textContent.includes('Blokkering registrert'));}finally{dom.window.close()}
});
test('fresh authenticated read of active block suppresses the current pair without exposing public IDs',async()=>{
 const {dom,w}=boot();try{
  w.HG_SocialMeetBackend.getMyProfile=async()=>({ok:true,profile:{profileId:sender}});
  w.HG_SocialMeetBackend.listBlocks=async()=>({ok:true,blocks:[{blockedProfileId:recipient,status:'active'}]});
  w.HG_SocialMeetBackend.listSubmittedReports=async()=>({ok:true,reports:[]});
  await w.HG_SocialMeetUI.open();const sheet=w.document.getElementById('hgSocialMeetSheet');
  assert.match(sheet.textContent,/Blokkert/);assert(!sheet.querySelector('[data-hg-social-meet-chat]'));
  assert(!sheet.querySelector('[data-hg-social-meet-action]'));assert(!sheet.textContent.includes(recipient));
 }finally{dom.window.close()}
});
test('unconfirmed safety reads do not claim absence of blocks and hold chat while preserving report ability',async()=>{
 const {dom,w}=boot();try{
  w.HG_SocialMeetBackend.getMyProfile=async()=>({ok:true,profile:{profileId:sender}});
  w.HG_SocialMeetBackend.listBlocks=async()=>({ok:false,reason:'database_unavailable'});
  w.HG_SocialMeetBackend.listSubmittedReports=async()=>({ok:true,reports:[]});
  await w.HG_SocialMeetUI.open();const sheet=w.document.getElementById('hgSocialMeetSheet');
  assert.match(sheet.textContent,/Sikkerhetsstatus kunne ikke bekreftes/);assert(!sheet.querySelector('[data-hg-social-meet-chat]'));
  assert(get(w,'report'));
 }finally{dom.window.close()}
});
test('a blocked participant can still be reported when the server allows it, without restoring contact',async()=>{
 const {dom,w,calls}=boot();try{
  w.HG_SocialMeetBackend.getMyProfile=async()=>({ok:true,profile:{profileId:sender}});
  w.HG_SocialMeetBackend.listBlocks=async()=>({ok:true,blocks:[{blockedProfileId:recipient,status:'active'}]});
  w.HG_SocialMeetBackend.listSubmittedReports=async()=>({ok:true,reports:[]});
  await w.HG_SocialMeetUI.open();
  assert(!get(w,'block'));assert(!w.document.querySelector('[data-hg-social-meet-chat]'));assert(get(w,'report'));
  w.document.querySelector('[data-hg-social-meet-report-reason]').value='unsafe_behavior';
  get(w,'report').click();await after();
  assert.deepEqual(calls,[['report',id,'unsafe_behavior']]);assert(!w.document.querySelector('[data-hg-social-meet-chat]'));
 }finally{dom.window.close()}
});
test('the safety overview reads own report status without exposing IDs or hidden moderation details',async()=>{
 const {dom,w,calls}=boot();try{
  w.HG_SocialMeetBackend.getMyProfile=async()=>({ok:true,profile:{profileId:sender}});
  w.HG_SocialMeetBackend.listBlocks=async()=>({ok:true,blocks:[{blockedProfileId:recipient,status:'active'}]});
  w.HG_SocialMeetBackend.listSubmittedReports=async()=>({ok:true,reports:[
   {reportId:'a1111111-1111-4111-8111-111111111111',reportedProfileId:recipient,relatedInviteId:id,status:'under_review',reasonCode:'harassment',privateModerationNote:'NEVER_DISPLAY'},
   {reportId:'b1111111-1111-4111-8111-111111111111',status:'closed',reasonCode:'spam'}
  ]});
  await w.HG_SocialMeetUI.open();const overview=w.document.querySelector('[data-hg-social-meet-safety-overview]');
  assert(overview);assert.match(overview.textContent,/Aktive blokkeringer: 1/);assert.match(overview.textContent,/Rapporter: 2/);
  assert.match(overview.textContent,/Under behandling/);assert.match(overview.textContent,/Avsluttet/);
  assert(!overview.textContent.includes(recipient));assert(!overview.textContent.includes('NEVER_DISPLAY'));assert.deepEqual(calls,[]);
 }finally{dom.window.close()}
});
test('unavailable report history is never displayed as zero reports',async()=>{
 const {dom,w}=boot();try{
  w.HG_SocialMeetBackend.getMyProfile=async()=>({ok:true,profile:{profileId:sender}});
  w.HG_SocialMeetBackend.listBlocks=async()=>({ok:true,blocks:[]});
  w.HG_SocialMeetBackend.listSubmittedReports=async()=>({ok:false,reason:'database_unavailable'});
  await w.HG_SocialMeetUI.open();const overview=w.document.querySelector('[data-hg-social-meet-safety-overview]');
  assert(overview);assert.match(overview.textContent,/Rapporthistorikk kunne ikke bekreftes/);
  assert(!overview.textContent.includes('Rapporter: 0'));
 }finally{dom.window.close()}
});
