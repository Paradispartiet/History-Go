import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {JSDOM} from 'jsdom';
const portal=fs.readFileSync('js/ui/area-portal.js','utf8'),onsite=fs.readFileSync('js/ui/place-onsite-surface.js','utf8'),events=fs.readFileSync('js/events/events_loader.js','utf8');
const future='2099-01-01';
function setup({withPortal=true,initial='criciuma_a'}={}){
 const dom=new JSDOM('<!doctype html><body><div id="placeCard" aria-hidden="false" data-current-place-id="'+initial+'"><h2 id="pcTitle">Test</h2><div id="pcEventsBox"></div></div><footer><button id="hgAreaPortalButton" type="button"><span>Her og nå</span></button><div id="pcOnSiteFooter" hidden></div></footer></body>',{url:'https://hg.test/',runScripts:'outside-only'});const w=dom.window;const doc=w.document;
 w.PLACES=[{id:'criciuma_a',name:'Criciúma A',cityId:'criciuma',lat:-28.68,lon:-49.37},{id:'criciuma_b',name:'Criciúma B',cityId:'criciuma',lat:-28.69,lon:-49.37},{id:'barcode',name:'Barcode',sourceFile:'places/by/oslo/places/barcode.json',lat:59.91,lon:10.75},{id:'lisbon_a',name:'Lisboa A',sourceFile:'places/by/europe/portugal/lisbon/places_lisbon_by/a.json',lat:38.72,lon:-9.13},{id:'unknown',name:'Ukjent by',lat:10,lon:10}];
 w.HGPlaceOpen={getPlace:id=>w.PLACES.find(x=>x.id===id)};
 w.HG_SpotmeetingUI={open:x=>w.__meet=x};w.showPlaceCardRoundPopup=x=>w.__legacy=x;
 const source='https://example.com/events';
 w.fetch=async u=>({ok:false}); w.distMeters=(a,b)=>Math.hypot(a.lat-b.lat,a.lon-b.lon)*111000;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 let geo=0;Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition(cb){geo++;cb({coords:{latitude:-28.68,longitude:-49.37}})}}});w.getGeoCalls=()=>geo;
 w.eval(events);w.HGEvents.ready=true;w.HGEvents.all=w.PLACES.map(p=>({id:'evt_'+p.id,place_id:p.id,title:'Arrangement '+p.name,start:future,end:'',status:'upcoming',category:p.id.endsWith('_b')?'film':'music',source_url:source,additional_source_urls:['https://example.com/extra']}));w.HGEvents.byPlace=Object.fromEntries(w.PLACES.map(p=>[p.id,w.HGEvents.all.filter(e=>e.place_id===p.id)]));
 if(withPortal)w.eval(portal);w.eval(onsite);doc.dispatchEvent(new w.Event('DOMContentLoaded',{bubbles:true}));return {w,doc,dom};
}
const pause=()=>new Promise(r=>setTimeout(r,15));const scope=(doc,name)=>[...doc.querySelectorAll('#hgAreaPortal .hg-area-toolbar button')].find(e=>e.textContent===name);
test('standard footer owns only Her og nå and Møtes, local event count and context stay correct',async()=>{const {w,doc,dom}=setup();try{await pause();assert.equal(doc.querySelectorAll('#pcOnSiteFooter [data-hg-onsite-action="events"]').length,0);assert.equal(doc.querySelectorAll('#pcOnSiteFooter [data-hg-onsite-action="meet"]').length,1);assert.equal(doc.querySelector('#hgAreaPortalButton [data-hg-area-event-count]').textContent,'1');doc.getElementById('hgAreaPortalButton').click();await pause();const d=doc.getElementById('hgAreaPortal');assert(d.open);assert.match(d.querySelector('h1').textContent,/Criciúma/);assert(scope(doc,'Dette stedet')?.getAttribute('aria-pressed')==='true');assert(d.textContent.includes('Arrangement Criciúma A'));assert(!d.textContent.includes('Arrangement Criciúma B'));assert(!d.textContent.includes('Arrangement Barcode'));assert(d.querySelector('a[href="https://example.com/events"]'));assert(d.querySelector('a[href="https://example.com/extra"]'));assert.equal(w.getGeoCalls(),0);d.close();doc.querySelector('#pcOnSiteFooter [data-hg-onsite-action="meet"]').click();assert.equal(w.__meet.contextId,'criciuma_a');}finally{dom.window.close()}});
test('place, city, category and explicit near scope use same canonical data, no unrelated city news',async()=>{const {w,doc,dom}=setup();try{doc.getElementById('hgAreaPortalButton').click();await pause();scope(doc,'Hele byen').click();await pause();const d=doc.getElementById('hgAreaPortal');assert(d.textContent.includes('Arrangement Criciúma A'));assert(d.textContent.includes('Arrangement Criciúma B'));assert(!d.textContent.includes('Arrangement Barcode'));assert(!d.textContent.includes('Paradisavisa Oslo'));const cat=[...d.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.value==='film'));cat.value='film';cat.dispatchEvent(new w.Event('change'));await pause();assert(!d.textContent.includes('Arrangement Criciúma A'));assert(d.textContent.includes('Arrangement Criciúma B'));scope(doc,'Nærområdet').click();await pause();assert.equal(w.getGeoCalls(),1);assert(d.textContent.includes('Arrangement Criciúma B'));scope(doc,'Dette stedet').click();await pause();assert(!d.textContent.includes('Arrangement Criciúma B'));}finally{dom.window.close()}});
test('map opens selected city and unknown city shows selected place without claiming Oslo',async()=>{const {w,doc,dom}=setup({initial:'unknown'});try{doc.getElementById('hgAreaPortalButton').click();await pause();let d=doc.getElementById('hgAreaPortal');assert(d.textContent.includes('Arrangement Ukjent by'));assert(!d.textContent.includes('Arrangement Barcode'));assert(scope(doc,'Hele byen').disabled);d.close();const card=doc.getElementById('placeCard');card.setAttribute('aria-hidden','true');w.HGPos={getLocationOverride:()=>({cityId:'lisboa'})};doc.getElementById('hgAreaPortalButton').click();await pause();assert.match(d.querySelector('h1').textContent,/Lisboa/);assert(d.textContent.includes('Arrangement Lisboa A'));assert(!d.textContent.includes('Arrangement Ukjent by'));assert.equal(w.getGeoCalls(),0);}finally{dom.window.close()}});
test('fallback embeds retain their old Events popup and Møtes if portal is missing',async()=>{const {w,doc,dom}=setup({withPortal:false});try{await pause();const b=doc.querySelector('#pcOnSiteFooter [data-hg-onsite-action="events"]');assert(b);b.click();await pause();assert.equal(w.__legacy.kind,'events');assert(doc.querySelector('#pcOnSiteFooter [data-hg-onsite-action="meet"]'));}finally{dom.window.close()}});
test('date-only events use the selected city calendar without changing old Oslo default',()=>{const {w,dom}=setup();try{const e={id:'day',status:'upcoming',start:'2026-12-25',end:''};const now=Date.parse('2026-12-25T23:30:00Z');assert.equal(w.HGEvents.isCurrent(e,now),false);assert.equal(w.HGEvents.isCurrent(e,now,'America/Sao_Paulo'),true);assert.equal(w.HGEvents.isCurrent({...e,status:'cancelled'},now,'America/Sao_Paulo'),false);}finally{dom.window.close()}});

