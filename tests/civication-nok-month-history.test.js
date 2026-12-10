'use strict';
const assert = require('node:assert/strict');
const B = require('../js/Civication/core/civicationNokBudget');
const date = n => new Date(Date.UTC(2026,0,n)).toISOString().slice(0,10);
const wallet={balance:1000,nok_v1:{active:true,version:1,
 payrollLedger:[{monthId:'2025-12',paidDateISO:'2026-01-01',grossCents:200000,taxCents:50000},{monthId:'2026-01',paidDateISO:'2026-02-01',grossCents:300000,taxCents:80000}],
 invoices:[{id:'rent1',title:'Husleie',status:'paid',paidDateISO:'2026-01-02',amountNok:500},{id:'rent2',status:'open',amountNok:500}],
 shopping:{purchases:[{requestId:'food',gameDateISO:'2026-02-03',amountNok:100}]},
 restaurantPurchases:[{requestId:'meal',restaurantId:'r',dishName:'Mat',gameDateISO:'2026-01-31',amountMinor:8000}],
 socialDiningPurchases:[{mailId:'shared',restaurantId:'r',dishName:'Mat',gameDateISO:'2026-02-01',amountMinor:9000}],
 transportPasses:[{id:'pass',startsAtGameMinute:32*1440,amountNok:70}],
 cultureTicketPurchases:[{id:'32:culture-ticket:show',eventId:'show',eventTitle:'Teater',dayIndex:32,amountMinor:81000,currency:'NOK',status:'paid',eventDateISO:'2026-02-02',gameDateISO:'2026-02-01',sourceUrl:'https://example.test/event',priceSourceUrl:'https://example.test/price'}]}};
const before=JSON.stringify(wallet);
const result=B.previousMonthlyCashFlows(wallet,'2026-03','2026-01',date);
assert.deepEqual(result.map(x=>x.monthId),['2026-02','2026-01']);
const [feb,jan]=result;
assert.equal(jan.incomeCents,150000);
assert.equal(jan.invoiceCents,50000);
assert.equal(jan.restaurantCents,8000);
assert.equal(jan.expenseCents,58000);
assert.equal(jan.netCents,92000);
assert.equal(feb.incomeCents,220000);
assert.equal(feb.groceryCents,10000);
assert.equal(feb.transportCents,7000);
assert.equal(feb.restaurantCents,9000);
assert.equal(feb.cultureCents,81000);
assert.equal(feb.expenseCents,107000);
assert.equal(feb.netCents,113000);
assert.equal(feb.entries.length,5);
assert.deepEqual(feb,B.monthlyCashFlow(wallet,'2026-02',date));
assert.equal(JSON.stringify(wallet),before);
assert.deepEqual(B.previousMonthlyCashFlows(wallet,'2026-01','2026-01',date),[]);
assert.deepEqual(B.previousMonthlyCashFlows(wallet,'2026-02','2026-01',date).map(x=>x.monthId),['2026-01']);
assert.deepEqual(B.previousMonthlyCashFlows(wallet,'2027-01','2026-01',date).map(x=>x.monthId),['2026-12','2026-11']);
assert.equal(B.previousMonthlyCashFlows(wallet,'2026-13','2026-01',date),null);
assert.equal(B.previousMonthlyCashFlows(wallet,'2026-01','2026-02',date),null);
assert.equal(B.previousMonthlyCashFlows({balance:0},'2026-02','2026-01',date),null);
const corrupted=JSON.parse(before);corrupted.nok_v1.restaurantPurchases.push(corrupted.nok_v1.restaurantPurchases[0]);
assert.equal(B.previousMonthlyCashFlows(corrupted,'2026-03','2026-01',date),null);
assert.deepEqual(B.previousMonthlyCashFlows(JSON.parse(before),'2026-03','2026-01',date),result);
console.log('PASS: previous calendar-month statements, actual receipts, year rollover and read-only projection (24 assertions).');
