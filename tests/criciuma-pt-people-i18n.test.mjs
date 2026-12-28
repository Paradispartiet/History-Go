import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
const root='';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const pack=read('data/i18n/content/people/pt.json');
const persons=read(root+'data/people/by/america/brazil/criciuma/people_criciuma.json');
const code=fs.readFileSync('js/i18n.js','utf8'),popupCode=fs.readFileSync('js/ui/person-popup-v2.js','utf8');
const copy=x=>JSON.parse(JSON.stringify(x));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function create(dictionary=pack){
 const d=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'}),w=d.window;
 w.fetch=async url=>{let p=String(url);try{return {ok:true,json:async()=>p==='data/i18n/content/people/pt.json'?dictionary:read(p)}}catch{return {ok:false,status:404}}};
 w.localStorage.setItem('hg_lang','nb');w.eval(code);await delay(30);await w.HG_I18N.setLang('pt');return d;
}
test('all 41 public profiles translate only reviewed fields; original identity, sources, portraits and other metadata remain unchanged',async()=>{
 const d=await create(),w=d.window;
 try{
  assert.equal(Object.keys(pack.entries).length,41);
  for(const p of persons){
   const e=pack.entries[p.id],before=JSON.stringify(p),view=w.HG_I18N.localizePerson(p);
   if(!e){assert.equal(view,p);continue;}
   assert.deepEqual(copy(view),{...p,...e.translation});
   assert.equal(JSON.stringify(p),before);
   const dynamic={...p,image:'new-provenance-portrait.webp',imageMeta:{license:'CC BY 4.0'}};
   const dynamicView=w.HG_I18N.localizePerson(dynamic);
   assert.deepEqual(copy(dynamicView),{...dynamic,...e.translation});
   for(const k of ['name','desc','placeId','category']){const stale={...p,[k]:p[k]+'!'};assert.equal(w.HG_I18N.localizePerson(stale),stale);}
   const wrongSources={...p,source_urls:[...p.source_urls,'https://example.invalid']};assert.equal(w.HG_I18N.localizePerson(wrongSources),wrongSources);
   const staleYear={...p,year:(p.year||0)+1};assert.equal(w.HG_I18N.localizePerson(staleYear),staleYear);
   const staleFields={...p,popupDesc:'New unreviewed biography'};assert.equal(w.HG_I18N.localizePerson(staleFields),staleFields);
  }
  await w.HG_I18N.setLang('nb');for(const p of persons)assert.equal(w.HG_I18N.localizePerson(p),p);
  await w.HG_I18N.setLang('pt');assert.notEqual(w.HG_I18N.localizePerson(persons[0]),persons[0]);
 }finally{d.window.close();}
});
test('unknown translation fields, missing or stale immutable work metadata and invalid strings fail closed',async()=>{
 const p=persons.find(x=>x.id==='yuri_peregrino_pizzetti');
 for(const mutate of [e=>e.translation.name='changed',e=>delete e.translation.desc,e=>e.translation.desc='',e=>e.translation.works[0].id='invented',e=>e.translation.works[1].year='2029',e=>e.translation.works[0].place='invented',e=>e.translation.education.push('extra'),e=>e.translation.works.push({id:'extra'}),e=>delete e.source.source_urls]){
  const pack2=copy(pack);mutate(pack2.entries[p.id]);const d=await create(pack2);
  try{assert.equal(d.window.HG_I18N.localizePerson(p),p);}finally{d.window.close();}
 }
});
test('real person popup uses Portuguese on open, preserves links and unchanged name; reconnecting in Norwegian displays original',async()=>{
 const d=await create(),w=d.window;
 try{
  w.showPersonPopup=()=>{};w.makePopup=(html)=>{w.document.body.innerHTML='<div class="hg-popup person-popup-v2">'+html+'</div>';};
  w.HGReads={recordPerson:()=>{}};w.HGStories={getByPerson:()=>[]};w.eval(popupCode);
  const person=persons.find(x=>x.id==='yuri_peregrino_pizzetti'),entry=pack.entries[person.id];
  for(const [lang,expected] of [['pt',entry.translation],['nb',person],['pt',entry.translation]]){
   await w.HG_I18N.setLang(lang);w.showPersonPopup(person);
   const article=w.document.querySelector('.hg-person-popup-v2');
   assert.equal(article.querySelector('h2').textContent,person.name);
   assert.equal(article.querySelector('.hg-person-about-section h3').textContent,lang==='pt'?'Sobre a pessoa':'Om personen');
   assert.equal(article.querySelector('.hg-person-works-section h3').textContent,lang==='pt'?'Obras e contribuições':'Verk og bidrag');
   assert.equal(article.querySelector('.hg-person-sources-section h3').textContent,lang==='pt'?'Fontes e leituras adicionais':'Kilder og videre lesning');
   assert.equal(article.querySelector('.hg-person-popup-eyebrow').textContent,lang==='pt'?'Arte':'Kunst');
   assert.ok(article.textContent.includes(lang==='pt'?'Temas':'Temaer'));
   assert.ok(article.textContent.includes(expected.desc));
   assert.ok(article.textContent.includes(expected.popupDesc));
   for(const v of expected.education)assert.ok(article.textContent.includes(v));
   for(const work of expected.works){ assert.ok(article.textContent.includes(work.title));assert.ok(article.textContent.includes(work.summary)); }
   for(const url of person.source_urls)assert.ok([...article.querySelectorAll('a')].some(a=>a.href===url));
  }
 }finally{d.window.close();}
});