test('editorial cards use safe local venue images, calm source class and expandable descriptions',async()=>{
 const {w,doc,dom}=setup();
 try{
  const p=w.PLACES[0];p.frontImage='bilder/places/example_front.webp';p.frontImageMeta={license:'CC BY 4.0',credit:'Test photographer'};
  const e=w.HGEvents.all[0];e.description='En lang arrangementsbeskrivelse med innhold. '.repeat(9);
  w.HGAreaPortal.open({placeId:p.id});await pause();
  const card=doc.querySelector('.hg-area-event');
  assert.equal(card.querySelector('img').getAttribute('src'),'bilder/places/example_front.webp');
  assert.equal(card.querySelector('img').getAttribute('loading'),'lazy');
  assert.equal(card.querySelector('figcaption').firstChild.textContent,'Stedsbilde');
  assert.equal(card.querySelector('h3').textContent,e.title);
  const description=card.querySelector('.hg-area-description');
  assert.equal(description.textContent,e.description);
  const more=card.querySelector('.hg-area-description-toggle');
  assert.equal(more.getAttribute('aria-expanded'),'false');
  more.click();assert.equal(more.getAttribute('aria-expanded'),'true');
  more.click();assert.equal(more.getAttribute('aria-expanded'),'false');
  for(const a of card.querySelectorAll('a')) assert(a.classList.contains('hg-area-event-source'));
  card.querySelector('img').dispatchEvent(new w.Event('error'));assert.equal(card.querySelector('figure'),null);
  p.frontImage='https://host.example/external.jpg';p.image='bilder/places/../private.jpg';p.imageMeta={license:'CC BY 4.0',credit:'Credit'};
  scope(doc,'Dette stedet').click();await pause();assert.equal(doc.querySelector('.hg-area-event img'),null);
  p.frontImage='bilder/places/example_front.webp';p.frontImageMeta={license:'All rights reserved',credit:'Credit'};
  scope(doc,'Dette stedet').click();await pause();assert.equal(doc.querySelector('.hg-area-event img'),null);
 }finally{dom.window.close();}
});

