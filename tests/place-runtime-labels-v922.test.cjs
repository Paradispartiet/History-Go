const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {JSDOM}=require('jsdom'),{buildSync}=require('esbuild');
const root=process.env.HG_LABEL_ROOT||'.';
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dicts=Object.fromEntries(['nb','pt','en','es'].map(lang=>[lang,JSON.parse(read('data/i18n/ui/'+lang+'.json'))]));
const languageKeys=['ui.place.coordinateReview','ui.place.openSubjectEpoch','ui.place.openSubjectEpochShort','ui.place.epoch','ui.place.epochUnknown','ui.place.openEpochTimeline','ui.events.upcomingAt'];
const t=(lang,key,fallback)=>dicts[lang][key]??fallback;
const template=(lang,key,fallback,v)=>t(lang,key,fallback).replace(/\{(\w+)\}/g,(m,k)=>Object.hasOwn(v,k)?String(v[k]):m);
const placeholders=v=>[...v.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
test('all 35 old non-area keys and five status labels are available in each locale',()=>{
 const keys=Object.keys(dicts.nb).filter(k=>k.startsWith('ui.visit.')||k.startsWith('ui.placeSheet.')||k.startsWith('ui.placeStatus.')||languageKeys.includes(k));
 assert.equal(keys.length,40);
 for(const lang of ['nb','pt','en','es'])for(const key of keys){assert.equal(typeof dicts[lang][key],'string',lang+' '+key);assert.deepEqual(placeholders(dicts[lang][key]),placeholders(dicts.nb[key]));}
 assert.equal(dicts.pt['ui.visit.digitalOnly'],'Apenas visita digital');
 assert.equal(dicts.nb['ui.area.hereNow'],'Her og nå');
});
const html='<!doctype html><body><div id="placeCard" class="is-open" aria-hidden="false" data-current-place-id="criciuma_test"><div id="pcMeta"></div><div id="pcStatusBar"></div><div class="pc-body"><div class="pc-text"><p id="pcDesc">Texto</p></div><div class="pc-grid"><div class="pc-frontcard"></div><div class="pc-side-stack"></div></div></div><button id="pcVisit">Registrer besøk</button><button id="pcQuiz">Ta quiz</button><button id="pcClose"></button><div id="pcOnSiteFooter"></div></div><button id="hgAreaPortalButton"><span>Aqui agora</span></button></body>';
const fixture={id:'criciuma_test',name:'Lugar',desc:'Texto curto',popupDesc:'Texto completo',history_layers:[{title:'História',summary:'Texto'}],for_na:{before:'Antes',now:'Agora',change:'Mudança',lookFor:['Detalhe'],beforeImage:'bilder/old.webp',beforeImageMeta:{credit:'Original photographer',license:'CC BY 4.0',sourcePage:'https://example.test/photo'}}};
function setup(){
 const dom=new JSDOM(html,{url:'https://historygo.test/',runScripts:'outside-only'}),w=dom.window;let lang='pt';
 w.HG_I18N={getLang:()=>lang,t:(key,fallback)=>t(lang,key,fallback),localizePlace:p=>p};w.PLACES=[fixture];w.HGPlaceOpen={getPlace:()=>fixture};w.openPlaceCard=async()=>{};w.showPlacePopup=()=>{};w.HGPlacePopupTabs={};
 w.fetch=async()=>({ok:false,status:404});w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 return {dom,w,language:l=>{lang=l;w.dispatchEvent(new w.Event('hg:langchange'));}};
}
test('actual PlaceSheet bundle renders translated headings, navigation and unmodified original image source',async()=>{
 const {dom,w,language}=setup();
 try{w.eval(read('dist/web/place-unified-surface.js'));const o=w.HGPlaceSheetSections;
  assert.match(o.about.renderHtml(fixture),/<h3>Sobre o lugar<\/h3>/);assert.match(o.history.renderHtml(fixture),/<h3>Camadas históricas<\/h3>/);
  const before=o.beforeAfter.renderHtml(fixture);assert.match(before,/<h3>Antes e agora<\/h3>/);assert.match(before,/<h3>Antes<\/h3>/);assert.match(before,/<h3>Agora<\/h3>/);assert.match(before,/Fonte da imagem/);
  assert.match(before,/Original photographer/);assert.match(before,/CC BY 4\.0/);assert.match(before,/https:\/\/example\.test\/photo/);assert.match(before,/bilder\/old\.webp/);
  await w.HGPlaceUnifiedSurface.ensure(fixture);const nav=w.document.querySelector('[data-hg-place-sheet-nav="1"]');assert.equal(nav.getAttribute('aria-label'),dicts.pt['ui.placeSheet.navLabel']);
  assert.equal(nav.querySelector('[data-hg-place-sheet-jump="learning"]').textContent,'Conhecimento');
  language('nb');await w.HGPlaceUnifiedSurface.ensure(fixture);assert.match(o.about.renderHtml(fixture),/<h3>Om stedet<\/h3>/);assert.match(o.beforeAfter.renderHtml(fixture),/<h3>Før\/etter<\/h3>/);assert.equal(w.document.querySelector('[data-hg-place-sheet-jump="learning"]').textContent,'Fagverk');
 }finally{dom.window.close();}
});
test('actual visit controller translates hard digital lock, no record or location read even in TEST_MODE',()=>{
 const code=buildSync({entryPoints:[path.join(root,'js/ui/placeVisitButton.ts')],bundle:true,write:false,format:'cjs',platform:'node',target:'node20'}).outputFiles[0].text;
 const m={exports:{}};vm.runInNewContext(code,{module:m,exports:m.exports,require,console,setInterval,clearInterval});
 const dom=new JSDOM('<button id="pcVisit"></button><button id="pcClose"></button>');let records=0,positions=0,toast=[],lang='pt';
 try{
  const runtime={TEST_MODE:true,getPos:()=>{positions++;return null;},distMeters:()=>999,HGPhysicalVisits:{isVisited:()=>false,record:()=>{records++;return {ok:true}}},showToast:s=>toast.push(s)};
  const ctrl=m.exports.createPlaceVisitButtonController({runtime,document:dom.window.document,tUI:(k,f)=>t(lang,k,f),tfUI:(k,f,v)=>template(lang,k,f,v)});
  ctrl.patch({id:'criciuma_locked',physicalVisitDisabled:true});let b=dom.window.document.querySelector('#pcVisit');
  assert.equal(b.disabled,true);assert.equal(b.textContent,'Apenas visita digital');assert.equal(b.getAttribute('aria-label'),b.textContent);b.click();assert.equal(records,0);assert.equal(positions,0);
  lang='nb';ctrl.patch({id:'criciuma_locked',physicalVisitDisabled:true});assert.equal(dom.window.document.querySelector('#pcVisit').textContent,'Kun digitalt besøk');
  lang='pt';runtime.TEST_MODE=false;ctrl.patch({id:'synthetic_open'});b=dom.window.document.querySelector('#pcVisit');assert.equal(b.textContent,'Ativar localização');b.click();assert.equal(toast[0],'Ative os serviços de localização para registrar uma visita.');assert.equal(records,0);ctrl.clear();
 }finally{dom.window.close();}
});
test('actual epoke, status and Here now count labels localize without changing action gates',async()=>{
 const {dom,w,language}=setup();
 try{
  w.HGTimeResolver={resolvePlaceTime:()=>null};w.eval(read('js/ui/place-card-epoke.js'));
  await w.HGPlaceCardEpoke.render(fixture);assert.match(w.document.querySelector('.pc-epoke').textContent,/Época: Não registrada/);
  w.HGProfileProgressReader={getPlaceProgressSummary:()=>({nextAction:'visit',quizCompleted:false})};
  w.eval(read('js/ui/place-card-status-surface.js'));let row=w.HGPlaceCardStatusSurface.render(fixture);assert.equal(row.textContent,'Registrar visita');assert.equal(row.getAttribute('aria-label'),'Próxima ação: Registrar visita. Abrir.');
  w.document.getElementById('pcVisit').disabled=true;row=w.HGPlaceCardStatusSurface.render(fixture);assert.equal(row.textContent,dicts.pt['ui.place.takeQuiz']);assert.ok(!row.textContent.includes('visita'));
  w.HGAreaPortal={open:()=>{},countForPlace:()=>2};w.HGEvents={ready:true,getAll:()=>[],getForPlace:()=>[]};w.eval(read('js/ui/place-onsite-surface.js'));w.HGPlaceOnSiteSurface.decorate(true);
  const button=w.document.getElementById('hgAreaPortalButton');assert.equal(button.getAttribute('aria-label'),'Aqui agora · 2 próximos eventos em Lugar');assert.equal(button.querySelector('[data-hg-area-event-count]').textContent,'2');
  language('nb');await w.HGPlaceCardEpoke.render(fixture);assert.match(w.document.querySelector('.pc-epoke').textContent,/Epoke: Ikke registrert/);assert.equal(button.getAttribute('aria-label'),'Her og nå · 2 kommende arrangementer ved Lugar');
 }finally{dom.window.close();}
});
test('new bundle is reproducible and fallback loaders share the same cache versions without art-path substitution',()=>{
 const files=buildSync({entryPoints:[path.resolve(root,'js/ui/place-unified-surface.ts')],outdir:path.resolve(root,'dist/web'),bundle:true,write:false,format:'iife',target:['es2019'],platform:'browser',sourcemap:true,minify:false,logLevel:'silent'}).outputFiles;
 for(const file of files){assert.deepEqual(Buffer.from(file.contents),fs.readFileSync(file.path),'generated '+path.basename(file.path));}
 const config=read('js/config.js'),status=read('js/ui/place-card-status-surface.js'),app=read('js/app.js'),index=read('index.html');
 const bundle='dist/web/place-unified-surface.js?v=20261216-sources-popup2-details-pt2-media-pt1-remount1-place-label-v922-source-figure-v984-map-credit1';
 const onsite='js/ui/place-onsite-surface.js?v=20261225-unified-area-v14-place-label-v922';
 assert.ok(config.includes(bundle)&&status.includes(bundle));assert.ok(app.includes(onsite)&&status.includes(onsite));
 assert.match(index,/js\/config\.js\?v=[^"]*media-pt1[^"]*place-label-v922/);assert.match(index,/js\/app\.js\?v=[^"]*media-pt1[^"]*motes-alias1[^"]*place-label-v922/);
 const card=read('js/ui/place-card.js');
 assert.ok(card.includes('tUI("ui.place.coordinateReview"')&&card.includes('tfUI("ui.place.openSubjectEpoch"'));
 assert.ok(!card.includes('setLocalizedPlaceArt')&&!card.includes('retryCanonicalPlaceArt'));
});
