import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = {id:'criciuma_example',fagverk:{intro:'Norsk',article:['Norsk artikkel'],source_urls:['https://source.example/a']},externalLinks:[{label:'Kilde',url:'https://source.example/a',license:'CC BY 4.0'}],gpsEnabled:false};
const entry={roots:{fagverk:source.fagverk,externalLinks:source.externalLinks},rows:[
  {path:['fagverk','intro'],source:'Norsk',translation:'Português'},
  {path:['fagverk','article',0],source:'Norsk artikkel',translation:'Artigo português'},
  {path:['externalLinks',0,'label'],source:'Kilde',translation:'Fonte'}
]};
const sidecar={version:1,language:'pt',locale:'pt-BR',entries:{[source.id]:entry}};
const load=async()=>{try{return await import('../js/i18n/place-details.mjs')}catch(err){if(err.code==='ERR_MODULE_NOT_FOUND')return {};throw err;}};
test('localizes only exact display roots without altering canonical data',async()=>{
 const {localizePlaceDetails}=await load();
 assert.equal(typeof localizePlaceDetails,'function','shared source-bound display helper must exist');
 const input=structuredClone(source),view=localizePlaceDetails(input,'pt',sidecar);
 assert.equal(view.fagverk.intro,'Português');
 assert.deepEqual(view.fagverk.article,['Artigo português']);
 assert.equal(view.externalLinks[0].label,'Fonte');
 assert.equal(view.externalLinks[0].url,source.externalLinks[0].url);
 assert.equal(view.externalLinks[0].license,'CC BY 4.0');
 assert.equal(view.gpsEnabled,false);
 assert.deepEqual(input,source);
 assert.deepEqual(localizePlaceDetails(view,'nb',null),source);
});
test('rejects stale root and forged metadata path, while preserving independent valid root',async()=>{
 const {localizePlaceDetails}=await load();
 assert.equal(typeof localizePlaceDetails,'function');
 const input=structuredClone(source);input.externalLinks[0].url='https://source.example/new';
 let view=localizePlaceDetails(input,'pt',sidecar);
 assert.equal(view.externalLinks[0].label,'Kilde');
 assert.equal(view.fagverk.intro,'Português');
 const forged=structuredClone(sidecar);forged.entries[source.id].rows.push({path:['externalLinks',0,'url'],source:source.externalLinks[0].url,translation:'https://unverified.example'});
 view=localizePlaceDetails(source,'pt',forged);
 assert.deepEqual(view.externalLinks,source.externalLinks);
});
test('non-PT and unlisted places remain unchanged',async()=>{
 const {localizePlaceDetails}=await load();
 assert.equal(typeof localizePlaceDetails,'function');
 assert.deepEqual(localizePlaceDetails(source,'en',sidecar),source);
 const other={...source,id:'lisboa_example'};
 assert.deepEqual(localizePlaceDetails(other,'pt',sidecar),other);
});

test('non-PT and unlisted places preserve object identity, and prior base provenance is retained',async()=>{
 const {localizePlaceDetails}=await load();
 assert.equal(localizePlaceDetails(source,'nb',null),source);
 const other={...source,id:'lisboa_example'};
 assert.equal(localizePlaceDetails(other,'pt',sidecar),other);
 const input=structuredClone(source);
 Object.defineProperty(input,'__hgI18nOriginal',{value:{name:'original'},enumerable:false});
 const view=localizePlaceDetails(input,'pt',sidecar);
 assert.deepEqual(view.__hgI18nOriginal,{name:'original'});
 assert.equal(Object.keys(view).includes('__hgI18nOriginal'),false);
 assert.equal(Object.keys(view).includes('__hgPlaceDetailsOriginal'),false);
 assert.deepEqual(localizePlaceDetails(view,'nb',null).fagverk,input.fagverk);
});