test('original Tjuvholmen illustration disclosure remains explicit in both languages, and genuine photos are not relabelled',async()=>{
 const d=await create(),w=d.window;
 try{
  w.showPersonPopup=()=>{};w.makePopup=html=>{w.document.body.innerHTML='<div class="hg-popup person-popup-v2">'+html+'</div>';};
  w.HGReads={recordPerson:()=>{}};w.HGStories={getByPerson:()=>[]};w.eval(popupCode);
  const rows=read('data/runtime/place-open/tjuvholmen.json').people;
  const art=rows.filter(p=>p.imageMeta?.assetKind==='illustration');
  const photos=rows.filter(p=>p.imageMeta?.assetKind!=='illustration');
  assert.equal(art.length,3);assert.equal(photos.length,2);
  for(const [lang,label] of [['nb','Illustrasjon'],['pt','Ilustração'],['nb','Illustrasjon']]){
   await w.HG_I18N.setLang(lang);
   for(const person of art){
    const before=JSON.stringify(person);
    w.showPersonPopup(person);
    const disclosure=w.document.querySelector('.hg-person-portrait-kind');
    assert.equal(disclosure?.textContent,label,person.id);
    assert.equal(w.document.querySelector('.hg-person-hero-image').alt,'Illustrasjon av '+person.name);
    assert.equal(JSON.stringify(person),before);
   }
   for(const person of photos){
    w.showPersonPopup(person);
    assert.equal(w.document.querySelector('.hg-person-portrait-kind'),null,person.id);
    assert.equal(w.document.querySelector('.hg-person-hero-image').alt,person.name);
   }
  }
 }finally{d.window.close();}
});

test('MuZoo founder shows authentic source-reviewed editorial disclosure and bilingual profile in actual person popup',async()=>{
 const d=await create(),w=d.window;
 try{
  w.showPersonPopup=()=>{};w.makePopup=html=>{w.document.body.innerHTML='<div class="hg-popup person-popup-v2">'+html+'</div>';};
  w.HGReads={recordPerson:()=>{}};w.HGStories={getByPerson:()=>[]};w.eval(popupCode);
  const id='morgana_cirimbelli_gaidzinski';
  const person=read('data/runtime/place-open/criciuma_museu_zoologia_parque_das_nacoes.json').people.find(p=>p.id===id);
  for(const [lang,label] of [['nb','Illustrasjon'],['pt','Ilustração']]){
   await w.HG_I18N.setLang(lang);w.showPersonPopup(person);
   const article=w.document.querySelector('.hg-person-popup-v2'),img=article.querySelector('.hg-person-hero-image');
   assert.equal(article.querySelector('h2').textContent,person.name);
   assert.equal(article.querySelector('.hg-person-portrait-kind').textContent,label);
   assert.equal(img.getAttribute('src'),person.image);
   assert.equal(img.alt,'Illustrasjon av '+person.name);
   assert.ok(article.textContent.includes(lang==='pt'?pack.entries[id].translation.popupDesc:person.popupDesc));
   assert.ok([...article.querySelectorAll('a')].some(a=>a.href===person.imageMeta.licenseUrl));
   assert.ok(article.textContent.includes('History Go / OpenAI imagegen'));
  }
 }finally{d.window.close();}
});

test('person relation display is bound to exact canonical source, preserves type and identity, and fails closed on stale data',async()=>{
 const d=await create(),w=d.window;
 try{
  const rows=read('data/relations/america/brazil/criciuma/relations_criciuma.json').filter(r=>r.personId==='morgana_cirimbelli_gaidzinski');
  for(const row of rows){
   const original=JSON.stringify(row);
   assert.deepEqual(copy(w.HG_I18N.personRelationDisplay(row)),pack.relations[row.id].translation);
   for(const k of ['why','type','placeId','personId','source','cityId'])assert.equal(w.HG_I18N.personRelationDisplay({...row,[k]:row[k]+'!'}),null);
   assert.equal(JSON.stringify(row),original);
  }
  await w.HG_I18N.setLang('nb');
  assert.equal(w.HG_I18N.personRelationDisplay(rows[0]),null);
 }finally{d.window.close();}
});
