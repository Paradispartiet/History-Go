import test from "node:test";
import assert from "node:assert/strict";
import { expandFaunaPacks } from "../scripts/lib/nature-pack-rows.mjs";
test("flat fauna rows and order preserved",()=>{const a={id:"a"},b={id:"b",items:[1]}; assert.deepEqual(expandFaunaPacks([a,b]),[a,b]);assert.equal(expandFaunaPacks([a])[0],a);});
test("mixed nested packs expand without wrapper IDs",()=>{const a={id:"a",quiz_ids:["q1"]},b={id:"b",related_fauna_id:"f2"};assert.deepEqual(expandFaunaPacks([{kind:"emne_pack",id:"p",items:[a,{kind:"emne_pack",id:"n",items:[b]}]}]),[a,b]);});
test("empty pack contributes no rows",()=>assert.deepEqual(expandFaunaPacks([{kind:"emne_pack",id:"p",items:[]}]),[]));
test("malformed explicit pack fails",()=>assert.throws(()=>expandFaunaPacks([{kind:"emne_pack",id:"p"}]),/missing items/));
