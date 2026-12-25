import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import {createMapIconTierPolicy} from "../js/ui/place-map-icon-tiers.mjs";
const data=JSON.parse(fs.readFileSync("data/places/map-icon-tiers.json","utf8"));
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
const blob=b=>crypto.createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
test("48 distinct types retain the 12 reviewed reusable variants and 36 original independent WebPs",()=>{
 const original=data.standardIcons.filter(a=>a.sourceKind==="type-original");
 assert.equal(new Set(data.standardIcons.map(a=>a.type)).size,data.standardIcons.length);
 assert.ok(data.standardIcons.length>=48);
 assert.ok(original.length>=36);
 for(const a of original){
  const b=fs.readFileSync(a.src);
  assert.equal(hash(b),a.sha256); assert.equal(blob(b),a.gitBlob);
  assert.equal(b.toString("ascii",0,4),"RIFF");assert.equal(b.toString("ascii",8,12),"WEBP");
  const png=fs.readFileSync(a.master.png),svg=fs.readFileSync(a.master.svg);
  assert.equal(hash(png),a.master.pngSHA256);assert.equal(hash(svg),a.master.svgSHA256);
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),512); assert.equal(png.readUInt32BE(20),512);assert.equal(png[25],6);
  assert.match(svg.toString(),/<svg\b/);
  assert.doesNotMatch(svg.toString().replace('xmlns="http://www.w3.org/2000/svg"',""),/<image\b|<script\b|https?:\/\/|(?:xlink:)?href=/i);
 }
});
test("explicit reviewed assignments resolve only to map-type fallback, never to place art",()=>{
 const policy=createMapIconTierPolicy(data), reviewed=data.assignments.filter(a=>a.review);
 assert.ok(reviewed.length>=76);
 const types=new Map(data.standardIcons.map(a=>[a.type,a]));
 for(const a of reviewed){
  const src=types.get(a.type).src;
  assert.ok(a.review.sourceCommit.match(/^[a-f0-9]{40}$/));assert.ok(a.review.sourceSHA256.match(/^[a-f0-9]{64}$/));assert.ok(a.review.runtimeSHA256.match(/^[a-f0-9]{64}$/));
  assert.deepEqual(policy.fallback(a.placeId),{src,tier:"standard",scope:"type",type:a.type});
  if(types.get(a.type).sourceKind==="type-original")assert.equal(policy.classify(a.placeId,src),null);
  assert.equal(policy.classify(a.placeId,"bilder/kart/steder/"+a.placeId+"-v99.webp").tier,"approved-illustration");
 }
 assert.equal(policy.fallback("galleri_mini_oslo"),null);
 for(const id of ["dysjanes_rivaisen_gravroys","hidlesnes_nernes_gravroys","varhaug_nervik","vardahaugen_lauareid"])assert.equal(policy.fallback(id),null);
});
