const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.HG_LABEL_ROOT || '.';
const { JSDOM } = require(path.resolve(root,'node_modules/jsdom'));
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const dict = Object.fromEntries(['nb','pt','en','es'].map(lang=>[lang,JSON.parse(read('data/i18n/ui/'+lang+'.json'))]));
const epoch = {epokeId:'historie_senmoderne_globalisering_og_markedsvending',epokeLabel:'Senmoderne globalisering og markedsvending',domain:'historie',startYear:1980,endYear:2009};
function setup(id, initialLang='pt', resolution=epoch) {
 const dom=new JSDOM('<div id="placeCard" data-current-place-id="'+id+'"><div id="pcMeta"><button class="pc-category-meta">Historie</button></div></div>',{url:'https://historygo.test/',runScripts:'outside-only'});
 const w=dom.window; let lang=initialLang; const p={id,cityId:id.startsWith('criciuma_')?'criciuma':'oslo',category:'historie',physicalVisitDisabled:true};
 w.HG_I18N={getLang:()=>lang,t:(k,f)=>dict[lang][k]??dict.nb[k]??f};
 w.HGTimeResolver={resolvePlaceTime:()=>resolution};w.openPlaceCard=async()=>{};
 w.eval(read('js/ui/place-card-epoke.js'));
 return {w,p,dom,setLang:l=>lang=l};
}
test('Criciúma resolves stable epoch ID in PT, including aria, without changing the epoch or years',async()=>{
 const {w,p,dom,setLang}=setup('criciuma_arquivo_historico_pedro_milanez');const original=JSON.stringify(epoch);
 try{
  await w.HGPlaceCardEpoke.render(p);let b=w.document.querySelector('.pc-epoke');
  assert.equal(b.textContent,'Época: Globalização na modernidade tardia e virada para o mercado');
  assert.equal(b.getAttribute('aria-label'),'Abrir linha do tempo da época: Globalização na modernidade tardia e virada para o mercado');
  assert.equal(b.dataset.epokeStatus,'resolved');assert.equal(w.document.querySelector('.pc-category-meta').textContent,'Historie · 1980–2009');
  setLang('nb');await w.HGPlaceCardEpoke.render(p);b=w.document.querySelector('.pc-epoke');assert.equal(b.textContent,'Epoke: '+epoch.epokeLabel);
  assert.equal(JSON.stringify(epoch),original);assert.equal(p.physicalVisitDisabled,true);
 }finally{dom.window.close()}
});
test('unknown epoch remains unknown in Criciúma PT',async()=>{
 const {w,p,dom}=setup('criciuma_test','pt',null);
 try{await w.HGPlaceCardEpoke.render(p);const b=w.document.querySelector('.pc-epoke');assert.equal(b.textContent,'Época: Não registrada');assert.equal(b.dataset.epokeStatus,'unknown')}finally{dom.window.close()}
});
test('a non-Criciúma PT card keeps its pre-existing epoch label',async()=>{
 const {w,p,dom}=setup('sagene_kirke');
 try{await w.HGPlaceCardEpoke.render(p);assert.equal(w.document.querySelector('.pc-epoke').textContent,'Época: '+epoch.epokeLabel)}finally{dom.window.close()}
});
test('Criciúma PT unknown stable ID falls back to the original label',async()=>{
 const {w,p,dom}=setup('criciuma_test','pt',{...epoch,epokeId:'unmapped_epoch'});
 try{await w.HGPlaceCardEpoke.render(p);assert.equal(w.document.querySelector('.pc-epoke').textContent,'Época: '+epoch.epokeLabel)}finally{dom.window.close()}
});
test('the scoped PT header dictionary covers all 11 current Criciúma categories only',()=>{
 const cats=['historie','by','natur','kunst','naeringsliv','sport','vitenskap','politikk','media','scenekunst','litteratur'];
 const prefix='ui.criciuma.place.header.';
 for(const id of cats)assert.ok(dict.pt[prefix+'category.'+id]);
 assert.equal(Object.keys(dict.pt).filter(k=>k.startsWith(prefix+'category.')).length,11);
 assert.equal(Object.keys(dict.pt).filter(k=>k.startsWith(prefix+'epoch.')).length,18);
 for(const lang of ['nb','en','es'])assert.equal(Object.keys(dict[lang]).filter(k=>k.startsWith(prefix)).length,0);
});
