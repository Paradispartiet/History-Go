#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const ROOT=process.cwd();
const IDS=[
 'kontraskjaeret',
 'palehaven_paleet',
 'avisen_tiden_radhusgata_10',
 'egertorget',
 'mustadgarden_kongens_gate_3',
 'tollpakkhuset'
];
const placePaths={
 kontraskjaeret:'data/places/historie/oslo/places_historie_oslo_oppdag_kvadraturen_batch_04/kontraskjaeret.json',
 palehaven_paleet:'data/places/historie/oslo/places_historie_oslo_oppdag_kvadraturen_batch_04/palehaven_paleet.json',
 avisen_tiden_radhusgata_10:'data/places/historie/oslo/places_historie_oslo_oppdag_kvadraturen_hovedstaden_batch_01/avisen_tiden_radhusgata_10.json',
 egertorget:'data/places/by/oslo/places_by_oslo_oppdag_kvadraturen_batch_03/egertorget.json',
 mustadgarden_kongens_gate_3:'data/places/historie/oslo/places_historie_oslo_oppdag_kvadraturen_art_sites_batch_01/mustadgarden_kongens_gate_3.json',
 tollpakkhuset:'data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_04/tollpakkhuset.json'
};
const targets=IDS;
const manifest=JSON.parse(fs.readFileSync('data/quiz/manifest.json','utf8'));
assert.equal(IDS.length,6);
assert.equal(new Set(IDS).size,6);

const quizById=new Map();
const placesById=new Map();
for(const id of targets){
 const files=[...new Set([...(manifest.sets||[]),...(manifest.targets||[])]
   .filter(entry=>entry.targetId===id && entry.file?.startsWith('data/quiz/'))
   .map(entry=>entry.file))];
 assert.ok(files.length>0,id+' is not registered in the quiz manifest');
 const questions=files.flatMap(file=>{
   const quiz=JSON.parse(fs.readFileSync(file,'utf8'));
   return (quiz.sets||[]).flatMap(set=>set.questions||[]).concat(quiz.questions||[]);
 });
 assert.ok(questions.length>=10,id+' missing a usable fullquiz');
 quizById.set(id,new Map(questions.map(q=>[q.question,q])));
 const relative=placePaths[id];
 assert.ok(relative,id+' missing canonical place JSON');
 const place=JSON.parse(fs.readFileSync(relative,'utf8'));
 const live=JSON.parse(fs.readFileSync('data/runtime/place-open/'+id+'.json','utf8')).place;
 assert.equal(place.id,id);
 assert.equal(live.id,id);
 placesById.set(id,place);
 if(id==='tollpakkhuset'){
  for(const k of ['image','imageMeta','frontImage','frontImageMeta','objects','productions']) assert.deepEqual(live[k],place[k],id+' stale runtime '+k);
  assert.notEqual(place.imageMeta.sourceSha256,place.frontImageMeta.sourceSha256);
  assert.notEqual(place.imageMeta.sourcePage,place.frontImageMeta.sourcePage);
 }
 assert.equal(live.image||live.cardImage,place.image||place.cardImage,id+' stale Place-open image');
 assert.ok(place.fagverk?.article?.length>=3,id+' missing Fagverk article');
}

