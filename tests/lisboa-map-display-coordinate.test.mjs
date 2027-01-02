import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=process.env.HG_TEST_ROOT || new URL('../',import.meta.url).pathname;
const read=p=>readFileSync(root+'/'+p,'utf8');
const old={id:'lisbon_pink_street',name:'Rua Nova do Carvalho',lat:38.7062,lon:-9.1452,r:120};
const point={displayOnly:true,lat:38.70719226292218,lon:-9.14369112874388,locatorType:'street',sourceProvider:'municipality',sourceObjectId:'CML:Vias_e_Ruas:33691',sourceUrl:'https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/1',geocodeAccuracy:'semantic_anchor',coordRole:'line_anchor',coordType:'street_midpoint',coordStatus:'verified_geometry',coordNote:'Named municipal geometry; map display only, no GPS.'};
const sample={...old,mapDisplayCoordinate:point};
function picker(path){
 const source=read(path); const fields=source.match(/const LIGHT_FIELDS[^=]*= (\[[\s\S]*?\])(?: as const)?;/)?.[1];
 const start=source.indexOf('function pickLight('),end=source.indexOf('async function readJson(',start);
 const fn=source.slice(start,end).replace('place: PlaceRow','place').replace('): LightPlace',')').replace('const out: LightPlace','const out');
 return vm.runInNewContext('const LIGHT_FIELDS='+fields+';\n'+fn+'\npickLight');
}
test('both existing index projections preserve optional display-only metadata and unchanged GPS fields',()=>{
 for(const path of ['tools/build_places_index.mts','tools/check_places_index_sync.mts']){
  const projected=picker(path)(sample,'places/test.json');
  assert.equal(projected.lat,old.lat);assert.equal(projected.lon,old.lon);assert.equal(projected.r,old.r);
  assert.equal(JSON.stringify(projected.mapDisplayCoordinate),JSON.stringify(point));
  assert.equal(picker(path)(old,'places/test.json').mapDisplayCoordinate,undefined);
 }
});
function loadMap(){
 const ctx={console,window:null,localStorage:{getItem:()=>null,setItem(){}},addEventListener(){},navigator:{maxTouchPoints:0}};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(read('js/map.js'),ctx);
 return ctx.HGMap;
}
test('actual generated map helper chooses valid display coordinate and never changes place input',()=>{
 const map=loadMap(); const before=JSON.stringify(sample);
 assert.equal(typeof map.getDisplayCoordinate,'function');
 const c=map.getDisplayCoordinate(sample);
 assert.equal(c.lat,point.lat);assert.equal(c.lon,point.lon);assert.equal(c.trust,'verified');
 assert.equal(JSON.stringify(sample),before);
});
test('invalid, forbidden, absent, foreign or non-display metadata falls back to old coordinate',()=>{
 const map=loadMap();
 for(const p of [old,{...sample,id:'other_city'},...[
   {...point,displayOnly:false},{...point,lat:99},{...point,lat:null},{...point,sourceObjectId:''},{...point,coordRole:'unlock_point'},{...point,coordStatus:'needs_source'},{...point,r:20},{...point,sourceUrl:'http://unverified.invalid'},{...point,sourceUrl:''},{...point,locatorType:'fabricated'},{...point,geocodeAccuracy:'historical_approximation'},{...point,sourceObjectId:'x'}
 ].map(mapDisplayCoordinate=>({...old,mapDisplayCoordinate}))]){
  const c=map.getDisplayCoordinate(p);assert.equal(c.lat,old.lat);assert.equal(c.lon,old.lon);
 }
});

