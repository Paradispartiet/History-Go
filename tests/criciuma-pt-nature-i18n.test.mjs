import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const dict=read('data/i18n/content/nature/pt.json');
const code=fs.readFileSync('js/i18n.js','utf8'), modal=fs.readFileSync('js/ui/nature-card.js','utf8');
const copy=x=>JSON.parse(JSON.stringify(x));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const rows=Object.entries(dict.entries).map(([id,e])=>({id,...e}));
async function create(pack=dict) {
 const d=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'}),w=d.window;
 w.fetch=async url=>{let p=String(url);try{return {ok:true,json:async()=>p==='data/i18n/content/nature/pt.json'?pack:read(p)}}catch{return {ok:false,status:404}}};
 w.localStorage.setItem('hg_lang','nb');w.eval(code);await delay(30);await w.HG_I18N.setLang('pt');return d;
}
test('all 19 reviewed species references use only reviewed description and alt, preserving scientific names and occurrence/portrait evidence',async()=>{
 const d=await create(),w=d.window;
 try {
  assert.equal(rows.length,19);
  for (const {id,placeId,kind,source,translation} of rows) {
   const canonical=read('data/runtime/place-open/'+placeId+'.json')[kind].find(x=>x.id===id);
   assert.deepEqual(canonical,source);const before=JSON.stringify(canonical);
   const local=w.HG_I18N.localizeNature(canonical);
   assert.deepEqual(copy(local),{...canonical,...translation});
   assert.equal(JSON.stringify(canonical),before);
   const normalized={...canonical,_kind:kind,name:canonical.title,desc:canonical.desc||canonical.description};
   const key=canonical.desc?'desc':'description';
   assert.deepEqual(copy(w.HG_I18N.localizeNature(normalized)),{...normalized,...translation,desc:translation[key]});
   for(const bad of [{...canonical,latin:'Other species'},{...canonical,image:'other.webp'},{...canonical,source_urls:['https://example.invalid']},{...canonical,[key]:canonical[key]+'!'},{...normalized,desc:'stale alias'},{...normalized,_kind:kind==='flora'?'fauna':'flora'},{...canonical,imageMeta:{...canonical.imageMeta,license:'new-license'}}])assert.equal(w.HG_I18N.localizeNature(bad),bad);
  }
  await w.HG_I18N.setLang('nb');for(const {source} of rows)assert.equal(w.HG_I18N.localizeNature(source),source);
 }finally{d.window.close()}
});
test('translation that adds metadata or loses numeric evidence fails closed',async()=>{
 const entry=rows.find(x=>x.id==='emne_flora_vriesea_gigantea');
 for(const mutate of [e=>e.translation.title='Wrong name', e=>e.translation.description=e.translation.description.replace('22','21'),e=>e.translation.imageAlt='',e=>e.source.occurrenceEvidence.hostTreesWithOccurrence=44,e=>delete e.source.imageMeta]){
  const pack=copy(dict);mutate(pack.entries[entry.id]);const d=await create(pack);
  try{assert.equal(d.window.HG_I18N.localizeNature(entry.source),entry.source);}finally{d.window.close()}
 }
});
test('canonical nature modal exposes documented historic text and translated alt with evidence-safe linked-place heading, without altering unlock state',async()=>{
 const d=await create(),w=d.window;
 try{
  w.resolveNatureImage=x=>x.image;w.isNatureUnlocked=()=>false;w.getNaturePlaces=async()=>[];w.eval(modal);
  for(const lang of ['pt','nb','pt']){
   await w.HG_I18N.setLang(lang);
   for(const {source,kind,translation} of rows){
    const shown=lang==='pt'?{...source,...translation}:source;w.openNatureCard({...source,_kind:kind});await delay(0);
    const card=w.document.querySelector('#natureCard');
    assert.equal(card.getAttribute('aria-hidden'),'false');
    assert.equal(card.querySelector('.nature-card-title').textContent,source.title);
    assert.equal(card.querySelector('.nature-card-latin').textContent,source.latin);
    assert.equal(card.querySelector('.nature-card-image').getAttribute('alt'),shown.imageAlt);
    assert.equal(card.querySelector('[data-nature-documented-description]').textContent,shown.desc||shown.description);
    for(const url of source.source_urls)assert.ok([...card.querySelectorAll('[data-nature-documented-sources] a')].some(a=>a.href===new URL(url).href));
    assert.equal(card.querySelector('[data-places-slot] h3').textContent,lang==='pt'?'Lugares relacionados à documentação':'Steder knyttet til dokumentasjonen');
    assert.ok(card.querySelector('.nature-card-unlocked-hint').classList.contains('is-locked'));
    w.closeNatureCard();
   }
  }
 }finally{d.window.close()}
});