test('all 43 canonical runtime places localize every approved display field with metadata preserved',async()=>{
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const actualIds=Object.keys(pack.entries);
 assert.equal(actualIds.length,43);
 let count=0, taskCount=0;
 const taskRoots=new Set(['tasks_profile','for_na','training_profile']);
 const at=(o,path)=>path.reduce((v,k)=>v[k],o);
 for(const id of actualIds){
   const file=new URL('../data/runtime/place-open/'+id+'.json',import.meta.url);
   const original=JSON.parse(readFileSync(file,'utf8')).place;
   const copy=structuredClone(original);
   const expected=structuredClone(original);
   for(const row of pack.entries[id].rows){
     const parent=at(expected,row.path.slice(0,-1));
     assert.equal(parent[row.path.at(-1)],row.source);
     parent[row.path.at(-1)]=row.translation;
     count++;
     if(taskRoots.has(row.path[0]))taskCount++;
   }
   const view=localizePlaceDetails(original,'pt',pack);
   assert.deepEqual(view,expected,id);
   assert.deepEqual(original,copy,id+' canonical not mutated');
   assert.deepEqual(localizePlaceDetails(view,'nb',null),original,id+' NB round trip');
   assert.deepEqual(localizePlaceDetails(view,'pt',pack),expected,id+' repeated PT localization');
 }
 assert.equal(taskCount,68);
 // Paço added one, Mina three, Ghisi one and MuZoo Park three and coal-memory five source-bound labels; no new task fields.
 assert.equal(count-taskCount,2579);
 assert.equal(count,2647);
});

test('Paço Municipal gallery source label localizes without changing its URL or physical-visit lock',async()=>{
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const id='criciuma_paco_municipal';
 const place=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8')).place;
 const url='https://cnvmais.com/artigo/no-centenario-de-criciuma-itamar-cobra-reparo-historico-em-galeria-de-ex-prefeitos';
 const nb=place.externalLinks.find(x=>x.url===url);
 assert.equal(nb?.label,'CNV Mais: Itamar da Silva om ordførergalleriet, 2025');
 const view=localizePlaceDetails(place,'pt',pack);
 const pt=view.externalLinks.find(x=>x.url===url);
 assert.deepEqual(pt,{...nb,label:'CNV Mais: Itamar da Silva sobre a galeria dos ex-prefeitos, 2025'});
 assert.equal(place.physicalVisitDisabled,true);
 assert.equal(view.physicalVisitDisabled,true);
 assert.deepEqual(localizePlaceDetails(view,'nb',null),place);
});

test('Mina concession-history links retain exact source URLs and invalid physical-visit lock in both languages',async()=>{
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const id='criciuma_mina_octavio_fontana';
 const place=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8')).place;
 const labels=[
  ['https://portal.doe.sea.sc.gov.br/repositorio/2012/20120217/Jornal/377.pdf#page=73','Diário Oficial SC: konsesjonskonkurranse 2012','Diário Oficial SC: licitação para concessão em 2012'],
  ['https://apoio.criciuma.sc.gov.br/files/2026-05-26-1779828138-26-05-2026.html','Criciúma: kommunal oppfølging av driftskontrakten 2026','Criciúma: acompanhamento municipal do contrato de concessão em 2026'],
  ['https://portal.doe.sea.sc.gov.br/repositorio/2022/20220707/Jornal/2936.pdf#page=105','Diário Oficial SC: trukket utvidelseskonkurranse 2022','Diário Oficial SC: revogação da licitação de ampliação em 2022']
 ];
 const view=localizePlaceDetails(place,'pt',pack);
 for(const [url,nbLabel,ptLabel] of labels){
  const nb=place.externalLinks.find(x=>x.url===url);
  assert.equal(nb?.label,nbLabel);
  assert.deepEqual(view.externalLinks.find(x=>x.url===url),{...nb,label:ptLabel});
 }
 assert.equal(place.coordStatus,'invalid');
 assert.equal(view.coordStatus,'invalid');
 assert.equal(place.physicalVisitDisabled,true);
 assert.equal(view.physicalVisitDisabled,true);
 assert.deepEqual(localizePlaceDetails(view,'nb',null),place);
});

test('Ghisi related bridge source remains an exact localized reference without activating a new place',async()=>{
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const id='criciuma_memorial_agente_ferroviario_mario_ghisi';
 const place=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8')).place;
 const url='https://repositorio.unesc.net/server/api/core/bitstreams/74b3b21e-18fe-40a4-9b51-eb432037dde5/content#page=133';
 const nb=place.externalLinks.find(x=>x.url===url);
 assert.equal(nb?.label,'UNESC: Oliveira om den flyttede gangbroen, 2011');
 const view=localizePlaceDetails(place,'pt',pack);
 assert.deepEqual(view.externalLinks.find(x=>x.url===url),{...nb,label:'UNESC: Oliveira sobre a passarela transferida, 2011'});
 assert.equal(place.physicalVisitDisabled,true);
 assert.equal(view.physicalVisitDisabled,true);
 assert.equal(Object.keys(pack.entries).length,43);
 assert.ok(!Object.keys(pack.entries).some(x=>x.includes('passarela')));
 assert.deepEqual(localizePlaceDetails(view,'nb',null),place);
});