function loadCamera(place, initial, mapApi) {
 let center=initial, moving=false;
 const opened=[],flights=[],once=[];
 const map={getCenter:()=>center,getZoom:()=>17,isMoving:()=>moving,resize(){},once:(name,fn)=>{assert.equal(name,'moveend');once.push(fn)},flyTo:opts=>flights.push(opts)};
 const win={fetch:async()=>new Response('{}'),PLACES:[place],HGMap:{...mapApi,getMap:()=>map,resize(){},ensureMarkers(){}},HGPlaceOpen:{preload:async p=>p},openPlaceCard:async p=>opened.push(p.id)};
 const doc={baseURI:'https://history-go.test/',getElementById:()=>null,body:{classList:{add(){},remove(){}}}};
 new Function('window','document',read('js/views/MapView.js'))(win,doc);
 return {win,opened,flights,once,setCenter:v=>center=v};
}
test('MapView navigates to verified display marker, not old GPS point; then opens place on moveend',()=>{
 const h=loadCamera(sample,{lat:old.lat,lng:old.lon},loadMap());
 assert.equal(h.win.HGMapView.openPlace(sample.id),true);
 assert.equal(h.flights.length,1); assert.deepEqual(h.flights[0].center,[point.lon,point.lat]);
 assert.equal(h.opened.length,0);
 h.setCenter({lat:point.lat,lng:point.lon});h.once[0]();assert.deepEqual(h.opened,[old.id]);
});
test('already centered display marker opens without a no-op move and no GPS mutation',()=>{
 const h=loadCamera(sample,{lat:point.lat,lng:point.lon},loadMap());const before=JSON.stringify(sample);
 assert.equal(h.win.HGMapView.openPlace(sample.id),true);
 assert.equal(h.flights.length,0);assert.deepEqual(h.opened,[old.id]);assert.equal(JSON.stringify(sample),before);
});

test('actual native map/GeoJSON marker uses the same display point while canonical trust remains unchanged',()=>{
 const markers=[],layers=new Map([['base',{id:'base',type:'background',paint:{}}]]),sources=new Map();
 const canvas={addEventListener(){},removeEventListener(){},getBoundingClientRect:()=>({left:0,top:0})};
 class Marker {constructor(opts){this.element=opts.element;this.anchor=opts.anchor}setLngLat(c){this.coordinates=c;return this}addTo(){markers.push(this);return this}remove(){}}
 class FakeMap {
  addControl(){} on(event,l,h){const fn=typeof l==='function'?l:h;if(event==='load')fn();return this} once(_event,fn){fn();return this} off(){return this} resize(){} isStyleLoaded(){return true}getStyle(){return {layers:[...layers.values()]}}getCanvas(){return canvas}getZoom(){return 10}
  getSource(id){return sources.get(id)}addSource(id,s){sources.set(id,{...s,setData(data){this.data=data}})}removeSource(id){sources.delete(id)}
  getLayer(id){return layers.get(id)}addLayer(l){layers.set(l.id,l)}removeLayer(id){layers.delete(id)}moveLayer(id){const l=layers.get(id);if(l){layers.delete(id);layers.set(id,l)}}
  getPaintProperty(id,p){return layers.get(id)?.paint?.[p]}setPaintProperty(id,p,v){(layers.get(id).paint||={})[p]=v}
  getLayoutProperty(id,p){return layers.get(id)?.layout?.[p]}setLayoutProperty(id,p,v){(layers.get(id).layout||={})[p]=v}
 }
 const mapElement={dataset:{},setAttribute(){}};
 const document={getElementById:id=>id==='map'?mapElement:null,querySelector:()=>null,createElement:()=>({className:'',dataset:{},style:{},children:[],setAttribute(){},addEventListener(){},appendChild(x){this.children.push(x);return x},remove(){}})};
 const ctx={console,document,localStorage:{getItem:()=>null,setItem(){}},maplibregl:{Map:FakeMap,Marker,NavigationControl:class{}},setTimeout,clearTimeout,addEventListener(){},catSecondaryColor:()=>"#112233"};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(read('js/map.js'),ctx);
 ctx.HGMap.initMap();ctx.HGMap.setCatColor(()=>"#445566");
 const p={...sample,category:'historie',placeScope:'area',mapLod:'area'},before={lat:p.lat,lon:p.lon,r:p.r};
 ctx.HGMap.setPlaces([p]);
 const src=sources.get('hg-places');assert.ok(src);
 const feature=src.data.features.find(f=>f.properties.id===p.id);
 assert.deepEqual(JSON.parse(JSON.stringify(feature.geometry.coordinates)),[point.lon,point.lat]);
 assert.equal(feature.properties.coordinateTrust,'verified');
 assert.equal(feature.properties.mapDisplayOnly,true);assert.match(feature.properties.coordinateTrustNote,/GPS-innsjekk uendret/);
 assert.equal(p.coordinateTrust,ctx.HGMap.getCoordinateTrust(old));
 assert.deepEqual({lat:p.lat,lon:p.lon,r:p.r},before);
 // Same actual native GeoJSON path for the individually approved Oslo place.
 const lambert={...lambertSample,category:'historie'};
 ctx.HGMap.setPlaces([p,lambert]);
 const lambertFeature=sources.get('hg-places').data.features.find(f=>f.properties.id===lambert.id);
 assert.ok(lambertFeature);
 assert.deepEqual(JSON.parse(JSON.stringify(lambertFeature.geometry.coordinates)),[lambertPoint.lon,lambertPoint.lat]);
 assert.equal(lambertFeature.properties.mapDisplayOnly,true);
 assert.deepEqual([lambert.lat,lambert.lon,lambert.r],[lambertOld.lat,lambertOld.lon,lambertOld.r]);
});

