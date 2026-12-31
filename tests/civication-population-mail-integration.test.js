const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const read=p=>fs.readFileSync(path.join(__dirname,"..","js/Civication/systems",p),"utf8");
function setup(){
 const storage=new Map(), localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))};
 const window={dispatchEvent(){},HG_CiviEngine:{answer(){throw Error("wrong answer route")}}};
 const context={window,localStorage,Event:class Event{constructor(type){this.type=type}},console};
 vm.runInNewContext(read("civicationPopulationInvitationReview.js"),context);
 const reload=()=>vm.runInNewContext(read("civicationMailEngine.js"),context);
 reload();
 const offer={offer_id:"population-offer:fixture",occurrence_id:"fixture",candidate_id:"candidate_private_b02_001",friendId:"npc:candidate_private_b02_001",name:"Nora Bakke",activity:"lesesirkel",activity_id:"fixture-act",place_id:"deichman_bjorvika",kind:"library_shared_read",message:"Vil du møtes og snakke om den?",duration_minutes:45,npc_duration_minutes:60,earliest_start_absolute_minute:2520,latest_start_absolute_minute:2535,offered_absolute_minute:720,expires_absolute_minute:2520,status:"review_only",runtime_validation_required:true,send_invitation:false,charge_player:false};
 let now=800,available=true;
 window.CivicationPopulationRuntimeAdapter={getAbsoluteMinute:()=>now,getReviewOffer:id=>id===offer.offer_id?offer:null,validateReviewResponse:(id,choice,start)=>({offer_id:id,activity_id:offer.activity_id,place_id:offer.place_id,start_absolute_minute:choice==="counter"?start:2520,checked_absolute_minute:now,schedule_confirmed:available,access_confirmed:true,identity_confirmed:true,npc_available:true,player_available:true,travel_minutes:25})};
 return {window,storage,offer,reload,setAvailable:v=>available=v,setNow:v=>now=v,enable:()=>window.CIVICATION_POPULATION_INVITATIONS_ENABLED=true,mail:()=>window.CivicationMailEngine};
}
test("population invitation review is disabled by default and makes no writes",()=>{
 const s=setup();
 assert.equal(s.mail().registerPopulationInvitationReview(s.offer.offer_id).reason,"not_enabled");
 assert.equal(s.storage.size,0);
});
test("review envelopes use canonical private mail, not the appointment or generic answer engine",async()=>{
 const s=setup();s.enable();
 assert.equal(s.mail().registerPopulationInvitationReview("unknown").reason,"unknown_offer");
 const r=s.mail().registerPopulationInvitationReview(s.offer.offer_id);
 assert.equal(r.ok,true);
 assert.equal(r.mail.event.channel,"private");
 assert.equal(r.mail.event.activityProposal,undefined);
 assert.equal((await s.mail().answerMail(r.mail.id,"accept")).reason,"population_review_response_required");
 assert.equal(s.mail().registerPopulationInvitationReview(s.offer.offer_id).reason,"duplicate_key");
});
test("a revalidated counter intent persists across reload without creating an appointment",()=>{
 const s=setup();s.enable();const mail=s.mail();
 assert.equal(mail.sendMail({id:"ordinary",mail_type:"system",subject:"Ordinary"}).ok,true);
 const id=mail.registerPopulationInvitationReview(s.offer.offer_id).mail.id;
 s.setAvailable(false);
 assert.equal(mail.respondToPopulationInvitationReview(id,"accept").reason,"runtime_revalidation_required");
 s.setAvailable(true);
 assert.equal(mail.respondToPopulationInvitationReview(id,"counter",2536).ok,false);
 const result=mail.respondToPopulationInvitationReview(id,"counter",2535);
 assert.equal(result.ok,true);
 assert.equal(result.persisted,true);
 assert.equal(result.appointment_created,false);
 assert.equal(result.charged,false);
 assert.equal(mail.respondToPopulationInvitationReview(id,"accept").reason,"not_pending");
 s.reload();
 assert.equal(s.mail().getMail(id).event.populationReview.status,"counter_review_requested");
 assert.equal(s.mail().getMail(id).resolved,true);
 assert.equal(s.mail().getMail("ordinary").resolved,false);
 assert.equal(s.mail().registerPopulationInvitationReview(s.offer.offer_id).reason,"duplicate_key");
});
test("expired offers cannot be registered or answered",()=>{
 const s=setup();s.enable();
 const id=s.mail().registerPopulationInvitationReview(s.offer.offer_id).mail.id;
 s.setNow(2520);
 assert.equal(s.mail().respondToPopulationInvitationReview(id,"decline").reason,"expired");
 assert.equal(s.mail().getMail(id).resolved,false);
});

test("canonical mailbox preserves immutable offer and response history across reload",()=>{
 const s=setup();s.enable();const mail=s.mail();
 const id=mail.registerPopulationInvitationReview(s.offer.offer_id).mail.id;
 const snapshot=mail.getPopulationInvitationSnapshot(s.offer.offer_id);
 assert.equal(snapshot.activity_id,s.offer.activity_id);
 snapshot.message="modified";
 assert.notEqual(mail.getPopulationInvitationSnapshot(s.offer.offer_id).message,"modified");
 assert.equal(mail.getPopulationInvitationHistory()[0].status,"pending");
 s.offer.activity_id="changed";
 assert.equal(mail.respondToPopulationInvitationReview(id,"accept").reason,"offer_changed");
 s.offer.activity_id="fixture-act";
 assert.equal(mail.respondToPopulationInvitationReview(id,"counter",2535).ok,true);
 s.reload();
 assert.equal(s.mail().getPopulationInvitationHistory()[0].status,"counter_review_requested");
 assert.equal(s.mail().getMail(id).event.activityProposal,undefined);
});
test("expiry resolves an envelope exactly once, including after reopening",()=>{
 const s=setup();s.enable();
 const id=s.mail().registerPopulationInvitationReview(s.offer.offer_id).mail.id;
 s.setNow(2520);
 assert.equal(s.mail().expirePopulationInvitationReviews(),1);
 assert.equal(s.mail().expirePopulationInvitationReviews(),0);
 s.reload();
 assert.equal(s.mail().getMail(id).event.populationReview.status,"expired");
 assert.equal(s.mail().getPopulationInvitationHistory()[0].status,"expired");
 assert.equal(s.mail().respondToPopulationInvitationReview(id,"decline").reason,"not_pending");
});
test("new occurrences from the same character respect the canonical cooldown",()=>{
 const s=setup();s.enable();const mail=s.mail();
 const id=mail.registerPopulationInvitationReview(s.offer.offer_id).mail.id;
 assert.equal(mail.respondToPopulationInvitationReview(id,"decline").ok,true);
 Object.assign(s.offer,{offer_id:"population-offer:second",occurrence_id:"second",offered_absolute_minute:800,earliest_start_absolute_minute:2600,latest_start_absolute_minute:2615,expires_absolute_minute:2600});
 assert.equal(mail.registerPopulationInvitationReview(s.offer.offer_id).reason,"candidate_cooldown");
 s.setNow(11000);
 Object.assign(s.offer,{offered_absolute_minute:11000,earliest_start_absolute_minute:12000,latest_start_absolute_minute:12015,expires_absolute_minute:12000});
 assert.equal(mail.registerPopulationInvitationReview(s.offer.offer_id).ok,true);
});
