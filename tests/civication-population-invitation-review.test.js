const { test } = require("node:test");
const assert = require("node:assert/strict");
const review = require("../js/Civication/systems/civicationPopulationInvitationReview.js");
const o={offer_id:"population-offer:fixture",occurrence_id:"fixture",candidate_id:"candidate_private_b02_001",friendId:"npc:candidate_private_b02_001",name:"Nora Bakke",activity:"lesesirkel",activity_id:"fixture-act",place_id:"deichman_bjorvika",kind:"library_shared_read",message:"Vil du møtes og snakke om den?",duration_minutes:45,npc_duration_minutes:60,earliest_start_absolute_minute:2520,latest_start_absolute_minute:2535,offered_absolute_minute:720,expires_absolute_minute:2520,status:"review_only",runtime_validation_required:true,send_invitation:false,charge_player:false};
const now=800;
const validation={offer_id:o.offer_id,activity_id:o.activity_id,place_id:o.place_id,start_absolute_minute:2520,checked_absolute_minute:now,schedule_confirmed:true,access_confirmed:true,identity_confirmed:true,npc_available:true,player_available:true,travel_minutes:25};
const answer=(overrides={})=>review.reviewResponse({offer:o,now,choice:"accept",history:[],validation,...overrides});
test("read-only invitation projection preserves identity, time and unknown price",()=>{
 const [v]=review.view([o],now,{deichman_bjorvika:"Deichman Bjørvika"});
 assert.equal(v.friendId,o.friendId);
 assert.equal(v.startLabel,"18.00");
 assert.equal(v.endLabel,"18.45");
 assert.equal(v.dayIndex,2);
 assert.equal(v.priceStatus,"unverified");
 assert.equal(v.productionMessage,false);
 assert.equal(v.interactive,false);
 assert.deepEqual(v.options.map(x=>x.id),["accept","decline","counter"]);
 assert.equal(review.view([{...o,latest_start_absolute_minute:2520}],now)[0].options.length,2);
 assert.equal(review.view([o,o],now).length,0);
 assert.equal(review.view([o],2520)[0].options.length,0);
});
test("accept, decline and counter are review intents, not committed appointments",()=>{
 for(const r of [answer(),answer({choice:"decline",validation:null}),answer({choice:"counter",proposedStart:2535,validation:{...validation,start_absolute_minute:2535}})]){
  assert.equal(r.ok,true);
  assert.equal(r.appointment_created,false);
  assert.equal(r.persisted,false);
  assert.equal(r.charged,false);
  assert.equal(r.requires_canonical_mail_transition,true);
 }
 assert.equal(answer({choice:"counter",proposedStart:2535,validation:{...validation,start_absolute_minute:2535}}).end_absolute_minute,2580);
});
test("stale, duplicate and out-of-window responses fail closed",()=>{
 for(const overrides of [{now:2520},{history:[{offer_id:o.offer_id}]},{choice:"unknown"},{choice:"counter",proposedStart:2536},{now:801},{validation:null}]){
  assert.equal(answer(overrides).ok,false);
 }
});
test("current availability, travel, access and exact activity identity are required",()=>{
 for(const changes of [{npc_available:false},{player_available:false},{access_confirmed:false},{identity_confirmed:false},{schedule_confirmed:false},{travel_minutes:2000},{place_id:"wrong"},{activity_id:"wrong"}]){
  assert.equal(answer({validation:{...validation,...changes}}).ok,false);
 }
});
