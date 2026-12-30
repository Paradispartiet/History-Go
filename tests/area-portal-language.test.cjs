const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const dir=process.env.HG_AREA_ROOT||'.';
const source=fs.readFileSync(dir+'/js/ui/area-portal.js','utf8');
const dicts=Object.fromEntries(['pt','nb','en','es'].map(l=>[l,JSON.parse(fs.readFileSync(dir+'/data/i18n/ui/'+l+'.json'))]));
const after=()=>new Promise(r=>setImmediate(r));
test('Criciúma Here now opens in Portuguese, preserves city data and source, switches four languages without requesting GPS',async()=>{
 const d=new JSDOM('<!doctype html><body><button id="hgAreaPortalButton"><svg></svg><span data-i18n="ui.area.hereNow">Her og nå</span></button><div id="placeCard" data-current-place-id="criciuma_test" aria-hidden="false"></div></body>',{url:'https://example.test',runScripts:'outside-only'}),w=d.window;let lang='pt',geo=0,fetches=0;
 try{
  w.HG_I18N={getLang:()=>lang,t:(key,fallback)=>dicts[lang][key]??fallback};
  w.PLACES=[{id:'criciuma_test',cityId:'criciuma',name:'Local teste',image:'bilder/places/local.webp',imageMeta:{license:'CC BY 4.0',credit:'Fotógrafo de teste'}},{id:'oslo_test',cityId:'oslo',name:'Oslo teste'}];
  w.HGEvents={ready:true,getAll:()=>[{id:'a',place_id:'criciuma_test',title:'Atividade local',start:'2027-01-03T15:00:00-03:00',source_url:'https://example.test/organizador'},{id:'b',place_id:'oslo_test',title:'Outro lugar',start:'2027-01-03T15:00:00+01:00'}],isCurrent:()=>true};
  w.fetch=async()=>{fetches++;throw Error('unexpected fetch')};Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition:()=>{geo++}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};w.HTMLElement.prototype.scrollIntoView=function(){};
  vm.runInContext(source,d.getInternalVMContext());w.HGAreaPortal.open({placeId:'criciuma_test'});await after();
  const dialog=w.document.getElementById('hgAreaPortal'),trigger=w.document.querySelector('#hgAreaPortalButton span');
  assert.equal(trigger.textContent,'Aqui agora');assert.match(dialog.textContent,/O que acontece/);assert.match(dialog.textContent,/Este lugar/);assert.match(dialog.textContent,/Toda a cidade/);
  assert.match(dialog.textContent,/Atividade local/);assert.match(dialog.textContent,/jan\./);assert.match(dialog.textContent,/15:00/);assert(!dialog.textContent.includes('Outro lugar'));
  assert.match(dialog.textContent,/Nenhum índice editorial de notícias locais/);assert.equal(fetches,0);assert.equal(geo,0);
  assert.equal(dialog.querySelector('a[href="https://example.test/organizador"]').href,'https://example.test/organizador');
  for(const next of ['nb','en','es','pt']){
   lang=next;w.dispatchEvent(new w.Event('hg:langchange'));await after();assert(dialog.open);
   assert.equal(trigger.textContent,dicts[lang]['ui.area.hereNow']);assert.equal(w.document.getElementById('hgAreaPortalButton').getAttribute('aria-label'),dicts[lang]['ui.area.hereNow']);assert.equal(dialog.querySelector('nav').getAttribute('aria-label'),dicts[lang]['ui.area.hereNow']);
   assert.ok(dialog.textContent.includes(dicts[lang]['ui.area.whatsOn']));assert.equal(dialog.querySelector('figcaption').firstChild.textContent,dicts[lang]['ui.area.placeImage']);assert.ok(dialog.textContent.includes(dicts[lang]['ui.area.thisPlace']));assert.match(dialog.textContent,/Atividade local/);assert(!dialog.textContent.includes('Outro lugar'));assert.equal(fetches,0);assert.equal(geo,0);
  }
  lang='nb';dialog.close();w.dispatchEvent(new w.Event('hg:langchange'));assert.equal(trigger.textContent,'Her og nå');assert.equal(geo,0);assert.equal(trigger.parentNode.querySelectorAll('svg').length,1);
 }finally{d.window.close()}
});
