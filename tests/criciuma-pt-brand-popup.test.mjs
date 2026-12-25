import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
const dict=JSON.parse(fs.readFileSync('data/i18n/content/brands/pt.json','utf8'));
const code=fs.readFileSync('js/ui/popup-utils.js','utf8');
const entry=dict.entries.heinrich_lanz_mannheim,id=entry.source.id,owner={id:entry.owner,name:'Locomóvel da Praça da Chaminé'};
const clone=x=>JSON.parse(JSON.stringify(x));
function setup(brand=clone(entry.source),language='pt'){
 const d=new JSDOM('<!doctype html><body><div id="placeCard" data-current-place-id="'+owner.id+'"></div></body>',{url:'https://history-go.test/',runScripts:'outside-only',pretendToBeVisual:true}),w=d.window;
 let lang=language,calls=[];
 w.HG_I18N={getLang:()=>lang,t:(_k,fallback)=>fallback};w.HGBrands={init:async()=>{},getById:()=>brand,getPlacesForBrand:()=>[owner],getByPlace:()=>[brand]};w.PLACES=[owner];
 w.fetch=async url=>{calls.push(String(url));assert.equal(url,'data/i18n/content/brands/pt.json');return{ok:true,json:async()=>dict}};
 w.console.trace=()=>{};w.eval(code);return{d,w,brand,calls,setLang:l=>{lang=l}};
}
test('source-bound PT brand popup translates the exact historical evidence without modifying credit, rights, image or owner',async()=>{
 const h=setup();try{await h.w.showBrandPopup(id,owner);const popup=h.w.document.querySelector('.brand-popup');assert(popup);
 const {translation:t,source:s}=entry;
 assert.equal(popup.querySelector('.hg-popup-desc').textContent,t.popupdesc);
 assert.equal(popup.querySelector('img.hg-brand-logo-img').getAttribute('src'),s.logo);
 assert.equal(popup.querySelector('img.hg-brand-logo-img').getAttribute('alt'),s.name);
 const credit=popup.querySelector('.hg-brand-asset-credit');assert(credit.textContent.includes(t.temporalScope));assert(credit.textContent.includes(t.transformation));assert(credit.textContent.includes(s.imageMeta.credit));
 assert.equal(credit.querySelector('.hg-brand-license').getAttribute('href'),s.imageMeta.licenseUrl);
 assert.equal(credit.querySelector('.hg-brand-asset-source').getAttribute('href'),s.imageMeta.sourcePage);
 assert(credit.textContent.includes('Nenhuma afiliação ou aprovação'));
 assert.equal(popup.querySelector('.hg-brand-chip-type').textContent,'Empresa histórica');
 assert.equal(popup.querySelector('.hg-brand-chip-verification').textContent,'Fabricante histórico verificado');
 assert.equal(popup.querySelector('.hg-brand-place-row').dataset.place,entry.owner);assert.deepEqual(clone(h.brand),s);
 h.setLang('nb');await h.w.showBrandPopup(id,owner);assert.equal(h.w.document.querySelector('.brand-popup .hg-popup-desc').textContent,s.popupdesc);
 h.setLang('pt');await h.w.showBrandPopup(id,owner);assert.equal(h.w.document.querySelector('.brand-popup .hg-popup-desc').textContent,t.popupdesc);assert.equal(h.calls.length,1);
 }finally{h.d.window.close()}
});
test('wrong owner, stale exact source, absent PT, and unknown brand remain canonical without source mutation',async()=>{
 for(const scenario of [{brand:clone(entry.source),language:'nb',place:owner},{brand:{...clone(entry.source),popupdesc:'Ny original'},language:'pt',place:owner},{brand:clone(entry.source),language:'pt',place:{id:'criciuma_wrong'}},{brand:{...clone(entry.source),id:'unknown'},language:'pt',place:owner}]){
  const h=setup(scenario.brand,scenario.language);try{await h.w.showBrandPopup(scenario.brand.id,scenario.place);const p=h.w.document.querySelector('.brand-popup');assert.equal(p.querySelector('.hg-popup-desc').textContent,scenario.brand.popupdesc);assert.deepEqual(clone(h.brand),scenario.brand);if(scenario.language==='nb'||scenario.place.id!==owner.id)assert.equal(h.calls.length,0)}finally{h.d.window.close()}
 }
});
test('real catalog normalization may omit owner list but canonical owning payload is required and all rendered source fields remain exact',async()=>{
 const {place_ids,...normalized}=clone(entry.source);
 normalized.entity_type='brand';normalized.tags=[];normalized.image='';
 for(const stale of [false,true]){
  const brand=clone(normalized);if(stale)brand.imageMeta={...brand.imageMeta,credit:'changed attribution'};
  const h=setup(brand);h.w.HGPlaceOpen={get:pid=>pid===owner.id?{brands:[clone(entry.source)]}:null};
  try{await h.w.showBrandPopup(id,owner);assert.equal(h.w.document.querySelector('.brand-popup .hg-popup-desc').textContent,stale?entry.source.popupdesc:entry.translation.popupdesc);assert.deepEqual(clone(h.brand),brand)}finally{h.d.window.close()}
 }
});
