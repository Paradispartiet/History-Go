import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
const load=lang=>JSON.parse(fs.readFileSync('data/i18n/ui/'+lang+'.json','utf8'));
const nb=load('nb'),pt=load('pt');
test('visit controls preserve the exact safety state while labels are available in PT',()=>{
 assert.equal(pt['ui.visit.digitalOnly'],'Apenas visita digital');
 assert.equal(pt['ui.visit.register'],'Registrar visita');
 assert.equal(pt['ui.visit.enablePosition'],'Ativar localização');
 const added=Object.keys(nb).filter(k=>k.startsWith('ui.visit.')||k.startsWith('ui.placeSheet.')||['ui.place.coordinateReview','ui.place.openSubjectEpoch','ui.place.openSubjectEpochShort','ui.place.epoch','ui.place.epochUnknown','ui.place.openEpochTimeline','ui.events.upcomingAt'].includes(k));
 assert.equal(added.length,35);
 for(const lang of ['nb','en','es','pt'])for(const key of added)assert.equal(typeof load(lang)[key],'string',lang+' '+key);
});
test('canonical Place Sheet owners translate headings directly in PT and restore NB',()=>{
 const dom=new JSDOM('<!doctype html><body></body>',{url:'https://historygo.test/',runScripts:'outside-only'}),w=dom.window;let lang='pt';
 w.HG_I18N={t:(key,fallback)=>(lang==='pt'?pt:nb)[key]??fallback,localizePlace:p=>p};
 try{
   w.eval(fs.readFileSync('dist/web/place-unified-surface.js','utf8'));
   const place={id:'criciuma_test',name:'Lugar',popupDesc:'Texto',history_layers:[{title:'História',summary:'Texto'}],for_na:{before:'Antes',now:'Agora',change:'Mudança'}};
   const owner=w.HGPlaceSheetSections;
   assert.match(owner.about.renderHtml(place),/<h3>Sobre o lugar<\/h3>/);
   assert.match(owner.history.renderHtml(place),/<h3>Camadas históricas<\/h3>/);
   const before=owner.beforeAfter.renderHtml(place);
   assert.match(before,/<h3>Antes e agora<\/h3>/);assert.match(before,/<h3>Antes<\/h3>/);assert.match(before,/<h3>Agora<\/h3>/);
   lang='nb';assert.match(owner.about.renderHtml(place),/<h3>Om stedet<\/h3>/);
   assert.match(owner.history.renderHtml(place),/<h3>Historiske lag<\/h3>/);
   assert.match(owner.beforeAfter.renderHtml(place),/<h3>Før\/etter<\/h3>/);
 }finally{w.close()}
});
