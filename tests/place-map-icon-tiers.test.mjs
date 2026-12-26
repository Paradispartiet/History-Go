import "./place-map-icon-independent.test.mjs";
import "./place-map-icon-library-assets.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import {createMapIconTierPolicy} from "../js/ui/place-map-icon-tiers.mjs";
const JSONfile=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const data=JSONfile("data/places/map-icon-tiers.json");
const reg=JSONfile("data/places/map-logos.json");
const policy=createMapIconTierPolicy(data);
const church="bilder/kart/steder/criciuma_catedral_sao_jose-v1.webp";
const gold="bilder/kart/steder/paulus_kirke-v4.webp";
const standardId="criciuma_catedral_sao_jose", newId="criciuma_capela_sao_bras";
test("known standard and gold are classified on exact id and path, not city", ()=>{
 assert.equal(policy.classify(standardId,church).tier,"standard");
 assert.equal(policy.classify("paulus_kirke",gold).tier,"gold");
 assert.equal(policy.classify("criciuma_new","bilder/kart/steder/criciuma_new-v1.webp").tier,"approved-illustration");
 assert.equal(policy.classify(standardId,"bilder/kart/steder/criciuma_catedral_sao_jose-v2.webp").tier,"approved-illustration");
 assert.equal(policy.classify("different",church).tier,"approved-illustration");
});
test("exact reusable symbol and known former variant are available as map-only fallback", ()=>{
 assert.deepEqual(policy.fallback(newId),{src:church,tier:"standard",scope:"type",type:"church"});
 assert.equal(policy.fallback(standardId).src,church);
 assert.equal(policy.fallback("unknown"),null);
 assert.equal(policy.fallback("criciuma_capela_sao_roque"),null,"place-specific palette-and-bell symbol is not library reuse");
});
test("invalid, duplicate and unsafe policy records fail closed", ()=>{
 assert.equal(createMapIconTierPolicy(null).fallback(newId),null);
 assert.equal(createMapIconTierPolicy({...data,version:2}).fallback(newId),null);
 assert.equal(createMapIconTierPolicy({...data,assignments:[...data.assignments,data.assignments[0]]}).fallback(newId),null);
 const dup={...data,standardIcons:[...data.standardIcons,data.standardIcons.find(r=>r.type==="church")]};
 assert.equal(createMapIconTierPolicy(dup).fallback(newId),null);
 const invalid={...data,standardIcons:data.standardIcons.map(r=>r.type==="church"?{...r,sha256:"bad"}:r)};
 assert.equal(createMapIconTierPolicy(invalid).fallback(newId),null);
 assert.equal(policy.classify(standardId,"../bad.webp"),null);
 assert.equal(policy.classify(standardId,"https://x.example/photo.webp"),null);
 assert.equal(policy.classify("bad\npath",church),null);
});
test("source assets and explicit assignments match reviewed binaries and canonical IDs", ()=>{
 const variants=[...(reg.candidates??[]),...(reg.intakeVariants??[])];const keys=new Set();
 for(const x of data.variants){
  const key=x.placeId+"\n"+x.src;assert.ok(!keys.has(key));keys.add(key);
  const b=fs.readFileSync(x.src);
  assert.equal(crypto.createHash("sha256").update(b).digest("hex"),x.sha256);
  assert.equal(crypto.createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex"),x.gitBlob);
  const matching=variants.filter(v=>v.placeId===x.placeId&&v.src===x.src&&v.gitBlob===x.gitBlob);
  assert.equal(matching.length,1,`unique exact visual review for ${key}`);
  const review=matching[0].visualReview;
  if(review?.approved===true) continue;
  // A source-approved place can have a superseded symbolic variant retained
  // exclusively as an already registered shared fallback, not as current art.
  assert.equal(x.tier,"standard");
  assert.equal(review?.approved,false);
  assert.equal(review.status,"superseded");
  assert.equal(review.reviewedGitBlob,x.gitBlob);
  assert.ok(review.note?.trim()&&review.date&&review.reference);
  assert.equal(data.standardIcons.filter(a=>a.type===x.type&&a.sourcePlaceId===x.placeId&&a.src===x.src&&a.gitBlob===x.gitBlob&&a.sha256===x.sha256).length,1);
  const current=reg.approved.filter(a=>a.placeId===x.placeId);
  assert.equal(current.length,1);
  assert.notEqual(current[0].src,x.src);
  const replacement=variants.filter(v=>v.placeId===x.placeId&&v.src===current[0].src&&v.visualReview?.approved===true);
  assert.equal(replacement.length,1);
  assert.equal(replacement[0].visualReview.reviewedGitBlob,replacement[0].gitBlob);
  const next=fs.readFileSync(replacement[0].src);
  assert.equal(crypto.createHash("sha1").update(Buffer.from("blob "+next.length+"\0")).update(next).digest("hex"),replacement[0].gitBlob);
  assert.notEqual(policy.classify(x.placeId,current[0].src).tier,"standard");
  assert.deepEqual(policy.fallback(x.placeId),{src:x.src,tier:"standard",scope:"type",type:x.type});
 }
 const ids=new Set();
 for(const a of data.assignments){
  assert.ok(!ids.has(a.placeId));ids.add(a.placeId);
  const p=JSONfile(a.placeFile);assert.equal(p.id,a.placeId);
  assert.ok(a.reason.trim());assert.ok(policy.fallback(a.placeId));
 }
});
test("runtime redirects only standard variants into bounded separate small-image path; old and new gold win", ()=>{
 const code=fs.readFileSync("js/map.js","utf8");
 const start=code.indexOf("function mapLogoSrc("),end=code.indexOf("function syncMapMarkerImage(",start);
 const registry={getMapSource:id=>id===standardId?church:id==="paulus_kirke"?gold:""};
 const make=(favorite,registry)=>new Function("favoriteViewOnly","PLACE_MAP_LOGO_MIN_ZOOM","window","mapIconTierPolicy",code.slice(start,end)+"\nreturn { art:mapLogoSrc, standard:mapStandardSrc }")(favorite,11.5,{HGPlaceMapLogos:registry},policy);
 const normal=make(false,registry);
 assert.equal(normal.art(standardId,16),"");
 assert.equal(normal.standard(standardId,16),church);
 assert.equal(normal.standard(newId,16),church);
 assert.equal(normal.art(newId,16),"");
 assert.equal(normal.art("paulus_kirke",16),gold);
 assert.equal(normal.standard("paulus_kirke",16),"");
 assert.equal(normal.standard(newId,11.49),"");
 assert.equal(make(true,registry).standard(newId,16),"");
 assert.equal(make(true,registry).art("paulus_kirke",16),"");
 const upgraded=make(false,{getMapSource:id=>id===standardId?"bilder/kart/steder/criciuma_catedral_sao_jose-v2.webp":""});
 assert.equal(upgraded.art(standardId,16),"bilder/kart/steder/criciuma_catedral_sao_jose-v2.webp");
 assert.equal(upgraded.standard(standardId,16),church,"small icon remains fallback when gold cannot load or fit");
 const sizeFn=code.match(/function mapStandardIconSize\(zoom\) \{[^}]+\}/)[0];
 const size=new Function("PLACE_MAP_LOGO_MIN_ZOOM",sizeFn+"\nreturn mapStandardIconSize")(11.5);
 assert.equal(size(11.5),18);assert.equal(size(22),36);
 const visibleFn=code.match(/function standardMapIconVisible\(entry, zoom\) \{[^}]+\}/)[0];
 const visible=new Function("favoriteViewOnly","PLACE_MAP_LOGO_MIN_ZOOM",visibleFn+"\nreturn standardMapIconVisible")(false,11.5);
 assert.equal(visible({standardImage:{complete:true,naturalWidth:512}},16),true);
 assert.equal(visible({standardImage:{complete:true,naturalWidth:0}},16),false);
 assert.equal(visible({standardImage:{complete:false,naturalWidth:0}},16),false);
 assert.equal(visible({standardImage:{complete:true,naturalWidth:512}},11.49),false);
});
test("style separates standard from art and never changes the PlaceCard resolver or index", ()=>{
 const css=fs.readFileSync("css/place-map-logos.css","utf8");
 assert.match(css,/has-standard-map-icon img\[data-place-map-standard="1"\]/);
 assert.match(css,/has-place-illustration img\[data-place-map-logo="1"\]/);
 const code=fs.readFileSync("js/ui/place-map-logos.js","utf8");
 assert.doesNotMatch(code,/place-map-icon-tiers|standardMapIcon/);
});

test("app-ready is emitted only after the first route dependencies and requires a started router",()=>{
 const app=fs.readFileSync("js/app.js","utf8"),ready=app.indexOf("markAppReady();"),start=app.indexOf('safeRun("HGAppRouter.start"');
 for(const owner of ["loadHGUnlocks","loadHGDebates","loadHGReads","loadQuizAnswerShuffle","loadQuizzes","initQuizEngine","loadNextUpRuntime","loadHistoricalRoutesRuntime","loadRoutesRuntime"]){
  const pos=app.indexOf('safeRun("'+owner+'"');assert.ok(pos>=0&&pos<ready,owner+" before appReady");
 }
 assert.ok(ready<start);
 assert.match(app,/if \(window\.__HG_ROUTER_STARTED__ !== true\) \{\s*throw new Error/);
 const diagnostic=fs.readFileSync("tests/index-real-touch-debug-browser.mjs","utf8");
 assert.match(diagnostic,/async function ready\(page(?:,stage='initial')?\)\s*\{[\s\S]*?__HG_APP_READY__===true&&window\.__HG_ROUTER_STARTED__===true,null,\{timeout:90000/);
});
