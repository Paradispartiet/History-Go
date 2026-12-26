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
