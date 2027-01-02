const assert=require('node:assert/strict'), fs=require('fs'), vm=require('vm'), path=require('path');
const dir=path.resolve(__dirname,'..'), cache=dir;
let phase='morning', mapMode=false, loads=0, figureCalls=0, waiter, figureWaiters=[], frames=[], events={};
class Node {
 constructor(c=''){this.className=c;this.children=[];this.attrs={};this.style={};this.hidden=false;this.classList={contains:k=>this.className.split(' ').includes(k),add:k=>{if(!this.classList.contains(k))this.className+=' '+k},remove:k=>this.className=this.className.split(' ').filter(x=>x!==k).join(' ')}}
 set innerHTML(x){this.children=[];this._html=x} get innerHTML(){return this._html}
 setAttribute(k,v){this.attrs[k]=v} getAttribute(k){return this.attrs[k]} removeAttribute(k){delete this.attrs[k]}
 appendChild(x){this.children.push(x)} addEventListener(){}
 querySelectorAll(s){return this.children.filter(x=>s.split(',').some(k=>x.classList.contains(k.trim().slice(1))))}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
}
const host=new Node(),layer=new Node('civi-city-layer'),markers=new Node('civi-city-markers'),self=new Node('civi-city-self');
host.appendChild(layer);layer.appendChild(markers);layer.appendChild(self);
let window={CivicationCalendar:{getPhase:()=>phase,getClock:()=>({dayIndex:1})},CivicationSocialPlaceResolver:{loadAllSocialPlaces:()=>{loads++;return new Promise(r=>waiter=r)}},CivicationHistoryFigures:{getFiguresForRender:()=>{figureCalls++;return new Promise(r=>figureWaiters.push(r))}},addEventListener:(e,f)=>{(events[e]??=[]).push(f)}};
let document={readyState:'loading',getElementById:id=>id==='civiMapWorld'?host:null,createElement:()=>new Node(),addEventListener(){},body:{classList:{contains:k=>k==='civi-mapmode'&&mapMode}}};
let ctx=vm.createContext({window,document,console,fetch:async p=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(cache,p.replace(/^\.\//,'').replace(/^\//,'')),'utf8'))}),requestAnimationFrame:f=>frames.push(f),setTimeout});
for(let f of ['js/Civication/systems/civicationFriendsEngine.js','js/Civication/ui/CivicationCityLayer.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx);
let eng=window.CivicationFriendsEngine, city=window.CivicationCityLayer;
let visible=()=>markers.children.filter(x=>x.getAttribute('data-friend-id')).map(x=>x.getAttribute('data-friend-id'));
const tick=()=>new Promise(r=>setImmediate(r));
const frame=async()=>{for(let f of frames.splice(0))f(); await tick();await tick()};
let n=0;const ok=(label,test)=>{assert.ok(test,label);console.log('PASS',++n,label)};
(async()=>{
 await city.render();ok('no global resolver outside map',loads===0);ok('local morning home friend visible',visible().includes('friend_demo_01'));
 mapMode=true; await city.render();ok('local friends paint while global discovery pending',loads===1&&visible().includes('friend_demo_01'));ok('local marker already positioned',markers.children.filter(x=>x.getAttribute('data-friend-id')).every(x=>x.style.left&&x.style.top));ok('home marker preserved',markers.children.some(x=>x._civiLoc?.id==='friend_home_demo_01'));
 phase='evening'; for (let f of events['civi:dayPhaseChanged'])f();await frame();
 ok('second phase actually re-renders despite pending global discovery',visible().includes('friend_demo_03'));ok('Oda canonical evening hidden stays hidden',!visible().includes('friend_demo_04'));ok('one resolver request despite phase changes',loads===1);
 waiter([]);await tick();await frame();ok('full model rendered immediately before figures return',figureCalls===1&&visible().includes('friend_demo_01'));
 phase='afternoon';for(let f of events['civi:dayPhaseChanged'])f();await frame();
 ok('real leisure snapshot Oda visible after phase change',visible().includes('friend_demo_04'));
 const before=markers.children.length;figureWaiters[0]([{figure:{id:'stale'},presence:{locationId:'home'}}]);await tick();
 ok('stale figure result ignored',markers.children.length===before&&!markers.children.some(x=>x.getAttribute('data-figure-id')==='stale')); 
 figureWaiters[1]?.([]);await tick();
 ok('no duplicate friend marker IDs',new Set(visible()).size===visible().length);
 mapMode=false;await city.render();mapMode=true;await city.render();ok('return map retains correct real phase',visible().includes('friend_demo_04'));ok('no duplicate IDs after return',new Set(visible()).size===visible().length);
 for(let f of events['civi:dataReady'])f();await frame();ok('explicit data-ready retries prior partial/empty resolver',loads===2);await city.render();ok('retry does not duplicate pending request',loads===2);waiter([]);await tick();await frame();ok('retry completion cannot loop',loads===2);console.log(n+'/'+n+' passed');
})().catch(e=>{console.error(e);process.exitCode=1});
