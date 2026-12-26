import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {JSDOM} from 'jsdom';
const pack=JSON.parse(fs.readFileSync('data/i18n/content/readings/pt.json','utf8'));
const ui=Object.fromEntries(['nb','pt'].map(l=>[l,JSON.parse(fs.readFileSync('data/i18n/ui/'+l+'.json','utf8'))]));
const code=fs.readFileSync('js/i18n.js','utf8'),bundle=fs.readFileSync('dist/web/place-unified-surface.js','utf8');
const entry=Object.values(pack.entries)[0];const [id,title,type,relevance,url]=entry.source;
const row={id,title,type,relevance,url,place_ids:['criciuma_test'],author:'Autor',year:2026,access:'open'};
function create(){const dom=new JSDOM('<!doctype html><html><head></head><body><div id="placeCard" class="is-unified-place"><section data-hg-place-sheet-shell="1" data-place-id="criciuma_test"></section></div></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});const w=dom.window;w.fetch=async p=>{const m=/data\/i18n\/ui\/(nb|pt)\.json/.exec(p);return m?{ok:true,json:async()=>ui[m[1]]}:p==='data/i18n/content/readings/pt.json'?{ok:true,json:async()=>pack}:{ok:false,status:404}};w.localStorage.setItem('hg_lang','nb');w.eval(code);w.eval(bundle);w.HGPlaceOpen={get:()=>({lesespor:[row]})};return dom}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('Portuguese reading views are exact-source-bound and preserve all canonical fields',async()=>{const d=create(),w=d.window;try{const api=w.HG_I18N;await pause(40);await api.setLang('pt');assert.equal(typeof api.localizeReading,'function');const before=JSON.stringify(row);let translated=api.localizeReading(row);assert.equal(translated.title,entry.title);assert.equal(translated.type,entry.type);assert.equal(translated.relevance,entry.relevance);for(const k of Object.keys(row).filter(k=>!['title','type','relevance'].includes(k)))assert.equal(translated[k],row[k]);assert.equal(JSON.stringify(row),before);
for(const k of ['id','title','type','relevance','url']){const stale={...row,[k]:row[k]+'!'};assert.equal(api.localizeReading(stale),stale);}
let unknown={...row,id:'other-place'};assert.equal(api.localizeReading(unknown),unknown);await api.setLang('nb');assert.equal(api.localizeReading(row),row);
}finally{d.window.close()}});
test('direct reading surface renders localized text and keeps canonical filtering and URL safety',async()=>{const d=create(),w=d.window;try{await pause(40);await w.HG_I18N.setLang('pt');const api=w.HGPlaceSheetSections.reading;const paid={...row,id:'paid',access:'subscription',title:'Paid'};const other={...row,id:'other',place_ids:['overthere'],title:'Other'};const unsafe={...row,id:'unsafe',url:'javascript:alert(1)',title:'Unsafe'};const html=api.renderHtml([row,paid,other,unsafe],'criciuma_test');const el=w.document.createElement('div');el.innerHTML=html;assert(el.textContent.includes(entry.title));assert(el.textContent.includes(entry.relevance));assert(el.textContent.includes(entry.type));assert.equal(el.querySelector('a').href,url);assert.equal(el.querySelectorAll('a').length,1);assert(!el.textContent.includes('Paid'));assert(!el.textContent.includes('Other'));assert.equal(el.querySelector('h3').textContent,'Trilhas de leitura');assert.equal(el.querySelector('a').textContent,'Ler o texto ↗');
await w.HG_I18N.setLang('nb');assert(api.renderHtml([row],'criciuma_test').includes(title));assert(api.renderHtml([row],'criciuma_test').includes('Lesespor'));
}finally{d.window.close()}});
test('a mounted direct reading surface responds to a language change',async()=>{const d=create(),w=d.window;try{await pause(40);await w.HG_I18N.setLang('nb');w.HGPlaceSheetSections.reading.adopt('criciuma_test');await pause(30);assert(w.document.querySelector('[data-hg-place-sheet-reading]').textContent.includes(title));await w.HG_I18N.setLang('pt');await pause(40);assert(w.document.querySelector('[data-hg-place-sheet-reading]').textContent.includes(entry.title));await w.HG_I18N.setLang('nb');await pause(40);assert(w.document.querySelector('[data-hg-place-sheet-reading]').textContent.includes(title));}finally{d.window.close()}});
test('legacy popup reading also uses the same source-bound view and updates on language switch',async()=>{const d=create(),w=d.window;try{await pause(40);w.document.body.insertAdjacentHTML('beforeend','<div class="hg-popup place-popup-v2"><article class="hg-place-popup-v2"><div class="hg-place-popup-body"></div></article></div>');w.showPlacePopup=()=>{};w.showPlacePopup.__hgPlacePopupV2=true;w.HG_PLACE_OPEN_LANGUAGE={criciuma_test:null};w.eval(fs.readFileSync('js/ui/place-popup-tabs.js','utf8'));await w.HG_I18N.setLang('pt');w.HGPlacePopupTabs.decoratePopup({id:'criciuma_test',name:'Teste'});await pause(40);const panel=w.document.querySelector('#hg-place-panel-reading');assert(panel.textContent.includes(entry.title));assert(panel.textContent.includes(entry.relevance));assert.equal(panel.querySelector('a').href,url);assert.equal(panel.querySelectorAll('[data-generated="reading"]').length,1);await w.HG_I18N.setLang('nb');await pause(40);assert(panel.textContent.includes(title));assert.equal(panel.querySelectorAll('[data-generated="reading"]').length,1);}finally{d.window.close()}});
test('all translated rows require their exact source and never mutate the input',async()=>{const d=create(),w=d.window;try{await pause(40);await w.HG_I18N.setLang('pt');let n=0;for(const e of Object.values(pack.entries)){const [id,title,type,relevance,url]=e.source;const row={id,title,type,relevance,url,place_ids:['x'],access:'open'};const snap=JSON.stringify(row),view=w.HG_I18N.localizeReading(row);assert.equal(view.title,e.title);assert.equal(view.type,e.type);assert.equal(view.relevance,e.relevance);assert.equal(view.url,url);assert.equal(JSON.stringify(row),snap);for(const k of ['title','type','relevance','url','id']){const stale={...row,[k]:row[k]+'?'};assert.equal(w.HG_I18N.localizeReading(stale),stale)}n++}assert.equal(n,Object.keys(pack.entries).length);}finally{d.window.close()}});

