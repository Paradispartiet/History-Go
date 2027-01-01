import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {mediaLabel,hasMediaLabels} from '../js/i18n/place-media-labels.mjs';
import {localizePlaceDetails} from '../js/i18n/place-details.mjs';
const media=JSON.parse(fs.readFileSync('data/i18n/content/place-media/pt.json','utf8'));
const details=JSON.parse(fs.readFileSync('data/i18n/content/place-details/pt.json','utf8'));
const read=id=>JSON.parse(fs.readFileSync('data/runtime/place-open/'+id+'.json','utf8')).place;
const sourceBundle=fs.readFileSync('dist/web/place-unified-surface.js','utf8');
test('source credits display PT media texts, original credit and exact rights/source links; NB restores in the same dialog',async()=>{
 const id='criciuma_casa_londres',place=read(id),before=structuredClone(place);
 const dom=new JSDOM(`<!doctype html><html><head></head><body><div id="placeCard" class="is-open" aria-hidden="false" data-current-place-id="${id}"><section data-hg-place-sheet-shell="1" data-place-id="${id}"></section></div></body></html>`,{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;let locale='pt';
 w.PLACES=[place];w.HGPlaceOpen={getPlace:()=>place};w.LEKSIKON_BY_PLACE={[id]:[]};
 w.HG_I18N={getLang:()=>locale,localizePlace:p=>localizePlaceDetails(p,locale,details),localizeMediaLabel:(p,a,f)=>mediaLabel(p,a,f,locale,media),hasMediaLabels:p=>hasMediaLabels(p,locale,media)};
 try{
  w.eval(sourceBundle);w.HGPlaceSheetSections.sources.adopt(id);
  let slot;const until=Date.now()+2000;
  while(!(slot=w.document.querySelector('[data-hg-place-sheet-sources="1"]'))?.querySelector('[data-image-credit="image"]')&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
  assert(slot);
  const check=()=>{
   for(const [asset,e] of Object.entries(media.entries[id])){
    const node=slot.querySelector(`[data-image-credit="${asset}"]`);assert(node);
    for(const [f,t] of Object.entries(e.fields)){
     assert(node.textContent.includes(locale==='pt'?t:e.sourceMeta[f]),asset+' '+f+' '+locale);
    }
    if(e.sourceMeta.license)assert(node.textContent.includes(e.sourceMeta.license));
    if(e.sourceMeta.sourcePage)assert([...node.querySelectorAll('a')].some(a=>a.href===new URL(e.sourceMeta.sourcePage).href));
   }
  };
  check();slot.open=true;locale='nb';w.dispatchEvent(new w.Event('hg:langchange'));check();
  locale='pt';w.dispatchEvent(new w.Event('hg:langchange'));check();
  assert.equal(slot.open,true);assert.deepEqual(place,before);
 }finally{w.close();}
});
test('source credits preserve all 42 original rights fields; PT label presentation remains independent of stored metadata',()=>{
 const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});const w=dom.window;
 w.HG_I18N={getLang:()=>'pt',localizePlace:p=>p,localizeMediaLabel:(p,a,f)=>mediaLabel(p,a,f,'pt',media),hasMediaLabels:p=>hasMediaLabels(p,'pt',media)};
 try{w.eval(sourceBundle);
 for(const id of Object.keys(media.entries)){
  const p=read(id),copy=structuredClone(p);const node=w.document.createElement('div');node.innerHTML=w.HGPlaceSheetSections.sources.renderHtml(p);
  for(const [asset,e] of Object.entries(media.entries[id])){
   const el=node.querySelector(`[data-image-credit="${asset}"]`);assert(el,id+' '+asset);
   for(const [f,t] of Object.entries(e.fields))assert(el.textContent.includes(t),id+' '+asset+' '+f);
   if(e.sourceMeta.license)assert(el.textContent.includes(e.sourceMeta.license));
   if(e.sourceMeta.sourcePage)assert([...el.querySelectorAll('a')].some(a=>a.href===new URL(e.sourceMeta.sourcePage).href),id+' '+asset+' original link');
   if(e.sourceMeta.licenseUrl)assert([...el.querySelectorAll('a')].some(a=>a.href===new URL(e.sourceMeta.licenseUrl).href));
   if(e.sourceMeta.credit&&e.fields.credit===undefined)assert(el.textContent.includes(e.sourceMeta.credit));
  }
  assert.deepEqual(copy,p);
 }
 }finally{w.close();}
});

test('the actual image viewer caption translates a generic illustration credit but never changes the place rights record',()=>{
 const id='criciuma_casa_londres',p=read(id),before=structuredClone(p);const dom=new JSDOM(`<!doctype html><html><body><div id="placeCard" data-current-place-id="${id}"><h1 id="pcTitle">${p.name}</h1><img id="pcHeaderImage" src="${p.image}"><img id="pcFrontImage" src="${p.frontImage}"></div></body></html>`,{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;let locale='pt';
 w.HGPlaceUnifiedSurface={currentPlace:()=>p};
 w.HG_I18N={getLang:()=>locale,localizeMediaLabel:(q,a,f)=>mediaLabel(q,a,f,locale,media),hasMediaLabels:q=>hasMediaLabels(q,locale,media)};
 const code=fs.readFileSync('js/ui/place-card-image-viewer.js','utf8');const start=code.indexOf('  function describe(image)');const end=code.indexOf('  function originalCredit(image)',start);assert(start>=0&&end>start);
 try{
  w.eval('const card=document.getElementById("placeCard");'+code.slice(start,end)+'window.captionForTest=describe;');
  for(const [a,i] of [['image','pcHeaderImage'],['frontImage','pcFrontImage']]){
    const img=w.document.getElementById(i);const credit=media.entries[id][a].fields.credit;
    assert(credit);img.dataset.credit=p[a+'Meta'].credit;
    assert(w.captionForTest(img).includes(credit));
    assert(!w.captionForTest(img).includes(p[a+'Meta'].credit));
    locale='nb';assert(w.captionForTest(img).includes(p[a+'Meta'].credit));locale='pt';
  }
  assert.deepEqual(p,before);
 }finally{w.close();}
});

test('standalone Fagverk photo credit renders translated transformation with exact author, source and CC link',()=>{
 const id='criciuma_memorial_agente_ferroviario_mario_ghisi',p=read(id),before=structuredClone(p);
 const dom=new JSDOM('<html><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;
 let locale='pt';
 w.ptMediaText=(q,a,f)=>mediaLabel(q,a,f,locale,media);
 const code=fs.readFileSync('js/fagverk-sted.js','utf8');
 const start=code.indexOf('  function renderActivePhotoCredits(place)');
 const end=code.indexOf('  function nbVisibleHeroCredit(place)',start);
 assert(start>=0&&end>start);
 w.eval('const text=v=>String(v??"").trim();const ui=(nb,pt)=>window.locale==="pt"?pt:nb;const escapeHtml=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll(chr(34),"&quot;");function chr(n){return String.fromCharCode(n)};const localizedMediaLabel=(p,a,f)=>window.ptMediaText(p,a,f);'+code.slice(start,end)+'window.renderActivePhotoCredits=renderActivePhotoCredits;');
 try{
  for(const lang of ['pt','nb','pt']){
   locale=lang;w.locale=lang;w.document.body.innerHTML='<ul>'+w.renderActivePhotoCredits(p)+'</ul>';
   for(const row of w.document.querySelectorAll('li'))assert.equal(row.querySelectorAll('a').length,2);
   for(const [i,asset] of ['image','frontImage'].entries()){
    const row=w.document.querySelectorAll('li')[i], meta=p[asset+'Meta'];
    assert(row);assert(row.textContent.includes(meta.credit));
    assert(row.textContent.includes(lang==='pt'?media.entries[id][asset].fields.transformation:meta.transformation));
    assert.equal(row.querySelector('a').href,new URL(meta.sourcePage||meta.source).href);
    assert.equal(row.querySelectorAll('a')[1].href,'https://creativecommons.org/licenses/by-sa/3.0/');
   }
  }
  assert.deepEqual(p,before);
 }finally{w.close();}
});

import "./criciuma-pt-diagram-renderer.test.mjs";
