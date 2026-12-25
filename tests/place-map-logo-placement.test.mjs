import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../js/ui/place-map-logos.js',import.meta.url),'utf8');
function scene({wrapper=true}={}){
 const events={},marks=[], nodes=[];
 let id='a',hidden=false,observer;
 const shell={dataset:{get placeId(){return id}},contains:node=>node===hero||node===outer};
 const outer={after(node){marks.push('outside-pinned-hero');node.previousElementSibling=outer;nodes.push(node)}};
 const hero={closest(sel){assert.equal(sel,'.pc-sheet-hero');return wrapper?outer:null},after(node){marks.push('inside-hero-copy');node.previousElementSibling=hero;nodes.push(node)}};
 const card={dataset:{get currentPlaceId(){return id}},getAttribute:()=>hidden?'true':'false',classList:{contains:()=>true},querySelector:s=>s==='#pcHeaderHero'?hero:shell};
 const window={addEventListener:(k,v)=>events[k]=v};
 const document={getElementById:k=>k==='placeCard'?card:null,createElement:()=>({handlers:{},addEventListener(k,v){this.handlers[k]=v},remove(){this.removed=true},set src(v){this._src=v;queueMicrotask(()=>this.handlers.load?.())},get src(){return this._src}})};
 vm.runInNewContext(code,{window,document,fetch:async()=>({ok:true,json:async()=>({version:1,approved:[{placeId:'a',src:'bilder/kart/steder/a.webp'},{placeId:'b',src:'bilder/kart/steder/b.webp'}]})}),requestAnimationFrame:cb=>queueMicrotask(cb),MutationObserver:class{constructor(cb){observer=cb}observe(){}}});
 const settle=()=>new Promise(r=>setImmediate(r));return {marks,nodes,settle,change:next=>{id=next;observer()},hide:()=>{hidden=true;observer()},refresh:()=>observer()};
}
test('map illustration is inserted after the outer pinned hero, not inside its clipping copy',async()=>{const s=scene();await s.settle();assert.deepEqual(s.marks,['outside-pinned-hero']);assert.equal(s.nodes[0].hidden,false);s.refresh();await s.settle();assert.equal(s.nodes.length,1)});
test('legacy direct sheet without a clipping hero wrapper retains the original insertion point',async()=>{const s=scene({wrapper:false});await s.settle();assert.deepEqual(s.marks,['inside-hero-copy']);assert.equal(s.nodes[0].hidden,false)});
test('changing place replaces only the owned illustration, hiding card removes it',async()=>{const s=scene();await s.settle();s.change('b');await s.settle();assert.equal(s.nodes[0].removed,true);assert.equal(s.nodes[1].src,'bilder/kart/steder/b.webp');assert.equal(s.nodes[1].hidden,false);s.hide();await s.settle();assert.equal(s.nodes[1].removed,true)});
