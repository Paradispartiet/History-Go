import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const json=path=>JSON.parse(read(path));
const source=read('js/education-student-profile.js');
const contractPath='data/education/education_assessment_contract_v1.json';
const manifestPath='data/quiz/manifest.json';
const contract=json(contractPath);
const manifest=json(manifestPath);
const owner='account-a';
const records=contract.assessment.packages.flatMap(row=>[4,2].map(correctCount=>({
  ownerId:owner,categoryId:row.institutionId,subjectId:row.subjectId,
  setId:row.sets[0].id,questionIds:row.sets[0].questionIds,correctCount
})));
const events=[...records,{...records[0],ownerId:'account-b'},
  {...records[0],questionIds:['obsolete']},{...records[0],categoryId:'by'}];
function node(tag) {
  return {tag,children:[],hidden:true,textContent:'',
    append(...x){this.children.push(...x)},appendChild(x){this.children.push(x)},
    replaceChildren(){this.children=[]},setAttribute(){}};
}
async function render(search, options={}) {
  const host=node('section'), handlers={}, requested=[];
  let init;
  const document={readyState:'loading',createElement:node,getElementById:()=>host,
    addEventListener(t,f){init=f}};
  const window={location:{search},
    HGLearningLog:{verifyStudyOwner:async()=>options.unverified?null:owner,
      getStudyPracticeHistory:async()=>events},
    addEventListener(t,f){handlers[t]=f}};
  vm.runInNewContext(source,{window,document,URLSearchParams,
    fetch:async path=>{requested.push(path);return {ok:true,json:async()=>
      Object.hasOwn(options.overrides||{},path)?options.overrides[path]:json(path)}} ,
    localStorage:{getItem(){throw Error('direct storage read')},setItem(){throw Error('direct storage write')}}
  });
  if(init)await init();
  return {host,handlers,requested,status:host.children[2],grid:host.children[4],history:host.children[6]};
}
test('student profile aggregates verified attempts across all institutions, without counting repeats as new pathways',async()=>{
  const x=await render('?education=1');
  assert.equal(x.grid.children.length,19);
  assert.equal(x.status.textContent,'5 av 62 fagforløp øvd · 5 faktadeler bestått · 10 lagrede forsøk');
  assert.equal(x.history.children.length,10);
  assert.equal(x.grid.children.filter(c=>c.children[1].textContent.includes('Ingen felles')).length,14);
  assert.equal(x.grid.children.filter(c=>c.children[2].href.includes('educationPractice')).length,5);
  const science=x.grid.children.find(c=>c.children[2].href.includes('subject=vitenskap'));
  assert.match(science.children[1].textContent,/^1\/12/);
  x.handlers.storage({key:'aha_profile_id'});
  assert.equal(x.grid.children.length,0);
  assert.equal(x.history.children.length,0);
});
test('unverified account displays catalog only, ordinary learning mode stays unchanged',async()=>{
  const x=await render('?education=1',{unverified:true});
  assert.match(x.status.textContent,/^Kontohistorikk utilgjengelig/);
  assert.equal(x.grid.children.length,19);
  assert.equal(x.history.children.length,1);
  assert.doesNotMatch(x.history.children[0].textContent,/\/5/);
  const normal=await render('');
  assert.equal(normal.requested.length,0);
  assert.equal(normal.host.hidden,true);
});
test('invalid certification state or stale manifest fails closed',async()=>{
  const invalid=await render('?education=1',{overrides:{[contractPath]:{...contract,activation:'active'}}});
  assert.equal(invalid.grid.children.length,0);
  assert.match(invalid.status.textContent,/kunne ikke lastes/);
  const stale=await render('?education=1',{overrides:{[manifestPath]:{...manifest,subjectPackages:[]}}});
  assert.equal(stale.grid.children.length,0);
});
