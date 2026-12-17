import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const json=path=>JSON.parse(read(path));
const dataPath='data/education/psyko_academic_reference_v1.json';
const registryPath='data/fagverk/fagverk_registry.json';
function node(tag){return {tag,children:[],textContent:'',append(...x){this.children.push(...x)},appendChild(x){this.children.push(x)},prepend(x){this.children.unshift(x)},replaceChildren(){this.children=[]},setAttribute(){}}}
async function render(search,override={}){
 const root=node('article'),requests=[];let init;
 vm.runInNewContext(read('js/education-psyko-reference.js'),{window:{location:{search}},URLSearchParams,
 document:{readyState:'loading',querySelector:()=>root,createElement:node,addEventListener(t,f){init=f}},
 fetch:async path=>{requests.push(path);return {ok:true,json:async()=>Object.hasOwn(override,path)?override[path]:json(path)}},
 localStorage:{getItem(){throw Error('private storage read')},setItem(){throw Error('private storage write')}}});
 if(init)await init();return {root,requests,host:root.children[0]};
}
test('six canonical chapters link locally, with no private data or external launch',async()=>{
 const h=await render('?subject=psykologi&psykoReference=1');
 assert.deepEqual(h.requests,[dataPath,registryPath]);
 assert.equal(h.host.children[4].children.length,6);
 assert.match(h.host.children[2].textContent,/35 moduler · 6 kapitteltester · 12 fordypninger · 520/);
 for(const card of h.host.children[4].children)assert.match(card.children[2].href,/^fagverk\.html\?subject=psykologi&chapter=/);
 const ordinary=await render('?subject=psykologi');assert.equal(ordinary.requests.length,0);
});
test('every privacy or activation policy violation fails closed',async()=>{
 const original=json(dataPath);
 for(const key of Object.keys(original.policy)){
  const h=await render('?subject=psykologi&psykoReference=1',{[dataPath]:{...original,policy:{...original.policy,[key]:true}}});
  assert.equal(h.host.children[4].children.length,0);
  assert.match(h.host.children[2].textContent,/kunne ikke lastes/);
 }
});