const mime={
 '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
 '.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg',
 '.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.gif':'image/gif'
};
const server=http.createServer((req,res)=>{
 let pathname;
 try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}
 catch{res.writeHead(400);res.end();return;}
 const resolved=path.resolve(ROOT,'.'+(pathname==='/'?'/index.html':pathname));
 if(!resolved.startsWith(ROOT+path.sep)||!fs.existsSync(resolved)||!fs.statSync(resolved).isFile()){
   res.writeHead(404);res.end('not found');return;
 }
 res.writeHead(200,{'content-type':mime[path.extname(resolved).toLowerCase()]||'application/octet-stream'});
 fs.createReadStream(resolved).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const reportDir=path.join(ROOT,'artifacts','oslo-next-five-browser');
fs.mkdirSync(reportDir,{recursive:true});
let browser;
const results=[];
// A photo-sized transparent button can sit beneath a real title/favourite or
// badge control. Find a genuinely exposed image point, then perform a normal
// pointer action (not force-click or a synthetic DOM click).
async function tapPhotoTarget(page,target,mobile){
 await target.scrollIntoViewIfNeeded({timeout:15000});
 const position=await target.evaluate(el=>{
  const r=el.getBoundingClientRect();
  const l=Math.max(r.left,0),t=Math.max(r.top,0),right=Math.min(r.right,innerWidth),bottom=Math.min(r.bottom,innerHeight);
  for(const [xf,yf] of [[.12,.16],[.88,.16],[.12,.5],[.88,.5],[.5,.2],[.5,.5],[.2,.8],[.8,.8]]){
   const x=l+(right-l)*xf,y=t+(bottom-t)*yf;
   if(right>l&&bottom>t&&el.contains(document.elementFromPoint(x,y)))return {x:x-r.left,y:y-r.top};
  }
  return null;
 });
 assert.ok(position,'No genuine exposed photo hit point');
 if(mobile)await target.tap({position,timeout:15000});else await target.click({position,timeout:15000});
}
// New regression coverage for the four independently corrected documentary
// bindings. This extends the existing real-app suite; no gates are relaxed.
async function checkTollpakkhusetPhotos(page,place,mobile,width){
 const expected=[['image','imageMeta','#pcHeaderImage',1536,1024,/^Forstørr toppbilde/],['frontImage','frontImageMeta','#pcFrontImage',1024,1536,/^Forstørr frontbilde/]];
 for(const [field,metadata,selector,w,h,label] of expected){
  await page.waitForFunction(({selector,src,w,h})=>{const img=document.querySelector(selector);return img?.complete&&img.naturalWidth===w&&img.naturalHeight===h&&img.currentSrc.endsWith('/'+src);},{selector,src:place[field],w,h},{timeout:20000});
  await tapPhotoTarget(page,page.getByRole('button',{name:label}),mobile);
  const viewer=page.locator('#pcImageViewer[open]');await viewer.waitFor({state:'visible',timeout:15000});
  const cap=viewer.locator('#pcImageCaption'), meta=place[metadata];
  const text=await cap.innerText();assert.ok(text.includes(meta.caption)&&text.includes(meta.creator),field+' caption and author must be visible');
  const original=cap.getByRole('link',{name:'Originalfoto',exact:true});assert.ok(await original.isVisible());assert.equal(await original.getAttribute('href'),meta.sourcePage);
  const license=cap.getByRole('link',{name:meta.license,exact:true});assert.ok(await license.isVisible());assert.equal(await license.getAttribute('href'),meta.licenseUrl);
  assert.ok(text.includes(meta.transformation),field+' crop disclosure unavailable');
  if(mobile) await viewer.getByRole('button',{name:'Lukk',exact:true}).tap({timeout:10000});else await page.keyboard.press('Escape');
  await viewer.waitFor({state:'hidden',timeout:15000});
 }
 for(const [iconId,kind,item] of [['pcObjectsIcon','objects',place.objects[0]],['pcCategoryCollectionIcon','productions',place.productions[0]]]){
  const actions=[`#placeCard [data-pc-editorial-round="${iconId}"] .pc-editorial-round-button > span:last-child`,`#placeCard [data-pc-round-gallery-item="${iconId}"]`,`#placeCard #${iconId}`];
  // Both current editorial slots and legacy collection controls represent the
  // same real interaction. A hidden source node is not considered visible.
  await page.waitForFunction(selectors=>selectors.some(s=>[...document.querySelectorAll(s)].some(el=>{const r=el.getBoundingClientRect();return !el.hidden&&getComputedStyle(el).visibility==='visible'&&r.width>0&&r.height>0;})),actions,{timeout:30000});
  const action=page.locator(actions.map(s=>s+':visible').join(',')).first();
  // The visible label owns navigation; the photo itself opens its viewer.
  if(mobile)await action.tap({timeout:18000});else await action.click({timeout:18000});
  const popup=page.locator('.hg-popup.placecard-round-popup.visible');await popup.waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(({src})=>[...document.querySelectorAll('.hg-popup.placecard-round-popup.visible img')].some(img=>img.complete&&img.naturalWidth>0&&img.currentSrc.endsWith('/'+src)),{src:item.image},{timeout:20000});
  await popup.screenshot({path:path.join(reportDir,'tollpakkhuset-'+width+'-'+kind+'.png')});
  await popup.locator('[data-close-popup]').click();await popup.waitFor({state:'detached',timeout:15000});
 }
}
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const id of targets)for(const [width,height,mobile] of [[390,844,true],[1440,960,false]]){
  let context,page;
  const errors=[];
  try{
   context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'nb-NO'});
   await context.addInitScript(()=>{
     localStorage.setItem('hg_onboarding_shown_v1','1');
     localStorage.setItem('HG_TEST_MODE','1');
   });
   page=await context.newPage();
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(base+'/index.html?hgTest=1#/place/'+id,{waitUntil:'domcontentloaded',timeout:80000});
   await page.waitForFunction(target=>window.__HG_APP_READY__===true
     && window.__HG_ROUTER_STARTED__===true
     && document.querySelector('#placeCard')?.dataset.currentPlaceId===target,
     id,{timeout:85000});
   await page.waitForFunction(()=>document.querySelector('#pcQuizCardContent .pc-rendered-quiz-card')
     && document.querySelector('#pcFrontCardFlip')?.classList.contains('has-quiz-card'),
     null,{timeout:50000});
   assert.equal(await page.locator('#pcQuizCardContent li').count(),10,id+'/'+width+' QuizCard count');
   await page.waitForFunction(()=>{const img=document.querySelector('#pcFrontImage');
     return img?.complete && img.naturalWidth>0;},null,{timeout:55000});
   const title=await page.locator('#pcTitle').innerText();
   assert.ok(title.trim(),id+'/'+width+' missing PlaceCard title');
   if(mobile){
     const overflow=await page.locator('#pcTitle').evaluate(el=>el.scrollWidth>el.clientWidth+3);
     assert.ok(!overflow,id+' mobile title overflow');
   }
   if(id==='tollpakkhuset') await checkTollpakkhusetPhotos(page,placesById.get(id),mobile,width);
   await page.locator('#placeCard').screenshot({path:path.join(reportDir,id+'-'+width+'-placecard.png')});
   const flip=page.locator('#pcFrontCardFlip'),bb=await flip.boundingBox();
   assert.ok(bb,id+'/'+width+' flip control not visible');
   const quizFlip=page.locator(".pc-photo-quiz-flip");
   if(mobile)await quizFlip.tap({timeout:14000});else await quizFlip.click({timeout:14000});
   await page.waitForFunction(()=>document.querySelector('#pcFrontCardFlip')?.classList.contains('is-flipped'),null,{timeout:15000});
   // Wait for the actual 420 ms CSS flip to complete before the real pointer click.
   await page.waitForTimeout(530);
   await page.locator('#pcQuizExpandBtn').click({timeout:14000});
   await page.locator('#pcQuizExpanded').waitFor({state:'visible',timeout:15000});
   assert.equal(await page.locator('#pcQuizExpandedContent li').count(),10,id+' expanded quizcard missing answers');
   await page.locator('#pcQuizExpandedClose').click();
   await page.locator('#pcQuiz').click({timeout:16000});
   await page.waitForFunction(target=>location.hash.startsWith('#/quiz/'+target),id,{timeout:30000});
   // The route changes before a cold fullquiz has loaded its first question.
   const firstEnabledAnswer=page.locator('#quizModal #quizChoices button:enabled').first();
   await firstEnabledAnswer.waitFor({state:'visible',timeout:85000}).catch(async error=>{
    const state=await page.evaluate(()=>({
     question:document.querySelector('#quizQuestion')?.textContent?.trim(),
     answers:document.querySelectorAll('#quizChoices button').length,
     enabledAnswers:document.querySelectorAll('#quizChoices button:enabled').length
    }));
    throw new Error('Fullquiz did not show an enabled answer: '+JSON.stringify(state),{cause:error});
   });
   const question=(await page.locator('#quizQuestion').innerText()).trim();
   const sourceQ=quizById.get(id).get(question);
   assert.ok(sourceQ,id+' displayed quiz question absent from registered fullquiz: '+question);
   const choices=await page.locator('#quizChoices button').allTextContents();
   assert.ok(choices.some(text=>text.includes(sourceQ.answer)),id+' correct answer missing from app');
   assert.deepEqual(errors,[],id+'/'+width+' JavaScript errors in PlaceCard/quiz');
   await page.goto(base+'/fagverk-sted.html?place='+id,{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>document.getElementById('fagverkPlaceContent')?.hidden===false,null,{timeout:45000});
   assert.ok(await page.locator('#fagverkPlaceUnfinished').isHidden(),id+' Fagverk fallback active');
   assert.ok(await page.locator('#fagverkPlaceArticleSection').isVisible(),id+' Fagverk article absent');
   assert.ok(await page.locator('#fagverkPlaceError').isHidden(),id+' Fagverk rendered error');
   if(id==='tollpakkhuset'){
    const place=placesById.get(id);
    await page.waitForFunction(src=>{const img=document.querySelector('#fagverkPlaceImage');return img?.complete&&img.naturalWidth===1536&&img.currentSrc.endsWith('/'+src);},place.image,{timeout:20000});
    for(const field of ['image','frontImage']){
     const m=place[field+'Meta'];
     const credit=page.locator('main .hg-active-photo-credit').filter({has:page.locator('a[href="'+m.sourcePage+'"]')});
     assert.equal(await credit.count(),1,'exact Fagverk photo source row '+field);
     assert.ok(await credit.isVisible(),'Fagverk photo source unavailable '+field);
     assert.ok((await credit.innerText()).includes(m.creator)&& (await credit.innerText()).includes(m.transformation));
     assert.equal(await credit.getByRole('link',{name:m.license,exact:true}).getAttribute('href'),m.licenseUrl);
    }
   }
   assert.deepEqual(errors,[],id+'/'+width+' JavaScript errors in app');
   results.push({id,width,status:'passed',question});
   console.log('PASS',id,width,'PlaceCard/photo/QuizCard/fullquiz/Fagverk');
  }catch(e){
   const message=String(e?.stack||e).slice(0,2000);
   results.push({id,width,status:'failed',message});
   console.error('FAIL',id,width,message);
   if(page)await page.screenshot({path:path.join(reportDir,id+'-'+width+'-failure.png'),fullPage:true,timeout:12000}).catch(()=>{});
  }finally{await page?.close().catch(()=>{});await context?.close().catch(()=>{});}
 }
}finally{
 await browser?.close().catch(()=>{});
 await new Promise(resolve=>server.close(resolve));
 fs.writeFileSync(path.join(reportDir,'results.json'),JSON.stringify({targets:IDS,results},null,2)+'\n');
}
const failures=results.filter(x=>x.status==='failed');
console.log(JSON.stringify({targets:IDS,checks:results.length,passed:results.length-failures.length,failed:failures.length}));
assert.equal(results.length,12);
assert.equal(failures.length,0,failures.map(x=>x.id+'/'+x.width+': '+x.message).join('\n'));
