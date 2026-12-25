const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const source=fs.readFileSync('js/ui/area-portal.js','utf8'), dicts={pt:JSON.parse(fs.readFileSync('data/i18n/ui/pt.json')),nb:JSON.parse(fs.readFileSync('data/i18n/ui/nb.json'))};
const after=()=>new Promise(r=>setImmediate(r));
test('Criciúma portal uses PT labels and its own timezone; no Oslo news or GPS request',async()=>{
 const d=new JSDOM('<!doctype html><body><button id="hgAreaPortalButton">Her og nå</button><div id="placeCard" data-current-place-id="criciuma_test" aria-hidden="false"></div></body>',{url:'https://example.test',runScripts:'outside-only'}),w=d.window;let lang='pt',geo=0,fetches=0;
 try{
  w.HG_I18N={getLang:()=>lang,t:(key,fallback)=>dicts[lang][key]??fallback};
  w.PLACES=[{id:'criciuma_test',cityId:'criciuma',name:'Local teste'},{id:'oslo_test',cityId:'oslo',name:'Oslo teste'}];
  w.HGEvents={ready:true,getAll:()=>[{id:'a',place_id:'criciuma_test',title:'Atividade local',start:'2027-01-03T15:00:00-03:00',source_url:'https://example.test/organizador'},{id:'b',place_id:'oslo_test',title:'Outro lugar',start:'2027-01-03T15:00:00+01:00'}],isCurrent:()=>true};
  w.fetch=async()=>{fetches++;throw Error('unexpected fetch')};Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition:()=>{geo++}}});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};w.HTMLElement.prototype.scrollIntoView=function(){};
  vm.runInContext(source,d.getInternalVMContext());w.HGAreaPortal.open({placeId:'criciuma_test'});await after();
  const dialog=w.document.getElementById('hgAreaPortal');
  assert.match(dialog.textContent,/O que acontece/);assert.match(dialog.textContent,/Este lugar/);assert.match(dialog.textContent,/Toda a cidade/);
  assert.match(dialog.textContent,/Atividade local/);assert.match(dialog.textContent,/jan\./);assert.match(dialog.textContent,/15:00/);assert(!dialog.textContent.includes('Outro lugar'));
  assert.match(dialog.textContent,/Nenhum índice editorial de notícias locais/);assert.equal(fetches,0);assert.equal(geo,0);
  assert.equal(dialog.querySelector('a[href="https://example.test/organizador"]').href,'https://example.test/organizador');
  lang='nb';w.dispatchEvent(new w.Event('hg:langchange'));await after();assert(dialog.open);
  assert.match(dialog.textContent,/Hva skjer/);assert.match(dialog.textContent,/Dette stedet/);assert.match(dialog.textContent,/Atividade local/);assert.equal(fetches,0);assert.equal(geo,0);
 }finally{d.window.close()}
});