test('canonical image resolver uses the documented local source image, never a guessed legacy PNG',async()=>{
 const d=await create(),w=d.window;
 try{
  w.eval(fs.readFileSync('js/ui/lists.js','utf8'));
  for(const {source,kind} of rows) {
   assert.equal(w.resolveNatureImage(source,kind),source.image);
   const view=w.HG_I18N.localizeNature(source);
   assert.equal(w.resolveNatureImage(view,kind),source.image);
  }
  assert.equal(w.resolveNatureImage({id:'legacy_species'},'flora'),'bilder/natur/flora/legacy_species.PNG');
 }finally{d.window.close()}
});

test('documented species retain their actual linked place as textual evidence even without unlock-map targets',async()=>{
 const d=await create(),w=d.window;
 try {
  const e=rows[0],payload=read('data/runtime/place-open/'+e.placeId+'.json');
  w.document.body.innerHTML='<div id="placeCard" data-current-place-id="'+e.placeId+'"></div>';
  w.HGPlaceOpen={get:id=>id===e.placeId?payload:null};w.resolveNatureImage=x=>x.image;
  w.isNatureUnlocked=()=>false;w.getNaturePlaces=async()=>[];
  w.eval(modal);w.openNatureCard({...e.source,_kind:e.kind});await delay(0);
  const slot=w.document.querySelector('#natureCard [data-places-slot]');
  assert.ok(slot.textContent.includes(payload.place.name),'canonical linked place must be shown');
  assert.equal(slot.querySelectorAll('button,a').length,0,'documentary label is not a GPS/visit route');
  assert.equal(w.document.querySelector('#natureCard .nature-card-inner').dataset.documentedScope,'1');
 }finally{d.window.close()}
});

test('native visual collection rounds render exact reviewed PT nature copy and alt without altering canonical source; NB and stale source remain original',async()=>{
 const d=await create(),w=d.window;
 try{
  const id='criciuma_museu_zoologia_parque_das_nacoes';
  const payload=read('data/runtime/place-open/'+id+'.json'),p=payload.place;
  w.document.body.innerHTML='<div id="placeCard" data-current-place-id="'+id+'"><div class="pc-body"><div class="pc-title-row"><h2 id="pcTitle"></h2></div><div class="pc-icons-quad"><div id="pcPeopleIcon" class="pc-round" hidden></div><div id="pcBadgesIcon" class="pc-round" hidden></div></div><div id="pcPeopleList"></div><div id="pcBadgesList"></div><div id="pcBrandsList"></div><div id="pcWorksList"></div><div id="pcCivicationStoreList"></div></div></div><button id="pcQuiz">Ta quiz</button>';
  w.PLACES=[p];w.openPlaceCard=()=>{};
  let source=payload.flora;
  w.HGNaturePlaceMap={getForPlace:async()=>({floraItems:source,faunaItems:payload.fauna})};
  w.eval(fs.readFileSync('js/ui/place-rounds-visual-collections.js','utf8'));
  const snapshot=JSON.stringify(payload);
  for(const lang of ['pt','nb','pt']){
   await w.HG_I18N.setLang(lang);await w.HGPlaceCardCollections.apply(p);
   for(const kind of ['flora','fauna'])for(const row of payload[kind]){
    const view=lang==='pt'?w.HG_I18N.localizeNature(row):row;
    const el=w.document.querySelector('[data-visual-round-item="'+row.id+'"]');
    assert.ok(el,row.id);assert.equal(el.querySelector('.pc-person-desc').textContent,view.desc||view.description);
    assert.equal(el.querySelector('img').getAttribute('alt'),view.imageAlt);
   }
   assert.equal(JSON.stringify(payload),snapshot);
  }
  source=[{...payload.flora[0],description:payload.flora[0].description+' !'},...payload.flora.slice(1)];
  await w.HGPlaceCardCollections.apply(p);
  assert.equal(w.document.querySelector('[data-visual-round-item="'+source[0].id+'"] .pc-person-desc').textContent,source[0].description);
 }finally{d.window.close();}
});
