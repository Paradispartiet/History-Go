import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { JSDOM } from 'jsdom';
const source=fs.readFileSync('js/ui/place-card.js','utf8');
function setup(){
 const dom=new JSDOM('<div class="pc-heading-content"></div>');
 const start=source.indexOf('function renderPlaceCardPhotoCaption(');
 assert.ok(start>=0,'photo caption renderer exists');
 const end=source.indexOf('\n}',start)+2;
 const context={};vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 return {dom,render:context.renderPlaceCardPhotoCaption,host:dom.window.document.querySelector('div')};
}
test('historical photo date is visible and cleared when switching to current photos',()=>{
 const {dom,render,host}=setup();
 const meta={historicalOnly:true,historicalCaption:'Y-blokka i 2008, før rivingen i 2020.'};
 render(host,meta);assert.equal(host.querySelector('.pc-photo-caption').textContent,meta.historicalCaption);
 render(host,meta);assert.equal(host.querySelectorAll('.pc-photo-caption').length,1);
 render(host,{});assert.equal(host.querySelector('.pc-photo-caption'),null);dom.window.close();
});
test('photo caption is rendered as text rather than executable markup',()=>{
 const {dom,render,host}=setup();
 render(host,{historicalOnly:true,historicalCaption:'2008 <img src=x onerror=alert(1)>'});
 assert.equal(host.querySelector('img'),null);assert.match(host.textContent,/2008 <img/);dom.window.close();
});

// Preserve the existing source allowlist and independently verify the exact
// public-domain Commons attribution path for an actual corrected photo.
const viewerSource=fs.readFileSync('js/ui/place-card-image-viewer.js','utf8');
const fagSource=fs.readFileSync('js/fagverk-sted.js','utf8');
const canonical=JSON.parse(fs.readFileSync('data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_04/tollpakkhuset.json','utf8'));
function viewerCredit(place,field='image',actual=null){
 const start=viewerSource.indexOf('  function originalCredit(image)');
 const end=viewerSource.indexOf('  function updateCaption(image)',start);
 assert.ok(start>=0&&end>start);
 const baseURI='https://history.invalid/';
 const context={URL,document:{baseURI},card:{dataset:{currentPlaceId:place.id}},window:{HGPlaceUnifiedSurface:{currentPlace:()=>place}}};
 vm.createContext(context);vm.runInContext(viewerSource.slice(start,end),context);
 return context.originalCredit({id:field==='image'?'pcHeaderImage':'pcFrontImage',currentSrc:actual||new URL(place[field],baseURI).href});
}
function fagCredit(place){
 const start=fagSource.indexOf('  function renderActivePhotoCredits(place)');
 const end=fagSource.indexOf('  function nbVisibleHeroCredit(place)',start);
 const escapeHtml=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const context={URL,text:v=>String(v??'').trim(),ui:nb=>nb,escapeHtml,localizedMediaLabel:()=>undefined};
 vm.createContext(context);vm.runInContext(fagSource.slice(start,end),context);
 const dom=new JSDOM('<ul>'+context.renderActivePhotoCredits(place)+'</ul>');
 const links=[...dom.window.document.querySelectorAll('li')].map(row=>({text:row.textContent,urls:[...row.querySelectorAll('a')].map(a=>a.href)}));dom.window.close();return links;
}
test('Commons public-domain documentary original and CC BY-SA portrait retain their exact visible credit links',()=>{
 assert.equal(canonical.imageMeta.assetType,'documentary_photo');assert.equal(canonical.frontImageMeta.assetType,'documentary_photo');
 for(const field of ['image','frontImage']){
  const m=canonical[field+'Meta'],c=viewerCredit(canonical,field);
  assert.ok(c);assert.equal(c.source,m.sourcePage);assert.equal(c.license,m.license);assert.equal(c.licenseUrl,m.licenseUrl);assert.equal(c.transformation,m.transformation);
 }
 const rows=fagCredit(canonical);assert.equal(rows.length,2);
 for(const [i,field] of ['image','frontImage'].entries()){
  const m=canonical[field+'Meta'];assert.deepEqual(rows[i].urls,[m.sourcePage,m.licenseUrl]);assert.ok(rows[i].text.includes(m.creator)&&rows[i].text.includes(m.transformation));
 }
});
test('Commons PD links fail closed for unsafe or mismatched rights and provenance',()=>{
 for(const patch of [
  {source:'unknown'}, {assetType:'illustration'}, {creator:''}, {credit:'unrelated'}, {transformation:''},
  {licenseUrl:'https://example.com/publicdomain/mark/1.0/'},
  {sourcePage:'https://commons.wikimedia.org.evil.test/wiki/File:Tollbugata_1a_Oslo.jpg'},
  {sourcePage:'https://evil@commons.wikimedia.org/wiki/File:Tollbugata_1a_Oslo.jpg'},
  {sourcePage:'https://commons.wikimedia.org/wiki/File:Tollbugata_1a_Oslo.jpg?fake=1'},
  {sourcePage:'https://commons.wikimedia.org/wiki/File:Tollbugata_1a_Oslo.jpg#fake'},
  {sourcePage:'https://commons.wikimedia.org/wiki/File:fake.svg'},
  {sourcePage:'https://commons.wikimedia.org/wiki/Category:Tollboden'}
 ]){
  const p={...canonical,imageMeta:{...canonical.imageMeta,...patch}};
  assert.equal(viewerCredit(p),null,JSON.stringify(patch));assert.equal(fagCredit(p).length,1,JSON.stringify(patch));
 }
 assert.equal(viewerCredit(canonical,'image','https://history.invalid/other.webp'),null);
});

