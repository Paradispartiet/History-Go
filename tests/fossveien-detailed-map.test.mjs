import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const js=fs.readFileSync(new URL('../js/ui/nature-detailed-map.js',import.meta.url),'utf8');
const registry=JSON.parse(fs.readFileSync(new URL('../data/natur/nature_detailed_maps.json',import.meta.url)));
const place={id:'fossveien_elvestrekning',name:'Fossveien',category:'natur',lat:59.9232309947939,lon:10.753360734775319};
const other={...place,id:'other'};
function mock(data=registry) {
 let root; const maps=[],btns=['kartverket-turruter','naturbase-nin','hg-place-river-line'].map(layer=>({dataset:{layer},setAttribute(k,v){this[k]=v},addEventListener(k,fn){this[k]=fn}}));
 const note={},title={},norgeskart={setAttribute(){}},closeBtn={addEventListener(){},focus(){}};
 const node={setAttribute(){},addEventListener(){},querySelector(sel){return sel.includes('river-note')?note:sel.includes('title')?title:sel.includes('norgeskart')?norgeskart:sel.includes('data-layer')?btns[2]:closeBtn},querySelectorAll(){return btns}};
 const document={getElementById(id){return id==='hgNatureDetailedMap'?root:null},createElement(tag){return tag==='section'?node:{style:{},setAttribute(){}}},head:{appendChild(){}},body:{appendChild(n){root=n}},documentElement:{classList:{add(){},remove(){}}}};
 const window={dispatchEvent(){},fetch:async()=>({ok:true,json:async()=>data}),maplibregl:{Map:class{constructor(o){this.o=o;maps.push(this);this.layers=new Map(o.style.layers.map(x=>[x.id,x]));this.visibility={}}on(k,fn){this.fn=fn}getLayer(k){return this.layers.get(k)}getLayoutProperty(k){return this.visibility[k]}setLayoutProperty(k,x,v){this.visibility[k]=v}fitBounds(b,o){this.bounds=b}remove(){this.removed=true}}}};
 vm.runInNewContext(js,{window,document,Event:class{},Promise});return {api:window.HGNatureDetailedMap,maps,btns,note,node};
}
test('source-bound map preview is present for Fossveien, not unrelated places',async()=>{let {api}=mock();assert.match(await api.getPreview(place),/fossveien_elvestrekning_20261229.webp$/);assert.equal(await api.getPreview(other),'')});
test('invalid coordinates fail closed',async()=>{let {api}=mock();assert.equal(await api.getPreview({...place,lat:null}),'');assert.equal(await api.openPlace({...place,lat:100}),false)});
test('river data must have correct identity and explicit non-route role',async()=>{let r=structuredClone(registry);r.places[place.id].geometry.features[0].properties.role='walk_route';assert.equal(await mock(r).api.getPreview(place),'')});
test('unrelated place keeps the previous style and no feature source',async()=>{let {api,maps,btns,note}=mock();assert.equal(await api.openPlace(other),true);assert.equal(maps[0].o.style.sources['hg-place-river'],undefined);assert.equal(btns[2].hidden,true);assert.equal(note.hidden,true)});
test('dedicated map loads real 73-vertex geometry and fits it',async()=>{let {api,maps,btns,note}=mock();assert.equal(await api.openPlace(place),true);let m=maps[0];assert.equal(m.o.style.sources['hg-place-river'].data.features[0].geometry.coordinates.length,73);m.fn();assert.ok(m.bounds);assert.match(note.textContent,/ikke en gangrute/);assert.equal(btns[2].hidden,false)});
test('both line layers toggle together and other map gets no stale geometry',async()=>{let {api,maps,btns}=mock();await api.openPlace(place);btns[2].click();assert.equal(maps[0].visibility['hg-place-river-outline'],'none');assert.equal(maps[0].visibility['hg-place-river-line'],'none');btns[2].click();assert.equal(maps[0].visibility['hg-place-river-line'],'visible');api.close();assert.equal(maps[0].removed,true);assert.equal(api.getCurrentPlaceId(),'');await api.openPlace(other);assert.equal(maps[1].o.style.sources['hg-place-river'],undefined)});
test('map preview file hash is correct',async()=>{const crypto=await import('node:crypto');const e=registry.places[place.id];const b=fs.readFileSync(new URL('../'+e.preview,import.meta.url));assert.equal(crypto.createHash('sha256').update(b).digest('hex'),e.previewSha256)});

test('map cache chain retains established Lisboa/Pink Street terminal suffix',()=>{
 const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const index=read('index.html'),app=read('js/app.js'),loader=read('js/ui/place-card-status-surface.js');
 assert.match(index,/js\/app\.js\?v=[^"]*lisboa-display-coordinate-v1[^"]*criciuma-header-pt-v1044-map-credit1-muzoo-v1077"/);
 assert.match(index,/js\/app\.js\?v=[^"]*fossveien-river-v11[^"]*"/);
 assert.match(app,/place-card-status-surface\.js\?v=[^"]*fossveien-river-v11"/);
 assert.match(loader,/nature-detailed-map\.js\?v=[^"]*fossveien-river-v11"/);
 assert.match(loader,/place-rounds-visual-collections\.js\?v=[^"]*fossveien-river-v11"/);
});
