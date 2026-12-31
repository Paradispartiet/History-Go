import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code=fs.readFileSync('js/ui/place-card.js','utf8');
const mainBlock=code.slice(code.indexOf('  const allPeopleRows = [...popupPersons];'),code.indexOf('  const relationTextHtml = renderRelationCards();'));
assert.ok(mainBlock.includes('const peopleHtml ='));
const payload=JSON.parse(fs.readFileSync('data/runtime/place-open/grini_fangeleir.json','utf8'));
const people=payload.people.filter(p=>['einar_gerhardsen','frode_rinnan'].includes(p.id));
const byId=Object.fromEntries(people.map(p=>[p.id,p]));
const relation=(person,why)=>({id:'rel_'+person+'_grini',type:'fangenskap',place:'grini_fangeleir',person,why,label:'Fangenskap',source:'https://example.invalid/fixture',ui:{contextualTeaser:true}});
const egen=relation('einar_gerhardsen','Satt på Grini fra 1944 til frigjøringen i 1945.');
const frode=relation('frode_rinnan','Arkitekt som var fange på Grini i 1941–42 og på nytt i 1943.');
function render(placeId,rows,relations,localizeRelation=()=>null){
  return vm.runInNewContext(mainBlock+'\npeopleHtml',{
    placeId,popupPersons:rows,curatedPlaceRels:relations,
    window:{HG_I18N:{localizePerson:p=>p,personRelationDisplay:localizeRelation}},
    escapePlaceCardHTML:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  });
}
test('reviewed person-place edge supplies context rather than primary-place biography and year',()=>{
  const html=render('grini_fangeleir',people,[egen,frode]);
  assert.ok(html.includes(egen.why));
  assert.ok(html.includes(frode.why));
  assert.ok(!html.includes(byId.einar_gerhardsen.desc));
  assert.ok(!html.includes(byId.frode_rinnan.desc));
  assert.ok(!html.includes('pc-person-year'));
  for(const p of people){
    assert.ok(html.includes('data-person="'+p.id+'"'));
    assert.ok(html.includes(p.image));
  }
});
test('localized exact relevant relation is used while person identity is untouched',()=>{
 const text='Foi preso em Grini entre 1944 e 1945.';
 const html=render('grini_fangeleir',[byId.einar_gerhardsen],[egen],r=>r.id===egen.id?{why:text,typeLabel:'Prisão'}:null);
 assert.ok(html.includes(text));
 assert.ok(html.includes('data-person="einar_gerhardsen"'));
 assert.ok(!html.includes('1958'));
});
test('no opt-in, wrong place/person, duplicate, missing source and migrated relation preserve canonical biography and year',()=>{
 const p=byId.einar_gerhardsen;
 for(const rows of [[{...egen,ui:{}}],[{...egen,place:'hoyblokka'}],[frode],[egen,{...egen,id:'second'}],[{...egen,source:''}],[{...egen,id:'mig_einar'}]]){
  const html=render('grini_fangeleir',[p],rows);
  assert.ok(html.includes(p.desc));
  assert.ok(html.includes('pc-person-year">'+p.year+'<'));
  assert.ok(!html.includes(egen.why));
 }
 const html=render('hoyblokka',[p],[egen]);
 assert.ok(html.includes(p.desc)&&html.includes('pc-person-year">1958<'));
});

test('canonical runtime carries exactly the two opted-in sourced edges and Portuguese snapshot matches',()=>{
 const canonical=JSON.parse(fs.readFileSync('data/relations.json','utf8'));
 const pack=JSON.parse(fs.readFileSync('data/i18n/content/people/pt.json','utf8'));
 const rows=canonical.filter(r=>r.place==='grini_fangeleir'&&r.ui?.contextualTeaser===true);
 assert.equal(rows.length,2,'only two reviewed relationships may opt in for this pilot');
 assert.deepEqual(rows.map(r=>r.person).sort(),['einar_gerhardsen','frode_rinnan']);
 for(const r of rows){
   assert.equal(r.place,'grini_fangeleir');
   assert.equal(payload.people.some(p=>p.id===r.person&&p.places.includes(r.place)),true);
   assert.deepEqual(payload.relations.find(x=>x.id===r.id),r);
   assert.deepEqual(pack.relations[r.id].source,r);
 }
 const html=render('grini_fangeleir',people,payload.relations);
 assert.ok(rows.every(r=>html.includes(r.why)));
 assert.ok(!html.includes('pc-person-year'));
});
test('Portuguese renderer consumes actual snapshot-bound localization and rejects stale edge',async()=>{
 const {JSDOM}=await import('jsdom');
 const d=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=d.window;
 w.fetch=async url=>{try{const p=String(url);return {ok:true,json:async()=>JSON.parse(fs.readFileSync(p,'utf8'))}}catch{return {ok:false,status:404}}};
 try{
  w.localStorage.setItem('hg_lang','nb');
  w.eval(fs.readFileSync('js/i18n.js','utf8'));
  await new Promise(resolve=>setTimeout(resolve,30));
  await w.HG_I18N.setLang('pt');
  const pack=JSON.parse(fs.readFileSync('data/i18n/content/people/pt.json','utf8'));
  for(const r of payload.relations.filter(x=>x.ui?.contextualTeaser===true)){
    const t=w.HG_I18N.personRelationDisplay(r);
    assert.equal(t?.why,pack.relations[r.id].translation.why);
    assert.equal(w.HG_I18N.personRelationDisplay({...r,why:r.why+'!'}),null);
    const html=render('grini_fangeleir',people,payload.relations,r=>w.HG_I18N.personRelationDisplay(r));
    assert.ok(html.includes(t.why));
  }
 }finally{d.window.close()}
});
test('source-linked contextual relation card omits unrelated primary-role metadata, preserves source and click identity',async()=>{
 const {JSDOM}=await import('jsdom');
 const d=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'https://history-go.test/',runScripts:'outside-only'});
 const w=d.window;
 w.fetch=async()=>({ok:true,json:async()=>JSON.parse(fs.readFileSync('data/fagverk/fagverk_registry.json','utf8'))});
 w.PEOPLE=people;
 try {
  w.eval(fs.readFileSync('js/ui/place-learning-surface.js','utf8'));
  const r=payload.relations.find(x=>x.person==='frode_rinnan');
  const actual=w.HGPlaceLearningSurface.renderRelationCard(r);
  assert.ok(actual.includes(r.why));
  assert.ok(actual.includes(r.source));
  assert.ok(actual.includes('data-person="frode_rinnan"'));
  assert.ok(!actual.includes(byId.frode_rinnan.role),'A place-bound relation must not show another place’s primary-role metadata');
  const ordinary=w.HGPlaceLearningSurface.renderRelationCard({...r,ui:{}});
  assert.ok(ordinary.includes(byId.frode_rinnan.role),'Existing non-opt-in relation cards must retain primary-role metadata');
 } finally {d.window.close();}
});
