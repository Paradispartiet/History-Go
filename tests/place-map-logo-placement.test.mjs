import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../js/ui/place-map-logos.js',import.meta.url),'utf8');
function scene({hasAbout=true,failB=false}={}){
 const events={},marks=[], nodes=[];
 let id='a',hidden=false,observer,aboutHidden=false,anchorHidden=false;
 const hero={};
 const anchor={hasAttribute:attr=>attr==='hidden'&&anchorHidden,after(node){marks.push('after-about');node.previousElementSibling=anchor;nodes.push(node)}};
 const about={hasAttribute:attr=>attr==='hidden'&&aboutHidden,contains:node=>node===anchor,querySelector(sel){assert.equal(sel,'[data-hg-place-sheet-owner="about"]');return anchor}};
 const shell={dataset:{get placeId(){return id}},contains:node=>node===hero||node===about||node===anchor,querySelector(sel){assert.equal(sel,'[data-hg-place-sheet-about]');return hasAbout?about:null}};
 const card={dataset:{get currentPlaceId(){return id}},getAttribute:()=>hidden?'true':'false',classList:{contains:()=>true},querySelector:s=>s==='#pcHeaderHero'?hero:shell};
 const window={addEventListener:(k,v)=>events[k]=v};
 const document={getElementById:k=>k==='placeCard'?card:null,createElement:()=>({handlers:{},addEventListener(k,v){this.handlers[k]=v},remove(){this.removed=true},set src(v){this._src=v;queueMicrotask(()=>failB&&v.endsWith('/b.webp')?this.handlers.error?.():this.handlers.load?.())},get src(){return this._src}})};
 vm.runInNewContext(code,{window,document,fetch:async()=>({ok:true,json:async()=>({version:1,approved:[{placeId:'a',src:'bilder/kart/steder/a.webp'},{placeId:'b',src:'bilder/kart/steder/b.webp'}]})}),requestAnimationFrame:cb=>queueMicrotask(cb),MutationObserver:class{constructor(cb){observer=cb}observe(){}}});
 const settle=()=>new Promise(r=>setImmediate(r));return {marks,nodes,settle,change:next=>{id=next;observer()},hide:()=>{hidden=true;observer()},refresh:()=>observer(),mountAbout:()=>{hasAbout=true;observer()},hideAbout:()=>{aboutHidden=true;observer()},showAbout:()=>{aboutHidden=false;observer()},hideAnchor:()=>{anchorHidden=true;observer()},showAnchor:()=>{anchorHidden=false;observer()}};
}
test('map illustration sits immediately after About text, not the photo',async()=>{const s=scene();await s.settle();assert.deepEqual(s.marks,['after-about']);assert.equal(s.nodes[0].hidden,false);s.refresh();await s.settle();assert.equal(s.nodes.length,1)});
test('missing About never falls back to the photo; late About mounts one image',async()=>{const s=scene({hasAbout:false});await s.settle();assert.equal(s.nodes.length,0);s.mountAbout();await s.settle();assert.deepEqual(s.marks,['after-about']);assert.equal(s.nodes[0].hidden,false)});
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

test('failed illustration can be restored after leaving for an unapproved place',async()=>{
 const s=scene({failB:true});await s.settle();s.change('b');await s.settle();
 s.change('unknown');await s.settle();s.change('b');await s.settle();
 assert.equal(s.nodes.length,3);assert.equal(s.nodes[2].removed,true);
});

test('hidden About removes artwork; visible About restores one image',async()=>{const s=scene();await s.settle();s.hideAbout();await s.settle();assert.equal(s.nodes[0].removed,true);s.showAbout();await s.settle();assert.equal(s.nodes.length,2);assert.equal(s.nodes[1].hidden,false)});

test('hidden canonical About owner suppresses artwork until visible',async()=>{const s=scene();await s.settle();s.hideAnchor();await s.settle();assert.equal(s.nodes[0].removed,true);s.showAnchor();await s.settle();assert.equal(s.nodes.length,2);assert.equal(s.nodes[1].hidden,false)});