import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {buildSync}=require('esbuild');
function bundleInContext(file,ctx){
 const code=buildSync({entryPoints:[root+'/'+file],bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent'}).outputFiles[0].text;
 const module={exports:{}};const context=vm.createContext({...ctx,module,exports:module.exports});
 vm.runInContext(code,context,{filename:file});return module.exports;
}
function gpsRuntime(place,pos,withHelper=true){
 const visits=[],storage=new Map(),win={PLACES:[place],visited:{},saveVisitedFromQuiz:id=>visits.push(id),dispatchEvent(){},getPos:()=>pos};
 const ctx={window:win,console,CustomEvent:class{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},document:{getElementById:()=>null},setTimeout,clearTimeout};
 vm.createContext(ctx);vm.runInContext(read('js/core/geo.js'),ctx);
 const popup=read('js/ui/popup-utils.js');
 const start=popup.indexOf('function getPlaceUnlockAnchors('),end=popup.indexOf('function fmtDist(',start);
 assert.ok(start>=0&&end>start);vm.runInContext(popup.slice(start,end),ctx);
 if(!withHelper)delete win.getPlaceUnlockAnchors;
 const discovery=bundleInContext('js/core/placeDiscovery.ts',ctx);
 return {win,visits,discovery,physical:bundleInContext('js/visits/physicalVisits.ts',ctx)};
}
test('real physical visit gate and auto-discovery preserve old GPS targets, including independent fallback',()=>{
 const spots=[{lat:old.lat,lon:old.lon},{lat:point.lat,lon:point.lon},{lat:38.7,lon:-9.15}];
 for(const pos of spots){
  for(const withHelper of [true,false]){
   const before=gpsRuntime({...old},pos,withHelper),after=gpsRuntime(structuredClone(sample),pos,withHelper);
   assert.deepEqual(JSON.parse(JSON.stringify(before.win.getPlaceDistanceTargets(old))),JSON.parse(JSON.stringify(after.win.getPlaceDistanceTargets(sample))));
   assert.deepEqual(JSON.parse(JSON.stringify(before.physical.getPhysicalVisitGate(before.win,old))),JSON.parse(JSON.stringify(after.physical.getPhysicalVisitGate(after.win,sample))));
   before.discovery.autoUnlockPlacesFromPosition(pos.lat,pos.lon);after.discovery.autoUnlockPlacesFromPosition(pos.lat,pos.lon);
   assert.deepEqual(after.visits,before.visits);
   if(pos.lat===point.lat)assert.deepEqual(after.visits,[],'display point outside old radius must never unlock');
   if(pos.lat===old.lat)assert.deepEqual(after.visits,[old.id],'old check-in behavior preserved');
  }
 }
 const locked={...sample,physicalVisitDisabled:true},pos=spots[0],h=gpsRuntime(locked,pos);
 assert.equal(h.physical.getPhysicalVisitGate(h.win,locked).reason,'no_anchor');
 h.discovery.autoUnlockPlacesFromPosition(pos.lat,pos.lon);assert.deepEqual(h.visits,[]);
});

test('indexed map-only coordinate wins over cached place-open geography without changing GPS or unscoped records',()=>{
 const indexed={...sample,sourceFile:'places/lisbon.json'};
 const cached={...sample,mapDisplayCoordinate:{...point,lat:38.7001},popupDesc:'cached'};
 const ctx={window:null,console,PLACES:[indexed],navigator:{onLine:true}};ctx.window=ctx;
 vm.runInNewContext(read('js/data/place-open-loader.js'),ctx);
 let result=ctx.HGPlaceOpen.mergeIndexedGeography(cached);
 assert.equal(result.mapDisplayCoordinate.lat,point.lat);
 assert.equal(result.lat,old.lat);assert.equal(result.lon,old.lon);assert.equal(result.r,old.r);
 assert.equal(result.popupDesc,'cached');
 ctx.PLACES=[{...old,sourceFile:'places/lisbon.json'}];
 result=ctx.HGPlaceOpen.mergeIndexedGeography(cached);
 assert.equal(result.mapDisplayCoordinate,undefined,'stale runtime must not reactivate removed map metadata');
 const other={...cached,id:'other_city'};
 ctx.PLACES=[{...old,id:other.id,sourceFile:'places/elsewhere.json'}];
 assert.equal(ctx.HGPlaceOpen.mergeIndexedGeography(other).mapDisplayCoordinate.lat,cached.mapDisplayCoordinate.lat,'unscoped records unchanged by loader');
});

test('the two actual approved places have exact display metadata across canonical/runtime/index, while old GPS remains unchanged',()=>{
 const index=JSON.parse(read('data/places/places_index.json'));
 for (const spec of [
  {id:'lisbon_pink_street',gps:[38.7062,-9.1452,120],display:[38.70719226292218,-9.14369112874388],source:'CML:Vias_e_Ruas:33691'},
  {id:'lisbon_praca_do_municipio',gps:[38.708,-9.137,120],display:[38.70804487491187,-9.139125422182016],source:'osm:way:96771431'}
 ]){
  const row=index.find(p=>p.id===spec.id); assert.ok(row);
  const canon=JSON.parse(read('data/'+row.sourceFile));
  const payload=JSON.parse(read('data/runtime/place-open/'+spec.id+'.json')).place;
  for(const p of [canon,row,payload]){
   assert.deepEqual([p.lat,p.lon,p.r],spec.gps);
   assert.deepEqual([p.mapDisplayCoordinate.lat,p.mapDisplayCoordinate.lon],spec.display);
   assert.equal(p.mapDisplayCoordinate.sourceObjectId,spec.source);
   const display=loadMap().getDisplayCoordinate(p);
   assert.equal(display.trust,'verified');assert.deepEqual([display.lat,display.lon],spec.display);
  }
  assert.equal(JSON.stringify(canon.mapDisplayCoordinate),JSON.stringify(row.mapDisplayCoordinate));
  assert.deepEqual(payload.mapDisplayCoordinate,canon.mapDisplayCoordinate);
 }
 for(const p of index)if(!p.id.startsWith('lisbon_')&&p.id!=='lambertseter_gard')assert.equal(p.mapDisplayCoordinate,undefined,'no unscoped display overrides');
});

test('Pink Street documentary source and credits are synchronized and original cache suffix is retained',()=>{
 const index=JSON.parse(read('data/places/places_index.json'));
 const row=index.find(p=>p.id==='lisbon_pink_street');
 const canon=JSON.parse(read('data/'+row.sourceFile));
 const payload=JSON.parse(read('data/runtime/place-open/lisbon_pink_street.json')).place;
 const url='https://upload.wikimedia.org/wikipedia/commons/c/c9/Lisbon_Pink_Street.jpg';
 for(const p of [canon,row,payload]){assert.equal(p.image,url);assert.equal(p.cardImage,url);}
 for(const p of [canon,payload]){
  assert.equal(p.imageCredit,'FuriousYogi / Wikimedia Commons – CC BY-SA 4.0');
  assert.equal(p.imageLicense,'CC BY-SA 4.0');
  assert.equal(p.imageMeta.assetSha256,'64820396d2246b01e4f0ec07b1bc540ee7656df9e25fdba82ff4aa9d8f8429c1');
  assert.equal(p.imageMeta.originalUrl,url);
  assert.equal(p.imageMeta.isDocumentaryPhoto,true);
 }
 assert.deepEqual(payload.imageMeta,canon.imageMeta);
 assert.match(read('index.html'),/js\/app\.js\?v=[^"]*lisboa-display-coordinate-v1[^"]*criciuma-header-pt-v1044-map-credit1-muzoo-v1077(?:-20261230-compact-footer1)?"/);
});

const lambertOld={id:'lambertseter_gard',name:'Lambertseter gård',lat:59.8736713675549,lon:10.814339406372168,r:60};
const lambertPoint={displayOnly:true,lat:59.87208559536245,lon:10.814247632541534,locatorType:'building',sourceProvider:'osm',sourceObjectId:'osm:way:159296981',sourceUrl:'https://www.openstreetmap.org/way/159296981',geocodeAccuracy:'building',coordRole:'display_marker',coordType:'address_inside_named_building',coordStatus:'verified_geometry',coordNote:'Geonorge 2C, gnr/bnr 159/1, 3.5 m inside named OSM building; digital display only, not a physical entry or GPS anchor.'};
const lambertSample={...lambertOld,mapDisplayCoordinate:lambertPoint};

test('Lambertseter approved building point moves the map only, not GPS or other Oslo places',()=>{
 const map=loadMap(),before=JSON.stringify(lambertSample);
 const actual=map.getDisplayCoordinate(lambertSample);
 assert.deepEqual([actual.lat,actual.lon,actual.trust,actual.displayOnly],[lambertPoint.lat,lambertPoint.lon,'verified',true]);
 assert.equal(JSON.stringify(lambertSample),before);
 for(const p of [{...lambertSample,id:'other_oslo_place'},{...lambertSample,mapDisplayCoordinate:{...lambertPoint,r:60}},{...lambertSample,mapDisplayCoordinate:{...lambertPoint,coordRole:'unlock_point'}},{...lambertSample,mapDisplayCoordinate:{...lambertPoint,sourceObjectId:'not_verified'}},{...lambertSample,mapDisplayCoordinate:{...lambertPoint,sourceObjectId:'osm:way:111548139'}}]){
  const fallback=map.getDisplayCoordinate(p);
  assert.deepEqual([fallback.lat,fallback.lon,fallback.displayOnly],[lambertOld.lat,lambertOld.lon,false]);
 }
});

test('Lambertseter indexed display point wins over stale cached payload, while old GPS is unchanged',()=>{
 const indexed={...lambertSample,sourceFile:'places/lambertseter.json'};
 const cached={...lambertSample,mapDisplayCoordinate:{...lambertPoint,lat:59.8800},popupDesc:'cached'};
 const ctx={window:null,console,PLACES:[indexed],navigator:{onLine:true}};ctx.window=ctx;
 vm.runInNewContext(read('js/data/place-open-loader.js'),ctx);
 let result=ctx.HGPlaceOpen.mergeIndexedGeography(cached);
 assert.equal(result.mapDisplayCoordinate.lat,lambertPoint.lat);
 assert.deepEqual([result.lat,result.lon,result.r],[lambertOld.lat,lambertOld.lon,lambertOld.r]);
 ctx.PLACES=[{...lambertOld,sourceFile:'places/lambertseter.json'}];
 assert.equal(ctx.HGPlaceOpen.mergeIndexedGeography(cached).mapDisplayCoordinate,undefined);
});

test('Lambertseter map camera uses the approved point and opens the same place',()=>{
 const h=loadCamera(lambertSample,{lat:lambertOld.lat,lng:lambertOld.lon},loadMap());
 assert.equal(h.win.HGMapView.openPlace(lambertSample.id),true);
 assert.equal(h.flights.length,1,"camera must fly to the distinct digital point");
 assert.deepEqual(h.flights[0].center,[lambertPoint.lon,lambertPoint.lat]);
 h.setCenter({lat:lambertPoint.lat,lng:lambertPoint.lon});h.once[0]();assert.deepEqual(h.opened,[lambertOld.id]);
});

test('Lambertseter real GPS visit/discovery permissions remain byte-for-byte equivalent at both points',()=>{
 for(const pos of [lambertOld,lambertPoint,{lat:59.86,lon:10.80}]){
  for(const withHelper of [true,false]){
   const before=gpsRuntime({...lambertOld},pos,withHelper),after=gpsRuntime(structuredClone(lambertSample),pos,withHelper);
   assert.deepEqual(JSON.parse(JSON.stringify(before.win.getPlaceDistanceTargets(lambertOld))),JSON.parse(JSON.stringify(after.win.getPlaceDistanceTargets(lambertSample))));
   assert.deepEqual(JSON.parse(JSON.stringify(before.physical.getPhysicalVisitGate(before.win,lambertOld))),JSON.parse(JSON.stringify(after.physical.getPhysicalVisitGate(after.win,lambertSample))));
   before.discovery.autoUnlockPlacesFromPosition(pos.lat,pos.lon);after.discovery.autoUnlockPlacesFromPosition(pos.lat,pos.lon);
   assert.deepEqual(after.visits,before.visits);
   if(pos===lambertPoint)assert.deepEqual(after.visits,[],'digital-only point is 176m from old 60m GPS radius');
   if(pos===lambertOld)assert.deepEqual(after.visits,[lambertOld.id]);
  }
 }
});

test('Lambertseter only adds approved display metadata across actual source, index and runtime; GPS fields remain original',()=>{
 const index=JSON.parse(read('data/places/places_index.json'));
 const row=index.find(p=>p.id===lambertOld.id);assert.ok(row);
 const canon=JSON.parse(read('data/'+row.sourceFile)),payload=JSON.parse(read('data/runtime/place-open/'+lambertOld.id+'.json')).place;
 for(const p of [canon,row,payload]){
   assert.deepEqual([p.lat,p.lon,p.r],[lambertOld.lat,lambertOld.lon,lambertOld.r]);
   assert.equal(p.address.number,'2B');
   assert.equal(p.sourceObjectId,'geonorge-adresser-v1:0301:14120:2B');
   assert.ok(p.mapDisplayCoordinate,'approved display override absent');
   assert.deepEqual([p.mapDisplayCoordinate.lat,p.mapDisplayCoordinate.lon,p.mapDisplayCoordinate.sourceObjectId],[lambertPoint.lat,lambertPoint.lon,lambertPoint.sourceObjectId]);
   assert.ok(!('r' in p.mapDisplayCoordinate)&&!('anchors' in p.mapDisplayCoordinate));
   const c=loadMap().getDisplayCoordinate(p);assert.deepEqual([c.lat,c.lon,c.displayOnly],[lambertPoint.lat,lambertPoint.lon,true]);
 }
 assert.deepEqual(canon.mapDisplayCoordinate,row.mapDisplayCoordinate);
 assert.deepEqual(canon.mapDisplayCoordinate,payload.mapDisplayCoordinate);
});