// A complete digital city must not silently show Norwegian reading cards.
// Derive the inventory from the authoritative city admission and actual
// PlaceOpen payloads, not from an outdated hand-maintained translation count.
test('every digitally admitted Criciúma reading has a current Portuguese view',async()=>{
 const city=JSON.parse(fs.readFileSync('data/cities/criciuma/manifest.json','utf8'));
 const ids=city.runtimeIntegration.digitalPlaceIds;
 assert.ok(Array.isArray(ids)&&ids.length>0);assert.equal(new Set(ids).size,ids.length);
 const unique=new Map();let associations=0;
 for(const placeId of ids){
  const payload=JSON.parse(fs.readFileSync('data/runtime/place-open/'+placeId+'.json','utf8'));
  assert.equal(payload.place.id,placeId);assert.ok(Array.isArray(payload.lesespor));
  for(const row of payload.lesespor){
   const source=[row.id,row.title,row.type,row.relevance,row.url];
   if(unique.has(row.id))assert.deepEqual(source,unique.get(row.id).source,'shared source differs: '+row.id);
   else unique.set(row.id,{source,row});
   associations++;
  }
 }
 assert.ok(unique.size>0&&associations>=unique.size);
 const missing=[...unique.keys()].filter(id=>!Object.hasOwn(pack.entries,id));
 assert.deepEqual(missing,[],'all digital reading rows must be translated');
 const d=create(),w=d.window;try{
  await pause(40);await w.HG_I18N.setLang('pt');
  for(const [id,{source,row:item}] of unique){
   const e=pack.entries[id];assert.deepEqual(e.source,source,'stale canonical source: '+id);
   const canonical=JSON.stringify(item),view=w.HG_I18N.localizeReading(item);
   for(const key of ['title','type','relevance']){assert.ok(e[key]?.trim(),id+' '+key);assert.equal(view[key],e[key],id+' '+key);}
   for(const k of Object.keys(item).filter(k=>!['title','type','relevance'].includes(k)))assert.equal(view[k],item[k],id+' preserves '+k);
   assert.equal(JSON.stringify(item),canonical,id+' canonical row unchanged');
  }
  await w.HG_I18N.setLang('nb');
  for(const {row:item} of unique.values())assert.equal(w.HG_I18N.localizeReading(item),item);
 }finally{d.window.close()}
 console.log('Criciúma PT reading coverage:',unique.size,'unique rows /',associations,'place associations /',ids.length,'digital places');
});