// Actual source-verified Lisboa originals use three additional precisely
// identified Commons licence/URL pairs. They must expose original and terms,
// without accepting an arbitrary licence or a mismatched rights URL.
const lisbonOriente=JSON.parse(fs.readFileSync('data/places/by/europe/portugal/lisbon/places_lisbon_by/lisbon_oriente_station.json','utf8'));
const lisbonCais=JSON.parse(fs.readFileSync('data/places/by/europe/portugal/lisbon/places_lisbon_by/lisbon_gare_do_cais_do_sodre.json','utf8'));
for (const [place,field,license,terms] of [
 [lisbonOriente,'image','CC0','https://creativecommons.org/publicdomain/zero/1.0/'],
 [lisbonOriente,'frontImage','CC BY 2.0','https://creativecommons.org/licenses/by/2.0/'],
 [lisbonCais,'frontImage','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/']
]) {
 test(`Exact Commons original and ${license} terms are linked`,()=>{
  const meta=place[field+'Meta'];
  assert.equal(meta.license,license);
  const c=viewerCredit(place,field);
  assert.ok(c,'the real viewer must expose exact original source and licence');
  assert.equal(c.source,new URL(meta.sourcePage).href);
  assert.equal(c.license,license);
  assert.equal(c.licenseUrl,terms);
  assert.equal(c.transformation,meta.transformation);
 });
 test(`${license} remains fail-closed for mismatched or spoofed attribution`,()=>{
  const meta=place[field+'Meta'];
  for(const patch of [
   {licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/'},
   {licenseUrl:'https://evil.example/terms'},
   {licenseUrl:terms+'?fake=1'},
   {sourcePage:'https://commons.wikimedia.org.evil.example/wiki/File:Fake.jpg'},
   {sourcePage:'https://commons.wikimedia.org/wiki/Category:Fake'},
   {sourcePage:meta.sourcePage+'?fake=1'},
   {assetType:'illustration'}, {creator:''}, {credit:'unrelated'}, {transformation:''}
  ]) assert.equal(viewerCredit({...place,[field+'Meta']:{...meta,...patch}},field),null,JSON.stringify(patch));
  assert.equal(viewerCredit(place,field,'https://history.invalid/other.webp'),null);
 });
}

// Source-verified Lisbon bridge original: CC BY 4.0, distinct from BY-SA 4.0.
const lisbonBridge=JSON.parse(fs.readFileSync('data/places/by/europe/portugal/lisbon/places_lisbon_by/lisbon_ponte_25_de_abril.json','utf8'));
test('CC BY 4.0 documentary original exposes exact licence terms, and rejects mismatched provenance',()=>{
 const meta=lisbonBridge.imageMeta;
 assert.equal(meta.license,'CC BY 4.0');
 const c=viewerCredit(lisbonBridge);
 assert.ok(c);
 assert.equal(c.source,new URL(meta.sourcePage).href);
 assert.equal(c.licenseUrl,'https://creativecommons.org/licenses/by/4.0/');
 assert.equal(c.license,meta.license);
 assert.equal(c.transformation,meta.transformation);
 for(const patch of [
  {licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/'},
  {licenseUrl:'https://creativecommons.org/licenses/by/4.0/?fake=1'},
  {sourcePage:'https://commons.wikimedia.org.evil.example/wiki/File:Fake.jpg'},
  {sourcePage:meta.sourcePage+'?fake=1'},
  {assetType:'illustration'}, {creator:''}, {credit:'unrelated'}, {transformation:''}
 ]) assert.equal(viewerCredit({...lisbonBridge,imageMeta:{...meta,...patch}}),null,JSON.stringify(patch));
 assert.equal(viewerCredit(lisbonBridge,'image','https://history.invalid/other.webp'),null);
});

// Verified original in Jardim do Príncipe Real: CC BY 3.0, not BY-SA 3.0.
const lisbonPrincipe = JSON.parse(fs.readFileSync('data/places/natur/europe/portugal/lisbon/places_lisbon_natur/lisbon_jardim_do_principe_real.json','utf8'));
test('CC BY 3.0 original must expose exact terms and reject mismatched attribution',()=>{
 const meta=lisbonPrincipe.frontImageMeta;
 assert.equal(meta.license,'CC BY 3.0');
 assert.equal(meta.licenseUrl,'https://creativecommons.org/licenses/by/3.0/');
 const c=viewerCredit(lisbonPrincipe,'frontImage');
 assert.ok(c,'Missing exact CC BY 3.0 original and licence links');
 assert.equal(c.source,new URL(meta.sourcePage).href);
 assert.equal(c.licenseUrl,meta.licenseUrl);
 assert.equal(c.license,meta.license);
 assert.equal(c.transformation,meta.transformation);
 for (const patch of [
   {licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/'},
   {licenseUrl:meta.licenseUrl+'?fake=1'},
   {sourcePage:'https://commons.wikimedia.org.evil.example/wiki/File:Fake.jpg'},
   {sourcePage:meta.sourcePage+'?fake=1'}, {assetType:'illustration'},
   {creator:''}, {credit:'unrelated'}, {transformation:''}
 ]) assert.equal(viewerCredit({...lisbonPrincipe,frontImageMeta:{...meta,...patch}},'frontImage'),null,JSON.stringify(patch));
 assert.equal(viewerCredit(lisbonPrincipe,'frontImage','https://history.invalid/other.webp'),null);
});

// Verified Camões portrait (Haydn Blackey), distinct exact CC BY-SA 2.0 terms.
const lisbonCamoes = JSON.parse(fs.readFileSync('data/places/litteratur/europe/portugal/lisbon/places_lisbon_litteratur/lisbon_praca_luis_de_camoes.json','utf8'));
test('CC BY-SA 2.0 original exposes exact licence terms and rejects mismatched attribution',()=>{
 const meta=lisbonCamoes.frontImageMeta;
 assert.equal(meta.license,'CC BY-SA 2.0');
 assert.equal(meta.licenseUrl,'https://creativecommons.org/licenses/by-sa/2.0/');
 const c=viewerCredit(lisbonCamoes,'frontImage');
 assert.ok(c,'Missing exact CC BY-SA 2.0 original and licence links');
 assert.equal(c.source,new URL(meta.sourcePage).href);
 assert.equal(c.licenseUrl,meta.licenseUrl);
 assert.equal(c.license,meta.license);
 assert.equal(c.transformation,meta.transformation);
 for(const patch of [
   {licenseUrl:'https://creativecommons.org/licenses/by/2.0/'},
   {licenseUrl:meta.licenseUrl+'?fake=1'},
   {sourcePage:'https://commons.wikimedia.org.evil.example/wiki/File:Fake.jpg'},
   {sourcePage:meta.sourcePage+'?fake=1'}, {assetType:'illustration'},
   {creator:''}, {credit:'unrelated'}, {transformation:''}
 ]) assert.equal(viewerCredit({...lisbonCamoes,frontImageMeta:{...meta,...patch}},'frontImage'),null,JSON.stringify(patch));
 assert.equal(viewerCredit(lisbonCamoes,'frontImage','https://history.invalid/other.webp'),null);
});
