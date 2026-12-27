import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const code=fs.readFileSync('js/views/MapView.js','utf8');
const manifest={files:['data/quiz/legacy.json'],sets:[{id:'selected',file:'data/quiz/selected_sets.json'},{id:'other',file:'data/quiz/other_sets.json'}]};
const base='https://history-go.test/';
const manifestPath=base+'data/quiz/manifest.json';
const make=(scoped=true)=>{
 const requests=[],started=[];
 const win={fetch:async input=>{
   const url=new URL(input,base).href;requests.push(url);
   return new Response(JSON.stringify(url===manifestPath?manifest:{questions:[{q:'test'}]}),{status:200,headers:{'content-type':'application/json'}});
 },QuizEngine:{hasManifestTarget:async id=>scoped&&id==='selected',start:async id=>{
   started.push(id);
   if(id==='legacy'){
    const result=await (await win.fetch(manifestPath)).json();
    for(const file of [...result.files,...result.sets.map(s=>s.file)])await (await win.fetch(base+file)).json();
   }
 }}};
 new Function('window','document',code)(win,{baseURI:base,body:{classList:{add(){},remove(){}}}});
 return {win,requests,started};
};
async function settle(){for(let i=0;i<5;i++)await new Promise(r=>setTimeout(r,0))}
test('passive PlaceCard prewarm reads only manifest even after repeated opens; selected quiz does not request unrelated payloads',async()=>{
 const {win,requests,started}=make();
 win.HGQuizLoadAccelerator.prewarm();win.HGQuizLoadAccelerator.prewarm();await settle();
 assert.deepEqual(requests,[manifestPath],'passive map/card navigation must not fetch every quiz file');
 assert.equal(win.HGMapView.openQuiz('selected'),true);await settle();
 assert.deepEqual(started,['selected']);assert.deepEqual(requests,[manifestPath]);
});
test('legacy full-start still primes each unique payload once and restores native fetch',async()=>{
 const {win,requests,started}=make(false);
 win.HGQuizLoadAccelerator.prewarm();await settle();
 assert.equal(win.HGMapView.openQuiz('legacy'),true);await settle();
 assert.deepEqual(started,['legacy']);
 assert.deepEqual(requests,[manifestPath,...manifest.files.map(x=>base+x),...manifest.sets.map(x=>base+x.file)]);
 await win.fetch(base+"data/quiz/other_sets.json");assert.equal(requests.at(-1),base+"data/quiz/other_sets.json");assert.equal(requests.filter(x=>x.endsWith("other_sets.json")).length,2,"native fetch is restored after legacy start");
});

function makePlaceNavigation({center={lng:-49.3849541,lat:-28.69150255},zoom=16.5,moving=false}={}) {
 const place={id:'criciuma_teatro_elias_angeloni',lon:-49.3849541,lat:-28.69150255,physicalVisitDisabled:true};
 const other={id:'other',lon:-49.384,lat:-28.690,physicalVisitDisabled:true};
 const opened=[],flights=[],once=[],preloads=[];
 const map={getCenter:()=>center,getZoom:()=>zoom,isMoving:()=>moving,resize(){},once:(event,fn)=>{assert.equal(event,'moveend');once.push(fn)},flyTo:opts=>flights.push(opts)};
 const window={fetch:async()=>new Response('{}'),PLACES:[place,other],HGMap:{getMap:()=>map,resize(){},ensureMarkers(){}},HGPlaceOpen:{preload:p=>{preloads.push(p.id);return Promise.resolve(p)}},openPlaceCard:async p=>opened.push(p.id)};
 const document={baseURI:'https://history-go.test/',getElementById:()=>null,body:{classList:{add(){},remove(){}}}};
 new Function('window','document',code)(window,document);
 return {window,place,other,opened,flights,once,preloads,setCenter:c=>{center=c},setMoving:v=>{moving=v}};
}

test('a settled map at the exact requested place and sufficient zoom opens the card without waiting for a no-op flyTo',()=>{
 const h=makePlaceNavigation();assert.equal(h.window.HGMapView.openPlace(h.place.id),true);
 assert.deepEqual(h.preloads,[h.place.id]);assert.deepEqual(h.opened,[h.place.id]);
 assert.equal(h.flights.length,0);assert.equal(h.once.length,0);
});
test('a real camera move, lower zoom, or moving map still waits for moveend and centered target',()=>{
 for(const args of [{center:{lng:-49.3855,lat:-28.692}},{zoom:15},{moving:true}]){
  const h=makePlaceNavigation(args);assert.equal(h.window.HGMapView.openPlace(h.place.id),true);
  assert.equal(h.opened.length,0);assert.equal(h.flights.length,1);assert.equal(h.once.length,1);
  h.setCenter({lng:h.place.lon,lat:h.place.lat});h.setMoving(false);h.once[0]();assert.deepEqual(h.opened,[h.place.id]);
 }
});
test('a newer exact-centred selection cancels pending earlier flyTo callback',()=>{
 const h=makePlaceNavigation();assert.equal(h.window.HGMapView.openPlace(h.other.id),true);assert.equal(h.once.length,1);
 h.setCenter({lng:h.place.lon,lat:h.place.lat});assert.equal(h.window.HGMapView.openPlace(h.place.id),true);
 h.setCenter({lng:h.other.lon,lat:h.other.lat});h.once[0]();assert.deepEqual(h.opened,[h.place.id]);
});
