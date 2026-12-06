#!/usr/bin/env node
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"..","js/Civication/core/civicationNokBudget.js"),"utf8");
const window={};vm.runInNewContext(source,{window});
const cash=window.CivicationNokBudget.monthlyCashFlow;
const receipt={id:"31:culture-ticket:fixture_cinema",eventId:"fixture_cinema",eventTitle:"Testforestilling",
  dayIndex:31,eventDateISO:"2026-02-01",gameDateISO:"2026-01-31",currency:"NOK",status:"paid",amountMinor:10000,
  sourceUrl:"https://example.org/program",priceSourceUrl:"https://example.org/prices"};
const wallet={balance:500,nok_v1:{active:true,version:1,restaurantPurchases:[
  {requestId:"food",restaurantId:"cafe",dishName:"Testrett",gameDateISO:"2026-01-31",amountMinor:4900}],
  cultureTicketPurchases:[receipt]}};
const frozen=JSON.stringify(wallet);
const a=cash(wallet,"2026-01");
assert.equal(a.ok,true);
assert.equal(a.cultureCents,10000);
assert.equal(a.restaurantCents,4900);
assert.equal(a.transportCents,0);
assert.equal(a.groceryCents,0);
assert.equal(a.expenseCents,14900);
assert.equal(a.netCents,-14900);
assert.equal(a.entries.filter(e=>e.category==="culture").length,1);
assert.equal(a.entries.find(e=>e.category==="culture").label,"Kultur: Testforestilling");
assert.equal(a.entries.find(e=>e.category==="culture").dateISO,"2026-01-31");
assert.equal(cash(wallet,"2026-02").cultureCents,0);
assert.equal(JSON.stringify(wallet),frozen);
const old={balance:500,nok_v1:{active:true,version:1}};
assert.equal(cash(old,"2026-01").ok,true);
assert.equal(cash(old,"2026-01").cultureCents,0);
assert.equal(cash(old,"2026-01").expenseCents,0);
const corrupt=rows=>cash({...wallet,nok_v1:{...wallet.nok_v1,cultureTicketPurchases:rows}},"2026-01");
for(const patch of [{amountMinor:-1},{amountMinor:0},{amountMinor:100.5},{currency:"EUR"},{status:"reserved"},
  {id:"wrong"},{eventId:""},{eventTitle:""},{dayIndex:0},{eventDateISO:"2026-02-31"},
  {gameDateISO:"2026-02-02"},{sourceUrl:"http://example.org/program"},{priceSourceUrl:""}]){
  assert.equal(corrupt([{...receipt,...patch}]).reason,"INVALID_PAYMENT_HISTORY");
}
assert.equal(corrupt([receipt,receipt]).reason,"INVALID_PAYMENT_HISTORY");
assert.equal(corrupt({}).reason,"INVALID_PAYMENT_HISTORY");
const noPayment={...old,nok_v1:{...old.nok_v1,cultureReservations:[receipt]}};
assert.equal(cash(noPayment,"2026-01").cultureCents,0);
assert.equal(cash(noPayment,"2026-01").expenseCents,0);
console.log("PASS: cultural ticket ledger, separate category, payment date and invalid-history rejection");