test('rejects missing display row and out-of-city forged entry',async()=>{
 const {localizePlaceDetails}=await load();
 const missing=structuredClone(sidecar);missing.entries[source.id].rows.splice(1,1);
 assert.deepEqual(localizePlaceDetails(source,'pt',missing).fagverk,source.fagverk);
 const other={...source,id:'lisboa_example'};
 const forged=structuredClone(sidecar);forged.entries[other.id]=forged.entries[source.id];
 assert.equal(localizePlaceDetails(other,'pt',forged),other);
});

test('native popup tab source renderer localizes source-link labels and restores NB on open tab without changing hrefs',async()=>{
 const {JSDOM}=await import('jsdom');
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const id='criciuma_casa_londres';
 const payload=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8'));
 const dom=new JSDOM('<!doctype html><html><body><div class="hg-popup place-popup-v2"><article class="hg-place-popup-v2"><div class="hg-place-popup-body"></div></article></div></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;let locale='pt';
 w.fetch=async url=>{try{return {ok:true,json:async()=>JSON.parse(readFileSync(String(url),'utf8'))}}catch{return {ok:false,status:404}}};
 w.PLACES=[payload.place];w.HGPlaceOpen={get:()=>payload};w.LEKSIKON_BY_PLACE={[id]:payload.leksikon};w.HGStories={byPlace:{[id]:[]},getByPlace:()=>[]};w.LESESPOR=[];w.WK_BY_PLACE={};
 w.HG_I18N={getLang:()=>locale,localizePlace:p=>localizePlaceDetails(p,locale,pack)};
 w.CSS={escape:x=>x};w.showPlacePopup=()=>{};w.showPlacePopup.__hgPlacePopupV2=true;
 try{
   w.eval(readFileSync(new URL('../js/ui/place-popup-tabs.js',import.meta.url),'utf8'));
   const popup=w.document.querySelector('.hg-popup.place-popup-v2');
   w.HGPlacePopupTabs.decoratePopup(payload.place,popup);
   const until=Date.now()+2000;
   while(!popup.querySelector('[data-generated="sources"] .hg-place-source-link-list a')&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
   const expected=(place)=>new Map(place.externalLinks.filter(x=>/^https:\/\//.test(x.url)).map(x=>[new URL(x.url).href,x.label]));
   const testLabels=(place)=>{const map=expected(place);const nodes=[...popup.querySelectorAll('[data-generated="sources"] .hg-place-source-link-list a')];let checked=0;for(const n of nodes){if(!map.has(n.href))continue;assert.equal(n.querySelector('strong').textContent,map.get(n.href));checked++;}assert(checked>0);return nodes.map(n=>n.href);};
   const links=testLabels(localizePlaceDetails(payload.place,'pt',pack));
   const tab=popup.querySelector('[data-place-tab="sources"]');tab?.click();const selected=popup.querySelector('[aria-selected="true"]')?.id;assert(selected&&selected.includes('sources'));
   locale='nb';w.dispatchEvent(new w.Event('hg:langchange'));assert.deepEqual(testLabels(payload.place),links);
   locale='pt';w.dispatchEvent(new w.Event('hg:langchange'));assert.deepEqual(testLabels(localizePlaceDetails(payload.place,'pt',pack)),links);
   assert.equal(popup.querySelector('[aria-selected="true"]')?.id,selected);
 } finally {w.close();}
});

test('actual unified Place Sheet source owner applies PT labels and changes language in-place without replacing or closing the dialog',async()=>{
 const {JSDOM}=await import('jsdom');
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const id='criciuma_casa_londres';
 const payload=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8'));
 const dom=new JSDOM(`<!doctype html><html><head></head><body><div id="placeCard" class="is-open" aria-hidden="false" data-current-place-id="${id}"><section data-hg-place-sheet-shell="1" data-place-id="${id}"></section></div></body></html>`,{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;let locale='pt';
 w.PLACES=[payload.place];w.LEKSIKON_BY_PLACE={[id]:payload.leksikon};w.HGPlaceOpen={getPlace:()=>payload.place,get:()=>payload};
 w.HG_I18N={getLang:()=>locale,localizePlace:p=>localizePlaceDetails(p,locale,pack)};
 try{
  w.eval(readFileSync(new URL('../dist/web/place-unified-surface.js',import.meta.url),'utf8'));
  w.HGPlaceSheetSections.sources.adopt(id);
  const until=Date.now()+2000;
  let slot;
  while(!(slot=w.document.querySelector('[data-hg-place-sheet-sources="1"]'))?.querySelector('.hg-place-source-link-list a')&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
  assert(slot);assert.equal(slot.dataset.placeId,id);
  const check=(place)=>{const map=new Map();for(const row of place.externalLinks){if(!/^https:\/\//.test(row.url))continue;const url=new URL(row.url).href;if(!map.has(url))map.set(url,row.label);}let n=0;const links=[...slot.querySelectorAll('.hg-place-source-link-list a')];for(const a of links){if(!map.has(a.href))continue;assert.equal(a.querySelector('strong').textContent,map.get(a.href));n++}assert(n>0);return links.map(a=>a.href);};
  const links=check(localizePlaceDetails(payload.place,'pt',pack));
  slot.open=true;
  locale='nb';w.dispatchEvent(new w.Event('hg:langchange'));assert.deepEqual(check(payload.place),links);
  locale='pt';w.dispatchEvent(new w.Event('hg:langchange'));assert.deepEqual(check(localizePlaceDetails(payload.place,'pt',pack)),links);
  assert.equal(w.document.querySelector('[data-hg-place-sheet-sources="1"]'),slot);
  assert.equal(slot.open,true);assert.equal(slot.hidden,false);
 }finally{w.close()}
});

test('Nature bridge renderer and actual collection owner expose PT place-specific display roots from canonical data',async()=>{
 const {JSDOM}=await import('jsdom');
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const id='criciuma_parque_ecologico_jose_milanese';
 const payload=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8'));
 const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;let locale='pt';
 w.PLACES=[payload.place];w.HGPlaceOpen={getPlace:()=>payload.place};
 w.HG_I18N={getLang:()=>locale,localizePlace:p=>localizePlaceDetails(p,locale,pack)};
 try{
  const cardSource=readFileSync(new URL('../js/ui/place-card.js',import.meta.url),'utf8');
  const start=cardSource.indexOf('function normalizePlaceCardNatureProfile(place)');
  const end=cardSource.indexOf('window.HGPlaceNatureProfile =',start);
  assert(start>=0&&end>start);
  // Execute the real pure renderer and its normalization, independent of unrelated startup.
  w.eval('const PLACE_CARD_NATURE_FALLBACK_PROFILE={title:"Natur",summary:"",themes:[]};const normalizePlaceCardStringList=v=>Array.isArray(v)?v.map(x=>String(x).trim()).filter(Boolean):[];const escapePlaceCardHTML=x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");const resolvePlaceCardNameById=id=>id;'+cardSource.slice(start,end)+'window.renderNativeNatureProfile=renderPlaceCardNatureProfile;');
  const localized=localizePlaceDetails(payload.place,'pt',pack);
  const root=w.document.createElement('div');root.innerHTML=w.renderNativeNatureProfile(payload.place);
  assert.equal(root.querySelector('h3').textContent,localized.nature_profile.title);
  assert.equal(root.querySelector('p').textContent,localized.nature_profile.summary);
  assert.deepEqual([...root.querySelectorAll('.pc-nature-theme')].map(n=>n.textContent),localized.nature_profile.themes);
  w.eval(readFileSync(new URL('../js/ui/place-rounds-visual-collections.js',import.meta.url),'utf8'));
  const rounds=w.HGVisualPlaceCardCollections;
  for(const [key,items] of [['destinations',localized.destinations],['objects',localized.civication_store]]) {
   const found=rounds.getItems(payload.place,key);
   for(const item of items){
     const row=found.find(x=>x.id===item.id);assert(row,item.id);assert.equal(row.title,item.title);assert.equal(row.description,item.desc);
     if(item.imageAlt)assert.equal(row.imageAlt,item.imageAlt);
   }
  }
  locale='nb';root.innerHTML=w.renderNativeNatureProfile(payload.place);
  assert.equal(root.querySelector('h3').textContent,payload.place.nature_profile.title);
  assert.equal(rounds.getItems(payload.place,'destinations')[0].title,payload.place.destinations[0].title);
 }finally{w.close()}
});

test('all runtime loaders share one cache-versioned URL for each changed display owner',()=>{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const app=read('js/app.js'),config=read('js/config.js'),status=read('js/ui/place-card-status-surface.js'),html=read('index.html');
 const extract=(s,path)=>s.match(new RegExp('["\x27]('+path.replaceAll('.','\\.')+'\\?v=[^"\x27]+)["\x27]'))?.[1];
 for(const [first,second,path] of [[app,status,'js/ui/place-popup-tabs.js'],[config,status,'dist/web/place-unified-surface.js'],[html,config,'js/i18n.js']]){
  const a=extract(first,path),b=extract(second,path);
  assert(a&&a===b&&a.endsWith(path==="js/i18n.js"?"details-pt1-media1-nature-people-pt-v1077":path==="dist/web/place-unified-surface.js"?"details-pt2-media-pt1-remount1-place-label-v922-source-figure-v984-map-credit1-snl1":"details-pt2-media-pt1-source-figure-v984"),path);
 }
 assert.match(status,/place-rounds-visual-collections\.js\?v=[^"]*details-pt2/);
 assert.match(app,/place-card\.js\?v=[^"]*details-pt1-tasks-pt1-place-label-v922-criciuma-header-pt-v1044-muzoo-v1077"/);
 assert.match(app,/place-card-epoke\.js\?v=[^"]*place-label-v922-criciuma-header-pt-v1044"/);
 assert.match(html,/js\/app\.js\?v=[^"]*criciuma-header-pt-v1044-map-credit1-muzoo-v1077(?:-20261230-compact-footer1)?"/);
 assert.match(html,/js\/config\.js\?v=[^"]*details-pt2-media-pt1-remount1-place-label-v922-source-figure-v984-map-credit1-muzoo-v1077-snl1"/);
 assert.match(html,/place-card-image-viewer\.js\?v=[^"]*media-pt1"/);
});

test('unified Nature and landscape section uses the PT profile and restores Norwegian on language changes',async()=>{
 const {JSDOM}=await import('jsdom');
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const id='criciuma_rio_criciuma';
 const payload=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8'));
 const dom=new JSDOM(`<!doctype html><html><head></head><body><div id="placeCard" class="is-open" aria-hidden="false" data-current-place-id="${id}"><section data-hg-place-sheet-shell="1" data-place-id="${id}"></section></div></body></html>`,{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=dom.window;let locale='pt';
 w.PLACES=[payload.place];w.HGPlaceOpen={getPlace:()=>payload.place,get:()=>payload};
 w.HG_I18N={getLang:()=>locale,localizePlace:p=>localizePlaceDetails(p,locale,pack)};
 try{
  w.eval(readFileSync(new URL('../dist/web/place-unified-surface.js',import.meta.url),'utf8'));
  const slot=w.HGPlaceSheetSections.special.adopt(id);assert(slot);
  const summary=()=>slot.querySelector('.hg-place-nature-summary')?.textContent;
  const pt=localizePlaceDetails(payload.place,'pt',pack).nature_profile.summary;
  assert.equal(summary(),pt);
  locale='nb';w.dispatchEvent(new w.Event('hg:langchange'));assert.equal(summary(),payload.place.nature_profile.summary);
  locale='pt';w.dispatchEvent(new w.Event('hg:langchange'));assert.equal(summary(),pt);
  assert.equal(slot.querySelector('[data-hg-place-sheet-special-owner="sport-training"]'),null,'digital nature must not activate sports training');
 }finally{w.close()}
});


test('Rio sampling-method preview resolves to exact five-point original in both display languages', async () => {
 const crypto = await import('node:crypto');
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const place=JSON.parse(readFileSync(new URL('../data/runtime/place-open/criciuma_rio_criciuma.json',import.meta.url),'utf8')).place;
 const item=place.externalLinks.find(x=>x.type==='illustration_source'&&x.label.startsWith('Prinsippskisse'));
 assert.ok(item);
 assert.equal(item.previewImage,'bilder/steder/criciuma/rio_criciuma_proveramme_v2.webp');
 assert.equal(item.url,'https://static.even3.com/anais/408173.pdf?v=638976074905000952#page=2');
 assert.equal(crypto.createHash('sha256').update(readFileSync(new URL('../'+item.previewImage,import.meta.url))).digest('hex'),item.assetSha256);
 const svg=readFileSync(new URL('../bilder/illustrasjoner/places/rio_criciuma_proveramme_v2.svg',import.meta.url),'utf8');
 assert.equal((svg.match(/<circle\s/g)||[]).length,5);
 assert.match(item.previewAlt,/Fem prøvesteder/);
 const view=localizePlaceDetails(place,'pt',pack);
 const translated=view.externalLinks.find(x=>x.previewImage===item.previewImage);
 assert.match(translated.previewAlt,/Cinco pontos de amostragem/);
 assert.equal(translated.assetSha256,item.assetSha256);
 assert.equal(translated.url,item.url);
 assert.equal(place.physicalVisitDisabled,true);
 assert.equal(view.physicalVisitDisabled,true);
});

test('MuZoo Parque das Nações distinguishes dated visit counts and future exhibition, with localized sources and unchanged visit lock',async()=>{
 const {localizePlaceDetails}=await load();
 const id='criciuma_museu_zoologia_parque_das_nacoes';
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const locale=JSON.parse(readFileSync(new URL('../data/i18n/content/places/pt.json',import.meta.url),'utf8'))[id];
 const place=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8')).place;
 const view=localizePlaceDetails(place,'pt',pack);
 assert.match(place.popupDesc,/26 000 besøk/);
 assert.match(place.popupDesc,/over 30 000 besøk/);
 assert.match(place.popupDesc,/åpningen kunne vente til 2027/);
 assert.match(locale.popupDesc,/26 mil visitas/);
 assert.match(locale.popupDesc,/mais de 30 mil visitas/);
 assert.match(locale.popupDesc,/inauguração poderia ficar para 2027/);
 const url='https://engeplus.com.br/noticia/museu-de-zoologia-do-parque-das-nacoes-completa-um-ano-de-funcionamento-em-crici-224743';
 const oldLink=place.externalLinks.find(x=>x.url===url);
 assert.equal(oldLink?.label,'Engeplus: besøkstall og museumskoordinatorens intervju, desember 2025');
 assert.deepEqual(view.externalLinks.find(x=>x.url===url),{...oldLink,label:'Engeplus: números de visitantes e entrevista com a coordenadora do museu, dezembro de 2025'});
 assert.equal(place.physicalVisitDisabled,true);
 assert.equal(view.physicalVisitDisabled,true);
 assert.equal(Object.keys(pack.entries).length,43);
 assert.deepEqual(localizePlaceDetails(view,'nb',null),place);
});

test('Criciúma coal memory histories include attributed education, preservation and dated visitor evidence in both languages',async()=>{
 const {localizePlaceDetails}=await load();
 const pack=JSON.parse(readFileSync(new URL('../data/i18n/content/place-details/pt.json',import.meta.url),'utf8'));
 const locale=JSON.parse(readFileSync(new URL('../data/i18n/content/places/pt.json',import.meta.url),'utf8'));
 const cases=[
  ['criciuma_mina_octavio_fontana',/19 800 besøk/,/19,8 mil visitas/,'https://engeplus.com.br/noticia/mina-de-visitacao-octavio-fontana-registra-quase-20-mil-visitantes-em-2026','Engeplus: besøkstall til 15. desember 2026','Engeplus: números de visitas até 15 de dezembro de 2026'],
  ['criciuma_caixa_de_embarque',/mer enn 35 grupper/,/mais de 35 conjuntos/,'https://rhhj.anpuh.org/RHHJ/article/download/746/387/2776#page=4','Cardoso og Coelho: kullminner og kulturvern, s. 105–106','Cardoso e Coelho: memórias do carvão e patrimônio, p. 105–106'],
  ['criciuma_cedoc_unesc',/åttende og niende skoletrinn/,/8º e 9º anos/,'https://rhhj.anpuh.org/RHHJ/article/download/746/387/2776#page=9','Cardoso og Coelho: CEDOCs verksteder fra 2016, s. 110–113','Cardoso e Coelho: oficinas do CEDOC de 2016, p. 110–113']
 ];
 for (const [id,nb,pt,url,nbLabel,ptLabel] of cases){
  const place=JSON.parse(readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8')).place;
  assert.match(place.popupDesc,nb,id);
  assert.match(locale[id].popupDesc,pt,id);
  const oldLink=place.externalLinks.find(x=>x.url===url);
  assert.equal(oldLink?.label,nbLabel,id);
  const view=localizePlaceDetails(place,'pt',pack);
  assert.deepEqual(view.externalLinks.find(x=>x.url===url),{...oldLink,label:ptLabel});
  assert.equal(place.physicalVisitDisabled,true);
  assert.equal(view.physicalVisitDisabled,true);
  assert.deepEqual(localizePlaceDetails(view,'nb',null),place);
 }
 assert.equal(Object.keys(pack.entries).length,43);
});
