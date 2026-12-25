import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const pack=read('data/i18n/content/leksikon/pt.json');
const code=fs.readFileSync('js/i18n.js','utf8');
const popupCode=fs.readFileSync('js/ui/place-popup-tabs.js','utf8');
const leksikonCode=fs.readFileSync('js/leksikon/leksikon_loader.js','utf8');
const placeId='criciuma_parque_ecologico_jose_milanese';
const payload=read('data/runtime/place-open/'+placeId+'.json');
const copy=x=>JSON.parse(JSON.stringify(x));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const get=(row,path)=>path.reduce((o,k)=>o[k],row);
const set=(row,path,text)=>{const leaf=path.slice(0,-1).reduce((o,k)=>o[k],row);leaf[path.at(-1)]=text;};
function expected(entry){const row=copy(entry.source);for(const e of entry.edits)set(row,e.path,e.text);return row;}

async function create(dictionary=pack){
 const dom=new JSDOM('<!doctype html><html><head></head><body><div id="placeCard" aria-hidden="true"></div><div class="hg-popup place-popup-v2"><article class="hg-place-popup-v2"><div class="hg-place-popup-body"></div></article></div><div id="test-leksikon"></div></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;
 w.fetch=async url=>{const p=String(url).replace(/^\//,'');try{return {ok:true,json:async()=>p==='data/i18n/content/leksikon/pt.json'?dictionary:read(p)}}catch{return {ok:false,status:404}}};
 w.localStorage.setItem('hg_lang','nb');w.CSS={escape:x=>x};
 w.LEKSIKON_BY_PLACE={[placeId]:payload.leksikon};
 w.PLACES=[payload.place];w.HGPlaceOpen={get:id=>id===placeId?payload:null};
 w.HGStories={byPlace:{[placeId]:[]},getByPlace:()=>[]};w.LESESPOR=[];w.WK_BY_PLACE={};
 w.showPlacePopup=()=>{};w.showPlacePopup.__hgPlacePopupV2=true;
 w.makePopup=(html,cls)=>{w.document.getElementById('test-leksikon').innerHTML='<div class="'+cls+'">'+html+'</div>';};
 w.eval(code);await delay(30);await w.HG_I18N.setLang('pt');return dom;
}

test('42 exact Criciúma primary rows expose 496 reviewed PT fields only; canonical runtime objects and identity remain unchanged',async()=>{
 const d=await create(),w=d.window;try{
   assert.equal(Object.keys(pack.entries).length,42);let fields=0;
   for(const [id,e] of Object.entries(pack.entries)){
     const row=read('data/runtime/place-open/'+id+'.json').leksikon.find(z=>JSON.stringify(z)===JSON.stringify(e.source));
     assert(row,id);const before=copy(row),view=w.HG_I18N.localizeLeksikon?.(row,id)??row;
     assert.deepEqual(copy(view),expected(e),id);
     assert.deepEqual(row,before,id);assert.equal(w.HG_I18N.localizeLeksikon(row,'oslo_noklevann'),row);
     assert.equal(w.HG_I18N.localizeLeksikon(row),row);
     for(const k of ['title','place_id']){const stale={...row,[k]:String(row[k])+'!'};assert.equal(w.HG_I18N.localizeLeksikon(stale,id),stale);}
     if(row.sources?.length&&typeof row.sources[0]==='object'){
       const stale=copy(row);stale.sources[0].url+='?changed';assert.equal(w.HG_I18N.localizeLeksikon(stale,id),stale);
     }
     fields+=e.edits.length;
   }
   assert.equal(fields,496);
   const e=pack.entries[placeId];await w.HG_I18N.setLang('nb');assert.equal(w.HG_I18N.localizeLeksikon(e.source,placeId),e.source);
   await w.HG_I18N.setLang('en');assert.equal(w.HG_I18N.getLang(),'en');assert.equal(w.HG_I18N.localizeLeksikon(e.source,placeId),e.source);
 }finally{w.close();}
});

test('invalid sidecar edits fail closed as one unit: structural path, duplicates, empty, changed numerals, metadata and missing source',async()=>{
 const row=pack.entries[placeId].source;
 for(const mutate of [
  e=>e.edits.push({path:['place_id'],text:'criciuma_fake'}),
  e=>e.edits.push({path:['sources',0,'url'],text:'https://example.org/'}),
  e=>e.edits.push({path:['__proto__','title'],text:'unexpected'}),
  e=>e.edits.push(copy(e.edits[0])),
  e=>e.edits[0].text='',
  e=>{const edit=e.edits.find(x=>x.path[0]==='facts'&&/\d/.test(x.text));edit.text=edit.text.replace(/\d/,'9');},
  e=>e.source.title+=' changed',
  e=>e.edits.push({path:['wikiText',999],text:'new'}),
  e=>e.edits.pop()
 ]){
  const bad=copy(pack),entry=bad.entries[placeId],count=entry.editCount;mutate(entry);
  // Added edits get a matching count so rejection tests the actual forbidden path or duplicate.
  if(entry.edits.length>count)entry.editCount=entry.edits.length;const d=await create(bad);
  try{assert.equal(d.window.HG_I18N.localizeLeksikon?.(row,placeId)??row,row);}finally{d.window.close();}
 }
});

test('direct Leksikon article and tabbed place popup render PT source-bound prose, facts and interpretation; selected tab remains on round trip',async()=>{
 const d=await create(),w=d.window;try{
  w.eval(leksikonCode);w.eval(popupCode);
  const row=pack.entries[placeId].source,tr=expected(pack.entries[placeId]);
  const popup=w.document.querySelector('.hg-popup.place-popup-v2');
  w.HGPlacePopupTabs.decoratePopup(payload.place,popup);await delay(70);
  popup.querySelector('[data-place-tab="more"]')?.click();const selected=popup.querySelector('[aria-selected="true"]')?.id;
  async function verify(lang){
    const a=lang==='pt'?tr:row;
    const html=await w.HGLeksikon.renderArticle(row);
    const node=w.document.createElement('div');node.innerHTML=html;
    assert.equal(node.querySelector('h2').textContent,a.title);
    if(lang==='pt'){assert.ok(node.querySelector('.pc-leksikon-tags').textContent.includes(a.summary.themes.join(' · ')));assert.match(node.querySelector('.pc-leksikon-back').textContent,/Léxico/);}
    for(const paragraph of a.wikiText)assert.ok(node.textContent.includes(paragraph));
    for(const fact of a.facts){assert.ok(node.textContent.includes(fact.label));assert.ok(node.textContent.includes(fact.desc));}
    const about=popup.querySelector('[data-generated="leksikon-about"]'),more=popup.querySelector('[data-generated="more"]');
    assert(about);assert(more);
    for(const paragraph of a.wikiText)assert.ok(about.textContent.includes(paragraph));
    for(const fact of a.facts){assert.ok(about.textContent.includes(fact.label));assert.ok(about.textContent.includes(fact.desc));}
    for(const phrase of a.interpretation.what_to_notice)assert.ok(more.textContent.includes(phrase));
    const legacy=popup.querySelector('[data-generated="stories"]');assert(legacy);
    for(const story of a.stories||[])assert.ok(legacy.textContent.includes(story.title));
    assert.equal(popup.querySelector('[aria-selected="true"]')?.id,selected);
    assert.deepEqual(copy(w.LEKSIKON_BY_PLACE[placeId]),payload.leksikon);
    if(lang==='pt')for(const s of a.sources){if(s?.url&&s?.title)assert.ok([...node.querySelectorAll('a')].some(link=>link.href===new URL(s.url).href&&link.textContent.includes(s.title)));}
  }
  await verify('pt');await w.HG_I18N.setLang('nb');await delay(40);await verify('nb');await w.HG_I18N.setLang('pt');await delay(40);await verify('pt');
 }finally{w.close();}
});
