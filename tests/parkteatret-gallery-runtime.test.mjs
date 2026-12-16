import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import test from "node:test";

const read = p => fs.readFileSync(p,"utf8");
const json = p => JSON.parse(read(p));
const source = json("data/places/musikk/oslo/places_musikk/parkteatret.json");
const index = json("data/places/places_index.json").filter(p=>p.id==="parkteatret");
const payload = json("data/runtime/place-open/parkteatret.json");
const review = json("reports/place-production/parkteatret-gallery-editorial-review-20261216.json");

test("Parkteatret gallery follows canonical source into generated place-open payload",()=>{
  assert.equal(index.length,1);
  assert.deepEqual(payload.place,{...index[0],...source,sourceFile:index[0].sourceFile});
  assert.equal(source.mediaGallery.length,89);
  assert.equal(new Set(source.mediaGallery.map(r=>r.sourceId)).size,89);
  const approved = new Map(review.rows.filter(r=>r.decision==="PASS").map(r=>[r.sourceId,r.sha256]));
  const addendum = json("reports/place-production/parkteatret-gallery-held-evidence-20261216.json");
  for (const row of addendum.decisions) {
    assert.equal(row.decision,"SITE_EVIDENCE_RESOLVED");
    approved.set(row.sourceId,row.sha256);
  }
  assert.equal(approved.size,89);
  for(const row of source.mediaGallery){
    assert.equal(row.editorialApproved,true);
    assert.equal(approved.get(row.sourceId),row.imageMeta.sha256);
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(row.image)).digest("hex"),row.imageMeta.sha256);
    assert.ok(row.imageMeta.credit && row.imageMeta.sourcePage && row.imageMeta.licenseUrl);
  }
  assert.deepEqual(source.mediaGallery.reduce((a,r)=>(a[r.section]=(a[r.section]||0)+1,a),{}),{main:28,standup2016:24,standup2017:37});
  assert.ok(payload.place.frontImage && payload.place.image && payload.place.frontImage!==payload.place.image);
  assert.ok(!index[0].mediaGallery,"large gallery must not enter map startup index");
});

test("Actual place-open loader retains all 89 approved photographs on hydration",async()=>{
  const requests=[];
  const ctx={
    console,URL,document:{baseURI:"https://example.test/History-Go/"},
    CustomEvent:class CustomEvent {constructor(type,init){this.type=type;this.detail=init?.detail;}},
    fetch:async url=>{requests.push(String(url));return {ok:true,json:async()=>structuredClone(payload)};},
    PLACES:[structuredClone(index[0])],HGPlaces:[],allPlaces:[],PEOPLE:[],RELATIONS:[],
    HGStories:{all:[],byId:{},byPlace:{}},HGEvents:{all:[],byId:{},byPlace:{}},
    HGBrands:{all:[],catalog:[],byId:{},byPlace:{}},dispatchEvent:()=>{}
  };
  ctx.window=ctx;
  vm.runInNewContext(read("js/data/place-open-loader.js"),ctx);
  const loaded=await ctx.HGPlaceOpen.preload("parkteatret");
  assert.equal(requests.length,1);
  assert.match(requests[0],/data\/runtime\/place-open\/parkteatret\.json$/);
  assert.equal(loaded.mediaGallery.length,89);
  assert.equal(ctx.PLACES[0].mediaGallery.length,89);
  assert.equal(loaded.frontImage,source.frontImage);
  assert.equal(loaded.image,source.image);
  await ctx.HGPlaceOpen.preload("parkteatret");
  assert.equal(requests.length,1);
});
