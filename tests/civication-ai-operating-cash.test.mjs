import test from 'node:test';
import assert from 'node:assert/strict';
import {replayOperatingCash} from '../js/Civication/ai/operating-cash.mjs';
function cases(replay,assert){
 const h={openingCashOre:200000,operations:{cashReserveOre:10000}};
 const ev=(minute,order,kind,amount,ref,units)=>({minute,order,kind,amount,ref,units});
 const reserve=ev(0,3,'freight-reserve',165000,'ship'),pay=ev(45,1,'freight-debit',165000,'ship');
 return [
 ['ordinary wage and material obligations share existing cash',()=>{const r=replay(h,[ev(0,3,'wage-reserve',12000),ev(0,3,'material-reserve',5000),ev(30,0,'wage-earned',12000),ev(30,1,'material-pay',5000,null,1),ev(10080,1,'wage-pay',12000)]);assert(r.balanceOre===183000&&r.materialPaidOre===5000&&r.paidWageOre===12000)}],
 ['freight blocks existing payroll and purchase commitments',()=>{const r=replay(h,[reserve]);assert(r.availableOre===25000&&r.freightReservedOre===165000);assert.throws(()=>replay(h,[reserve,ev(1,3,'wage-reserve',25001)]))}],
 ['buyer paid, supplier and carrier receive equal total',()=>{const b=replay(h,[reserve,pay]),s=replay(h,[ev(45,0,'freight-credit',135000,'ship:supplier')]),c=replay(h,[ev(45,0,'freight-credit',30000,'ship:carrier')]);assert(b.balanceOre===35000&&s.balanceOre===335000&&c.balanceOre===230000&&b.balanceOre+s.balanceOre+c.balanceOre===600000)}],
 ['carrier reserves wage and fuel before freight revenue',()=>{const r=replay(h,[ev(0,3,'freight-reserve',15000,'cost'),ev(10,1,'freight-debit',3000,'cost'),ev(45,0,'freight-credit',30000,'income'),ev(10080,1,'freight-debit',12000,'cost')]);assert(r.freightPaidOre===15000&&r.freightReceivedOre===30000&&r.freightReservedOre===0&&r.balanceOre===215000)}],
 ['cancellation releases buyer funds without cash movement',()=>{const r=replay(h,[reserve,ev(1,1,'freight-release',165000,'ship')]);assert(r.balanceOre===200000&&r.availableOre===190000&&r.freightPaidOre===0)}],
 ['fixed bills cannot consume freight-reserved cash',()=>{const r=replay(h,[reserve,ev(20,2,'bill',60000)]);assert(r.balanceOre===165000&&r.arrearsOre===25000&&r.freightReservedOre===165000);const end=replay(h,[reserve,ev(20,2,'bill',60000),pay]);assert(end.balanceOre===0&&end.arrearsOre===25000)}],
 ['duplicate or unreserved settlement fails closed',()=>{assert.throws(()=>replay(h,[pay]));assert.throws(()=>replay(h,[reserve,reserve]));assert.throws(()=>replay(h,[reserve,pay,pay]));assert.throws(()=>replay(h,[ev(45,0,'freight-credit',30000,'r'),ev(45,0,'freight-credit',30000,'r')]))}],
 ['unsafe and unknown event rejected',()=>{assert.throws(()=>replay(h,[ev(1,1,'freight-debit',-1,'ship')]));assert.throws(()=>replay(h,[ev(1,1,'typo',1)]))}],
 ['replay is deterministic and does not reorder input',()=>{const events=[pay,reserve],before=JSON.stringify(events),r=replay(h,events);assert(JSON.stringify(r)===JSON.stringify(replay(JSON.parse(JSON.stringify(h)),JSON.parse(JSON.stringify(events))))&&JSON.stringify(events)===before)}]
 ];
}
for(const [name,fn] of cases(replayOperatingCash,assert))test('9D-50E '+name,fn);
