import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../js/ui/place-map-logos.js',import.meta.url),'utf8');
function scene({wrapper=true,failB=false,hasRow=true,holdLoad=false}={}){
 const events={},marks=[], nodes=[];
 let id='a',hidden=false,observer;const loads=[];
 const shell={dataset:{get placeId(){return id}},contains:node=>node===hero||node===outer||node===row};
 const row={append(node){marks.push('title-cluster');node.parentElement=row;nodes.push(node)}};
 const outer={after(node){marks.push('outside-pinned-hero');node.previousElementSibling=outer;nodes.push(node)}};
 const hero={querySelector(sel){assert.equal(sel,'.pc-title-row');return hasRow?row:null},closest(sel){assert.equal(sel,'.pc-sheet-hero');return wrapper?outer:null},after(node){marks.push('inside-hero-copy');node.previousElementSibling=hero;nodes.push(node)}};
 const card={dataset:{get currentPlaceId(){return id}},getAttribute:()=>hidden?'true':'false',classList:{contains:()=>true},querySelector:s=>s==='#pcHeaderHero'?hero:shell};
 const window={addEventListener:(k,v)=>events[k]=v};
 const document={getElementById:k=>k==='placeCard'?card:null,createElement:()=>({handlers:{},addEventListener(k,v){this.handlers[k]=v},remove(){this.removed=true},set src(v){this._src=v;const done=()=>{this.complete=true;this.naturalWidth=failB&&v.endsWith('/b.webp')?0:512;if(this.naturalWidth)this.handlers.load?.();else this.handlers.error?.()};if(holdLoad)loads.push(done);else queueMicrotask(done)},get src(){return this._src}})};
 vm.runInNewContext(code,{window,document,fetch:async()=>({ok:true,json:async()=>({version:1,approved:[{placeId:'a',src:'bilder/kart/steder/a.webp'},{placeId:'b',src:'bilder/kart/steder/b.webp'}]})}),requestAnimationFrame:cb=>queueMicrotask(cb),MutationObserver:class{constructor(cb){observer=cb}observe(){}}});
 const settle=()=>new Promise(r=>setImmediate(r));return {marks,nodes,settle,change:next=>{id=next;observer()},hide:()=>{hidden=true;observer()},refresh:()=>observer(),mountRow:()=>{hasRow=true;observer()},finishLoadDuringTransientHidden:()=>{hidden=true;loads.shift()?.();hidden=false;observer()},finishLoad:()=>loads.shift()?.()};
}
test('map illustration belongs to the existing title cluster beside the badges',async()=>{const s=scene();await s.settle();assert.deepEqual(s.marks,['title-cluster']);assert.equal(s.nodes[0].hidden,false);s.refresh();await s.settle();assert.equal(s.nodes.length,1)});
test('legacy direct sheet uses the same title cluster',async()=>{const s=scene({wrapper:false});await s.settle();assert.deepEqual(s.marks,['title-cluster']);assert.equal(s.nodes[0].hidden,false)});
test('changing place replaces only the owned illustration, hiding card removes it',async()=>{const s=scene();await s.settle();s.change('b');await s.settle();assert.equal(s.nodes[0].removed,true);assert.equal(s.nodes[1].src,'bilder/kart/steder/b.webp');assert.equal(s.nodes[1].hidden,false);s.hide();await s.settle();assert.equal(s.nodes[1].removed,true)});

test('failed illustration never replaces the badge and is not retried until place changes',async()=>{
 const s=scene({failB:true});await s.settle();s.change('b');await s.settle();
 assert.equal(s.nodes[0].removed,true);assert.equal(s.nodes[1].removed,true);
 s.refresh();await s.settle();assert.equal(s.nodes.length,2);
 s.change('a');await s.settle();assert.equal(s.nodes[2].hidden,false);
});
test('unapproved place has no illustration; returning restores exactly one',async()=>{
 const s=scene();await s.settle();s.change('unknown');await s.settle();
 assert.equal(s.nodes[0].removed,true);assert.equal(s.nodes.length,1);
 s.change('a');await s.settle();assert.equal(s.nodes[1].hidden,false);
});

test('missing title row reserves no artwork; late title row mounts exactly one',async()=>{const s=scene({hasRow:false});await s.settle();assert.equal(s.nodes.length,0);s.mountRow();await s.settle();assert.deepEqual(s.marks,['title-cluster']);assert.equal(s.nodes[0].hidden,false)});
test('failed illustration can be retried after leaving for an unapproved place',async()=>{const s=scene({failB:true});await s.settle();s.change('b');await s.settle();s.change('unknown');await s.settle();s.change('b');await s.settle();assert.equal(s.nodes.length,3);assert.equal(s.nodes[2].removed,true)});

// A real decoded image may finish loading during a transient card identity or aria transition.
// The subsequent sync must reveal that same node once the original row again owns the image.
test('decoded same-row illustration recovers from transient hidden state without a duplicate',async()=>{const s=scene({holdLoad:true});await s.settle();assert.equal(s.nodes.length,1);assert.equal(s.nodes[0].hidden,true);s.finishLoadDuringTransientHidden();await s.settle();assert.equal(s.nodes.length,1);assert.equal(s.nodes[0].complete,true);assert.equal(s.nodes[0].naturalWidth,512);assert.equal(s.nodes[0].hidden,false);s.refresh();await s.settle();assert.equal(s.nodes.length,1)});
