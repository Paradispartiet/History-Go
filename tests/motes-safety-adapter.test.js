const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../js/social/HGSocialMeetAdapter.js'),'utf8');
const sender='11111111-1111-4111-8111-111111111111';
const recipient='22222222-2222-4222-8222-222222222222';
const stranger='33333333-3333-4333-8333-333333333333';
const id='44444444-4444-4444-8444-444444444444';
const blockId='55555555-5555-4555-8555-555555555555';
const reportId='66666666-6666-4666-8666-666666666666';
function boot(own=sender,overrides={}){
 const calls=[];const client={
  health:()=>({ok:true,enabled:true}),
  getMe:async()=>({ok:true,data:{profileId:own,userId:stranger}}),
  request:async(url,opts)=>{calls.push([url,opts?.method||'GET',opts?.body?JSON.parse(opts.body):null]);return {ok:true,data:url==='/social-meet/blocks'?{blockId,status:'active'}:{reportId,status:'submitted'}}},
  ...overrides
 };
 const win={HG_SOCIAL_MEET_BACKEND:'fastapi',HG_SocialMeetFastApiClient:client};
 vm.runInNewContext(source,{window:win});
 return {adapter:win.HG_SocialMeetAdapter,calls};
}
const record=(patch={})=>({inviteId:id,senderProfileId:sender,recipientProfileId:recipient,targetDisplayName:'Synthetic participant',actorCanAct:{canBlock:true,canReport:true},status:'accepted',version:7,...patch});
test('sender blocks only other public profile from fresh /me, not auth ID or client target',async()=>{
 const {adapter,calls}=boot();
 const r=await adapter.blockInviteParticipant(record({targetUserId:stranger}));
 assert.equal(r.ok,true);assert.equal(r.block.blockId,blockId);
 assert.deepEqual(calls,[['/social-meet/blocks','POST',{blockedProfileId:recipient,scope:'social_meet',relatedInviteId:id,sourceSurface:'socialMeetInbox'}]]);
});
test('recipient report uses sender public profile and only an allowlisted structured code',async()=>{
 const {adapter,calls}=boot(recipient);
 const r=await adapter.reportInviteParticipant(record(),'harassment');
 assert.equal(r.ok,true);assert.equal(r.receipt.reportId,reportId);
 assert.deepEqual(calls,[['/social-meet/reports','POST',{reportedProfileId:sender,relatedInviteId:id,reasonCode:'harassment',sourceSurface:'socialMeetInbox'}]]);
});
test('denies unknown actor, unavailable own profile, invalid invite, blocked or missing capability',async()=>{
 for(const [own,invite] of [[stranger,record()],[null,record()],[sender,record({inviteId:'bad'})],[sender,record({status:'blocked'})],[sender,record({actorCanAct:{}})],[sender,record({recipientProfileId:sender})]]){
  const {adapter,calls}=boot(own);assert.equal((await adapter.blockInviteParticipant(invite)).ok,false);assert.deepEqual(calls,[]);
 }
});
test('rejects arbitrary reason string and never sends free text or retries an uncertain write',async()=>{
 const {adapter,calls}=boot(sender,{request:async(url,opts)=>{calls.push([url,opts]);return {ok:false,reason:'network_error'}}});
 assert.equal((await adapter.reportInviteParticipant(record(),'private message')).ok,false);assert.equal(calls.length,0);
 assert.equal((await adapter.reportInviteParticipant(record(),'spam')).ok,false);assert.equal(calls.length,1);
});
test('read own submitted reports and blocks through authenticated canonical endpoints only',async()=>{
 const calls=[];const {adapter}=boot(sender,{request:async(url,opts)=>{calls.push([url,opts?.method||'GET']);return {ok:true,data:[{status:'submitted'}]}}});
 assert.equal((await adapter.listSubmittedReports()).reports.length,1);
 assert.equal((await adapter.listBlocks()).blocks.length,1);
 assert.deepEqual(calls,[['/social-meet/reports/submitted','GET'],['/social-meet/blocks','GET']]);
});
