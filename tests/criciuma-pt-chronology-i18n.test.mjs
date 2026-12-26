import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const pack=read('data/i18n/content/chronology/pt.json');
const code=fs.readFileSync('js/i18n.js','utf8');
const popupCode=fs.readFileSync('js/ui/place-popup-tabs.js','utf8');
const placeId='criciuma_mirante_realdo_guglielmi';
const sample=read('data/runtime/place-open/'+placeId+'.json');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const copy=x=>JSON.parse(JSON.stringify(x));

async function create(dictionary=pack) {
 const dom=new JSDOM('<!doctype html><html><head></head><body><div id="placeCard"><section data-hg-place-sheet-shell="1" data-place-id="'+placeId+'"><section data-hg-place-sheet-history><section data-hg-place-sheet-owner="history">Original history layer</section></section></section></div><div class="hg-popup place-popup-v2"><article class="hg-place-popup-v2"><div class="hg-place-popup-body"></div></article></div></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;
 w.fetch=async url=>{const p=String(url);try{return {ok:true,json:async()=>p==='data/i18n/content/chronology/pt.json'?dictionary:read(p)}}catch{return {ok:false,status:404}}};
 w.localStorage.setItem('hg_lang','nb');w.CSS={escape:x=>x};
 w.LEKSIKON_BY_PLACE={[placeId]:sample.leksikon};w.HGPlaceOpen={get:id=>id===placeId?sample:null};
 w.HGStories={byPlace:{[placeId]:[]},getByPlace:()=>[]};w.LESESPOR=[];
 w.showPlacePopup=()=>{};w.showPlacePopup.__hgPlacePopupV2=true;
 w.eval(code);await delay(30);await w.HG_I18N.setLang('pt');return dom;
}

test('all translated chronology rows match the exact runtime source, scoped by place, preserving identifiers, dates, links and metadata',async()=>{
 const d=await create(),w=d.window;
 try{
  const byPlace=new Map();let count=0;
  for(const [id,e] of Object.entries(pack.entries)){
   if(!byPlace.has(e.placeId))byPlace.set(e.placeId,read('data/runtime/place-open/'+e.placeId+'.json'));
   const row=byPlace.get(e.placeId).leksikon.flatMap(x=>x.chronology||[]).find(r=>r.id===id);
   assert.deepEqual(row,e.source);const before=JSON.stringify(row);
   const view=w.HG_I18N.localizeChronology(row,e.placeId);
   assert.deepEqual(copy(view),e.translation);
   assert.equal(JSON.stringify(row),before);
   assert.equal(w.HG_I18N.localizeChronology(row,'another_place'),row);
   assert.equal(w.HG_I18N.localizeChronology(row),row);
   for(const k of ['id','desc','confidence']){const stale={...row,[k]:String(row[k])+'!'};assert.equal(w.HG_I18N.localizeChronology(stale,e.placeId),stale);}
   const newYear={...row,year:(row.year||0)+1};assert.equal(w.HG_I18N.localizeChronology(newYear,e.placeId),newYear);
   const staleSources={...row,sources:row.sources.map((s,i)=>i?s:{...s,url:s.url+'?stale=1'})};assert.equal(w.HG_I18N.localizeChronology(staleSources,e.placeId),staleSources);
   count++;
  }
  assert.equal(count,364);assert.equal(byPlace.size,42);
  const e=Object.values(pack.entries)[0];await w.HG_I18N.setLang('nb');assert.equal(w.HG_I18N.localizeChronology(e.source,e.placeId),e.source);
 }finally{d.window.close();}
});

test('invalid translated immutable fields, removed keys, source URLs and missing translated text do not change canonical chronology',async()=>{
 const e=Object.values(pack.entries)[0],id=e.source.id;
 for(const mutate of [x=>x.translation.year++,x=>x.translation.confidence='invented',x=>delete x.translation.desc,x=>x.translation.sources[0].url+='?changed',x=>x.translation.title='',x=>x.translation.limitations.push('extra')]){
  const dict=copy(pack);mutate(dict.entries[id]);const d=await create(dict);
  try{assert.equal(d.window.HG_I18N.localizeChronology(e.source,e.placeId),e.source);}finally{d.window.close();}
 }
});

test('direct Place Sheet and fallback popup render Portuguese without changing history layers, source order or selected tab; live language round-trip',async()=>{
 const d=await create(),w=d.window;try{
  const built=await build({entryPoints:['js/ui/place-sheet/sections/chronology.ts'],bundle:true,format:'iife',globalName:'Chronology',write:false});
  w.eval(built.outputFiles[0].text);w.eval(popupCode);
  const slot=w.document.querySelector('[data-hg-place-sheet-history]'),history=slot.querySelector('[data-hg-place-sheet-owner="history"]');
  const direct=w.Chronology.mountCanonicalChronology(slot,sample.place);
  const entries=Object.values(pack.entries).filter(e=>e.placeId===placeId);
  const popup=w.document.querySelector('.hg-popup.place-popup-v2');
  w.HGPlacePopupTabs.decoratePopup(sample.place,popup);await delay(60);
  popup.querySelector('[data-place-tab="history"]').click();
  const section=()=>slot.querySelector('[data-hg-place-sheet-owner="chronology"]');
  const fallback=()=>popup.querySelector('[data-generated="chronology"]');
  function assertViews(lang){
   const key=lang==='pt'?'translation':'source';assert.ok(section());assert.ok(fallback());
   assert.equal(section().querySelector('h3').textContent,lang==='pt'?'Cronologia':'Kronologi');
   assert.equal(fallback().querySelector('h3').textContent,lang==='pt'?'Cronologia':'Tidslinje');
   for(const e of entries){const v=e[key];assert.ok(section().textContent.includes(v.title));assert.ok(section().textContent.includes(v.summary));assert.ok(fallback().textContent.includes(v.desc));for(const source of v.sources)assert.ok([...section().querySelectorAll('a')].some(a=>a.href===source.url&&a.textContent.includes(source.title)));}
   assert.equal(slot.querySelector('[data-hg-place-sheet-owner="history"]'),history);assert.equal(history.textContent,'Original history layer');
   assert.equal(slot.querySelectorAll('[data-hg-place-sheet-owner="chronology"]').length,1);assert.equal(popup.querySelectorAll('[data-generated="chronology"]').length,1);
   assert.equal(popup.querySelector('[data-place-tab="history"]').getAttribute('aria-selected'),'true');
  }
  assertViews('pt');await w.HG_I18N.setLang('nb');await delay(40);assertViews('nb');await w.HG_I18N.setLang('pt');await delay(40);assertViews('pt');
 }finally{d.window.close();}
});

test('historical Horto string-source rows preserve labels and URLs and display Portuguese generic link captions',async()=>{
 const d=await create(),w=d.window;try{
  const id='criciuma_parque_ecologico_jose_milanese',payload=read('data/runtime/place-open/'+id+'.json');
  w.LEKSIKON_BY_PLACE={[id]:payload.leksikon};
  const entries=Object.values(pack.entries).filter(e=>e.placeId===id&&e.source.sources.some(s=>typeof s==='string'));
  assert.equal(entries.length,4);
  for(const e of entries){const view=w.HG_I18N.localizeChronology(e.source,id);assert.deepEqual(copy(view),e.translation);assert.deepEqual(copy(view.sources),e.source.sources);}
  const built=await build({entryPoints:['js/ui/place-sheet/sections/chronology.ts'],bundle:true,format:'iife',globalName:'Chronology',write:false});w.eval(built.outputFiles[0].text);
  const owner=w.Chronology.mountCanonicalChronology(w.document.querySelector('[data-hg-place-sheet-history]'),{id});
  const strings=entries.flatMap(e=>e.source.sources).filter(s=>typeof s==='string'&&s.startsWith('https://'));assert.equal(strings.length,3);
  for(const url of strings){const link=[...owner.querySelectorAll('a')].find(a=>a.href===url);assert(link);assert.match(link.textContent,/Fonte/);}
 }finally{d.window.close();}
});
