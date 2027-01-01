import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import path from 'node:path';import fs from 'node:fs';import vm from 'node:vm';import crypto from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const j=p=>JSON.parse(fs.readFileSync(path.join(root,p))),source=fs.readFileSync(path.join(root,'js/ui/nature-explorer.js'),'utf8'),map=j('data/natur/nature_unlock_map.json'),manifest=j('data/runtime/nature-all.json');
const checks=[];const check=(v,t)=>{assert.ok(v,t);checks.push(t)};
const runtimeCandidate=manifest.groups.fauna.flatMap(p=>j(p)).flatMap(x=>x.kind==='emne_pack'?x.items:[x]);const byId=new Map(runtimeCandidate.map(x=>[x.id,x]));check(runtimeCandidate.length===byId.size,'no repeated fauna IDs');
const candidate=byId.get('emne_fauna_sommerfugl_kjempebladmaler');check(candidate&&candidate.latin==='Geometra papilionaria'&&candidate.taxonomy.artskart_taxon_id===30195&&!Object.hasOwn(candidate,'quiz_ids')&&!Object.hasOwn(candidate,'place_ids'),'source-only taxon identity without fabricated route');
const mapped=new Set(Object.values(map).flatMap(x=>x.fauna||[]));
const makeNode=(tag='div')=>{const n={tagName:tag.toUpperCase(),children:[],className:'',attrs:{},events:{},hidden:false,value:'',_text:'',setAttribute(k,v){this.attrs[k]=v},appendChild(x){this.children.push(x);return x},append(...a){for(const x of a)this.appendChild(x)},replaceChildren(...a){this.children=[...a];this._text=''},addEventListener(k,f){this.events[k]=f},set textContent(x){this._text=String(x);this.children=[]},get textContent(){return this._text+this.children.map(x=>x.textContent||'').join('')},get firstChild(){return this.children[0]},showModal(){this.open=true},close(){this.open=false}};n.classList={add(k){if(!n.className.split(' ').includes(k))n.className+=' '+k},toggle(k,on){if(on)this.add(k);else n.className=n.className.split(' ').filter(x=>x!==k).join(' ')}};if(tag==='fragment'){n.fragment=true};const orig=n.appendChild.bind(n);n.appendChild=x=>{if(x.fragment){for(const y of x.children)orig(y);return x}return orig(x)};n.replaceChildren=(...xs)=>{n.children=[];n._text='';for(const x of xs)n.appendChild(x)};return n};
const find=(n,c)=>{if((n.className||'').split(' ').includes(c))return n;for(const x of n.children||[]){const a=find(x,c);if(a)return a}return null};
async function run(code,{kind='fauna',rows=runtimeCandidate,linkMap=map,bad=null,collected=[]}={}){
 let writes=0,fetches=[],warns=0;
 const ids=Object.fromEntries(['natureGrid','natureStats','natureCount','natureSearch','natureMessage','natureMore','natureDialog','natureDetails','natureClose','natureMenuToggle','natureMenu'].map(k=>[k,makeNode(k==='natureDialog'?'dialog':'div')]));
 const filters=['all','illustrated','collected'].map(k=>{const n=makeNode('button');n.dataset={filter:k};return n});const localStorage={getItem(k){assert.equal(k,'hg_nature_unlocks_v2');return JSON.stringify({collected:{[kind]:collected}})},setItem(){writes++;throw Error('unexpected write')}};
 const document={body:{dataset:{natureKind:kind}},createElement:makeNode,createDocumentFragment:()=>makeNode('fragment'),getElementById:k=>ids[k],querySelectorAll:()=>filters,addEventListener(){}};const window={addEventListener(){},HG_NATURE_FAUNA_APPROVED:{get:id=>id===candidate.id?{src:'candidate.webp'}:null,has:id=>id===candidate.id}};
 const fetch=async p=>{fetches.push(p);if(p==='data/natur/nature_unlock_map.json'){if(bad==='network')throw Error('offline');if(bad==='http')return {ok:false};return {ok:true,json:async()=>bad==='malformed'?{route:{fauna:'wrong'}}:linkMap}};if(p==='data/runtime/nature-all.json')return {ok:true,json:async()=>({groups:{[kind]:['data/runtime/nature-all/fixture.json']}})};return {ok:true,json:async()=>rows}};
 vm.runInNewContext(code,{document,window,localStorage,fetch,console:{warn(){warns++}},Set,Map});for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));
 function search(q){ids.natureSearch.value=q;ids.natureSearch.events.input();return ids.natureGrid.children}
 function pick(id){const title=rows.find(x=>x.id===id)?.taxonomy?.norsk_navn||rows.find(x=>x.id===id)?.title;return search(rows.find(x=>x.id===id).latin||title).find(x=>find(x,'ne-card-title')?.textContent===title)}
 return {ids,search,pick,filters,fetches,get writes(){return writes},get warns(){return warns}};
}
const h=await run(source);check(h.ids.natureStats.textContent.startsWith(runtimeCandidate.length+' oppføringer'),'exact canonical fauna entries loaded');
const ge=h.pick(candidate.id);check(find(ge,'ne-status').textContent==='Ingen samlequiz knyttet ennå','Geometra explicit unlinked label');check(ge.attrs['aria-label'].includes('ingen samlequiz knyttet ennå'),'accessible unlinked status');ge.events.click();check(find(h.ids.natureDetails,'ne-detail-status').textContent==='Ingen samlequiz knyttet ennå','detail reports same status');
check(h.ids.natureDetails.textContent.includes('Vingespenn 44–50 mm.'),'wingspan rendered');check(h.ids.natureDetails.textContent.includes('Økologisk rolle'),'ecological section rendered');
check(h.fetches.includes('data/natur/nature_unlock_map.json'),'reads current authoritative mapping');
check(h.writes===0,'atlas never writes collection');
const bee='emne_fauna_honningbie',other='emne_fauna_sommerfugl_svalestjert';
check(find(h.pick(bee),'ne-status').textContent==='Samlequiz knyttet','real mapped species is identified accurately');
check(find(h.pick(other),'ne-status').textContent==='Ingen samlequiz knyttet ennå','orphan quiz_ids alone cannot promise collection');
const held=await run(source,{collected:[candidate.id,bee]});check(find(held.pick(candidate.id),'ne-status').textContent==='✓ Samlet','existing stored collection preserved even if map no longer contains ID');held.pick(candidate.id).events.click();check(find(held.ids.natureDetails,'ne-detail-status').textContent==='✓ Samlet gjennom quiz','collected detail preserved');held.ids.natureSearch.value='';held.filters[2].events.click();check(held.ids.natureGrid.children.length===2,'mine samlede filter preserves selected rows');
for(const bad of ['network','http','malformed']){const a=await run(source,{bad});check(find(a.pick(candidate.id),'ne-status').textContent==='Samlequizstatus ukjent','map '+bad+' fails closed without hiding atlas');check(a.warns>0,'map '+bad+' logged');check(a.writes===0,'no writes '+bad)}
const empty=await run(source,{linkMap:{}});check(find(empty.pick(candidate.id),'ne-status').textContent==='Ingen samlequiz knyttet ennå','valid empty map is distinct from unavailable');
const flora=await run(source,{kind:'flora',rows:[{id:'flora_test',title:'Testblomst',latin:'test'}]});
check(find(flora.pick('flora_test'),'ne-status').textContent==='Ikke samlet','Flora unchanged');
check(!flora.fetches.includes('data/natur/nature_unlock_map.json'),'Flora no new map fetch');
check(flora.pick('flora_test').attrs['aria-label']==='Testblomst, ikke samlet','Flora aria unchanged');
flora.pick('flora_test').events.click();check(find(flora.ids.natureDetails,'ne-detail-status').textContent==='Ikke samlet ennå','Flora detail unchanged');
console.log('Fauna collection status',checks.length,'checks PASS');
