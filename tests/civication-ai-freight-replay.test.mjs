import test from 'node:test';
import assert from 'node:assert/strict';
import {replayFreight} from '../js/Civication/ai/freight-replay.mjs';
function runChecks(replay,assert){
 const seed={synthetic:true,businesses:[{id:"supplier",placeId:"a",cashOre:100000,stock:{fabric:27,thread:27}},{id:"buyer",placeId:"b",cashOre:300000,stock:{}},{id:"carrier",placeId:"c",cashOre:50000,stock:{}}],drivers:[{id:"driver",employerId:"carrier",cashOre:0}]};
 const order={id:"s1",kind:"order",minute:60,supplierId:"supplier",buyerId:"buyer",carrierId:"carrier",driverId:"driver",route:{synthetic:true,from:"a",to:"b",minutes:30,distanceMeters:5000},freightOre:30000,wageOre:12000,lines:[{productId:"fabric",units:27,unitPriceOre:3000},{productId:"thread",units:27,unitPriceOre:2000}]};
 const dispatch={id:"s1",kind:"dispatch",minute:70},deliver={id:"s1",kind:"deliver",minute:100},delay={id:"s1",kind:"delay",minute:90,extraMinutes:20},cancel={id:"s1",kind:"cancel",minute:65};
 const checks=[
 ["reservation blocks inventory and cash",()=>{const r=replay(seed,[order],60);assert(r.businesses[0].reservedStock.fabric===27&&r.businesses[1].reservedOre===165000&&r.businesses[2].reservedOre===12000)}],
 ["dispatch does not credit buyer",()=>{const r=replay(seed,[order,dispatch],80);assert(r.businesses[0].stock.fabric===0&&!r.businesses[1].stock.fabric&&r.shipments[0].status==="in_transit")}],
 ["early delivery rejected",()=>{assert.throws(()=>replay(seed,[order,dispatch,{...deliver,minute:99}],100))}],
 ["delay moves arrival",()=>{assert.throws(()=>replay(seed,[order,dispatch,delay,deliver],120));assert(replay(seed,[order,dispatch,delay,{...deliver,minute:120}],120).shipments[0].status==="delivered")}],
 ["delivery conserves cash and goods for 27 units of two inputs",()=>{const r=replay(seed,[order,dispatch,deliver],100);assert(r.businesses[0].cashOre===235000&&r.businesses[1].cashOre===135000&&r.businesses[2].cashOre===68000&&r.drivers[0].cashOre===12000&&r.businesses[1].stock.fabric===27&&r.businesses[1].stock.thread===27);assert(r.businesses.reduce((a,b)=>a+b.cashOre,0)+r.drivers[0].cashOre===450000)}],
 ["duplicate delivery rejected",()=>assert.throws(()=>replay(seed,[order,dispatch,deliver,deliver],100))],
 ["cancellation releases all commitments",()=>{const r=replay(seed,[order,cancel],65);assert(r.businesses[0].stock.fabric===27&&r.businesses[0].reservedStock.fabric===0&&r.businesses[1].reservedOre===0&&r.businesses[2].reservedOre===0&&r.drivers[0].activeShipment===null)}],
 ["stock shortage rejected",()=>assert.throws(()=>replay(seed,[{...order,lines:[{...order.lines[0],units:28}]}],60))],
 ["unfunded buyer and carrier rejected",()=>{assert.throws(()=>replay(seed,[{...order,freightOre:200000}],60));assert.throws(()=>replay(seed,[{...order,wageOre:50001}],60))}],
 ["same driver cannot take parallel shipments",()=>assert.throws(()=>replay(seed,[order,{...order,id:"s2"}],60))],
 ["invalid route rejected",()=>assert.throws(()=>replay(seed,[{...order,route:{...order.route,to:"wrong"}}],60))],
 ["serialized replay is deterministic",()=>{const a=replay(seed,[order,dispatch,deliver],100),b=replay(JSON.parse(JSON.stringify(seed)),JSON.parse(JSON.stringify([order,dispatch,deliver])),100);assert(JSON.stringify(a)===JSON.stringify(b))}]
 ];return checks;
}
for (const [name,fn] of runChecks(replayFreight,assert)) test('9D-50 freight: '+name,fn);