test('seven Oslo venues use source-verified originals in cold city cards without loading a PlaceCard',async()=>{
 const {w,doc,dom}=setup();
 try{
  const {createHash}=await import('node:crypto');
  const index=JSON.parse(fs.readFileSync('data/places/places_index.json','utf8'));
  const ids=['nationaltheatret','det_andre_teatret','sentrum_scene','kulturkirken_jakob_litteratur','dramatikkens_hus','teater_manu','munch_museet'];
  w.PLACES=ids.map(id=>index.find(p=>p.id===id));
  assert(w.PLACES.every(Boolean));
  w.HGPlaceOpen={getPlace:()=>null}; // cold index path: no PlaceCard has been loaded
  w.HGEvents.all=w.PLACES.map(p=>({id:'fixture-venue-'+p.id,place_id:p.id,title:'Arrangement '+p.name,start:future,end:'',status:'upcoming',category:'stage',source_url:'https://example.com/program'}));
  w.HGEvents.byPlace=Object.fromEntries(w.PLACES.map(p=>[p.id,w.HGEvents.all.filter(e=>e.place_id===p.id)]));
  for(const p of w.PLACES){
   const m=p.imageMeta;
   assert.match(p.image,/^bilder\/places\/[a-z0-9_/-]+\.(?:jpg|jpeg)$/i,p.id);
   assert.match(m.license,/^(?:CC BY-SA [34]\.0|Public domain)$/);
   assert.match(m.sourcePage,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
   assert.equal(createHash('sha256').update(fs.readFileSync(p.image)).digest('hex'),m.sourceSha256,p.id+' exact original source bytes');
   assert.equal(m.assetSha256,m.sourceSha256,p.id+' exact original publication');
   w.HGAreaPortal.open({placeId:p.id});await pause();
   const card=doc.querySelector('.hg-area-event'),img=card?.querySelector('img');
   assert(img,p.id+' image must render from the cold index');
   assert.equal(img.getAttribute('src'),p.image);
   assert.equal(img.getAttribute('loading'),'lazy');
   assert.match(card.querySelector('figcaption').textContent,/Stedsbilde/);
   assert(card.querySelector('figcaption').textContent.includes(m.credit));
   assert(card.querySelector('figcaption').textContent.includes(m.license));
   assert(card.querySelector('figcaption a[href^="https://commons.wikimedia.org/"]'));
   assert(card.querySelector('a[href="https://example.com/program"]'));
   doc.getElementById('hgAreaPortal').close();
  }
 }finally{dom.window.close();}
});

test('Kloden Pilotscenen cold event card displays explicitly marked original illustration, not documentary photography',async()=>{
 const {w,doc,dom}=setup();
 try{
  const {createHash}=await import('node:crypto');
  const index=JSON.parse(fs.readFileSync('data/places/places_index.json','utf8'));
  const p=index.find(p=>p.id==='kloden_teater_pilotscenen');
  assert(p);w.PLACES=[p];w.HGPlaceOpen={getPlace:()=>null};
  const m=p.imageMeta;
  assert.equal(m?.assetType,'ai_generated_illustration');
  assert.equal(m.isDocumentaryPhoto,false);
  assert.equal(m.label,'Illustrasjon – ikke fotografi');
  assert.equal(createHash('sha256').update(fs.readFileSync(p.image)).digest('hex'),m.originalSha256);
  const e={id:'fixture-kloden',place_id:p.id,title:'Pilotscenen på programmet',start:future,end:'',status:'upcoming',category:'stage',source_url:'https://www.kloden.no/'};
  w.HGEvents.all=[e];w.HGEvents.byPlace={[p.id]:[e]};
  w.HGAreaPortal.open({placeId:p.id});await pause();
  const card=doc.querySelector('.hg-area-event');
  assert.equal(card.querySelector('img').getAttribute('src'),p.image);
  assert.match(card.querySelector('figcaption').textContent,/Illustrasjon, ikke fotografi/);
  assert(card.querySelector('a[href="https://www.kloden.no/"]'));
  assert.equal(w.getGeoCalls(),0);
 }finally{dom.window.close();}
});

test('last two Oslo venues use dated, source-licensed original place photographs and retain event links',async()=>{
 const {w,doc,dom}=setup();
 try{
  const {createHash}=await import('node:crypto');
  const index=JSON.parse(fs.readFileSync('data/places/places_index.json','utf8'));
  const ids=['grusomhetens_teater','spikersuppa'];
  w.PLACES=ids.map(id=>index.find(p=>p.id===id));assert(w.PLACES.every(Boolean));
  w.HGPlaceOpen={getPlace:()=>null};
  w.HGEvents.all=w.PLACES.map(p=>({id:'fixture-final-'+p.id,place_id:p.id,title:'Arrangement '+p.name,start:future,end:'',status:'upcoming',category:'stage',source_url:'https://example.com/program'}));
  w.HGEvents.byPlace=Object.fromEntries(w.PLACES.map(p=>[p.id,w.HGEvents.all.filter(e=>e.place_id===p.id)]));
  for(const p of w.PLACES){
   const m=p.imageMeta;
   assert.equal(m?.assetType,'documentary_place_photo');
   assert.match(m.license,/^CC BY(?:-SA)? 4\.0$/);
   assert.match(m.credit,/2017|2025/);
   assert.equal(createHash('sha256').update(fs.readFileSync(p.image)).digest('hex'),m.sourceSha256);
   assert.equal(m.assetSha256,m.sourceSha256);
   w.HGAreaPortal.open({placeId:p.id});await pause();
   const card=doc.querySelector('.hg-area-event');
   assert.equal(card.querySelector('img').getAttribute('src'),p.image);
   assert(card.querySelector('figcaption').textContent.includes(m.credit));
   assert(card.querySelector('figcaption').textContent.includes(m.license));
   assert(card.querySelector('a[href="https://example.com/program"]'));
   doc.getElementById('hgAreaPortal').close();
  }
  assert.equal(w.getGeoCalls(),0);
 }finally{dom.window.close();}
});
