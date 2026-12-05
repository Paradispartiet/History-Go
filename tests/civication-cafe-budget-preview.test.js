#!/usr/bin/env node
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
let writes=0, wallet={balance:240,nok_v1:{active:true,version:1,restaurantPurchases:[]}};
const localStorage={getItem:()=>null,setItem:()=>{writes++;throw Error("Preview must not write");}};
const window={CivicationCalendar:{getClock:()=>({dayIndex:1})},CivicationState:{
getWallet:()=>wallet,updateWallet:()=>{writes++;throw Error("Preview must not charge");}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","js/Civication/systems/civicationMealPlan.js"),"utf8"),{window,localStorage,URL});
const api=window.CivicationMealPlan;
const now=Date.parse("2026-11-18T10:00:00+01:00");
const row={restaurant:{id:"fixture-cafe",name:"Fixture cafe",address:"Fixture, Oslo",city:"Oslo"},
dish:{name:"Kaffe",currency:"NOK",priceMinor:4900,priceKind:"exact"},match:{type:"exact"},
menu:{sourceUrl:"https://example.org/menu",observedAt:"2026-11-18T08:00:00+01:00",lastCheckedAt:"2026-11-18T09:00:00+01:00",freshUntil:"2026-11-18T17:00:00+01:00"}};
const quote=()=>api.previewCafeVisit(row,row.restaurant.id,now);
const q=quote();
assert.equal(q.ok,true);assert.equal(q.amountMinor,4900);assert.equal(q.balanceMinor,24000);
assert.equal(q.afterPurchaseMinor,19100);assert.equal(q.affordable,true);assert.equal(q.priceOnly,true);
assert.equal(q.restaurantId,"fixture-cafe");assert.equal(q.remainingRestaurantBudgetMinor,null);
assert.equal(api.previewCafeVisit(row,"different-branch",now).reason,"BRANCH_REQUIRED");
assert.equal(api.previewCafeVisit({...row,dish:{...row.dish,priceKind:"from"}},row.restaurant.id,now).reason,"EXACT_PRICE_REQUIRED");
assert.equal(api.previewCafeVisit({...row,dish:{...row.dish,priceKind:"unspecified"}},row.restaurant.id,now).reason,"EXACT_PRICE_REQUIRED");
assert.equal(api.previewCafeVisit({...row,dish:{...row.dish,currency:"EUR"}},row.restaurant.id,now).reason,"EXACT_PRICE_REQUIRED");
assert.equal(api.previewCafeVisit(row,row.restaurant.id,Date.parse("2026-11-18T18:00:00+01:00")).reason,"MENU_EVIDENCE_REQUIRED");
assert.equal(api.previewCafeVisit({...row,match:{type:"contains"}},row.restaurant.id,now).reason,"DISH_MATCH_REQUIRED");
assert.equal(api.previewCafeVisit({...row,menu:{...row.menu,sourceUrl:"http://example.org/menu"}},row.restaurant.id,now).reason,"MENU_EVIDENCE_REQUIRED");
wallet.balance=20;assert.equal(quote().affordable,false);assert.equal(quote().afterPurchaseMinor,-2900);
wallet.nok_v1.active=false;assert.equal(quote().reason,"NOK_NOT_ACTIVE");assert.equal(writes,0);assert.equal(wallet.balance,20);
const engebret={id:"fixture-database-id",slug:"engebret-cafe-oslo",name:"Engebret Café",city:"Oslo",
address:"Bankplassen 1, 0151 Oslo",latitude:59.9089512,longitude:10.742127100000062};
const link=api.resolveFysenPlace(engebret);
assert.equal(link.placeId,"cafe_engebret");
assert.equal(link.restaurantId,"fixture-database-id");
assert.equal(link.buildingAddress,"Bankplassen 1B, 0151 Oslo");
assert.equal(api.resolveFysenPlace({...engebret,address:"Bankplassen 1B, 0151 Oslo"}).placeId,"cafe_engebret");
assert.equal(api.resolveFysenPlace({...engebret,address:"Bankplassen 2, 0151 Oslo"}),null);
assert.equal(api.resolveFysenPlace({...engebret,latitude:59.92}),null);
assert.equal(api.resolveFysenPlace({...engebret,longitude:null}),null);
assert.equal(api.resolveFysenPlace({...engebret,slug:"wrong-branch"}),null);
assert.equal(api.resolveFysenPlace({...engebret,slug:undefined}),null);
assert.equal(api.resolveFysenPlace({...engebret,city:"Bergen"}),null);
wallet.nok_v1.active=true;wallet.balance=240;
assert.equal(api.previewCafeVisit({...row,restaurant:engebret},engebret.id,now).mapLink.placeId,"cafe_engebret");
assert.equal(api.previewCafeVisit({...row,restaurant:engebret},row.restaurant.id,now).reason,"BRANCH_REQUIRED");
assert.equal(api.previewCafeVisit(row,row.restaurant.id,now).mapLink,null);
assert.equal(writes,0);
console.log("PASS: read-only cafe budget and curated map linkage");
