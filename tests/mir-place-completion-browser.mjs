#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {chromium} from 'playwright';
const root=process.cwd(),id='mir_grunerlokka_lufthavn';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const place=read(`data/places/subkultur/oslo/places_subkultur/${id}.json`);
const runtime=read(`data/runtime/place-open/${id}.json`);
assert.deepEqual(runtime.place.objects,place.objects);
assert.equal(runtime.place.frontImage,place.frontImage);
assert.deepEqual(place.place_card_profile.collection_ids,['objects']);
assert.equal(place.objects.length,2);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('not found');return;}
 res.writeHead(200,{'content-type':mime[path.extname(file).toLowerCase()]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port,output='artifacts/mir-fagverk-browser/placecard';fs.mkdirSync(output,{recursive:true});
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const [label,width,height,mobile] of [['mobile',390,844,true],['desktop',1440,1000,false]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'nb-NO',reducedMotion:'reduce'});
  await context.addInitScript(()=>{localStorage.setItem('hg_onboarding_shown_v1','1');localStorage.setItem('HG_TEST_MODE','1');});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try{
   await page.goto(base+`/index.html?hgTest=1#/place/${id}`,{waitUntil:'domcontentloaded',timeout:90000});
   await page.waitForFunction(id=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&document.querySelector('#placeCard')?.dataset.currentPlaceId===id,id,{timeout:90000});
   await page.waitForFunction(()=>{const image=document.querySelector('#pcFrontImage');return image?.complete&&image.naturalHeight>image.naturalWidth&&image.naturalWidth>0;},null,{timeout:45000});
   await page.waitForFunction(()=>document.querySelector('#pcFrontCardFlip')?.classList.contains('has-quiz-card')&&document.querySelector('#pcQuizCardContent .pc-rendered-quiz-card'),null,{timeout:45000});
   const visitState=()=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>/visit/i.test(k)).sort().map(k=>[k,localStorage.getItem(k)])));
   const before=await visitState();
   const profile=await page.locator('#placeCard').evaluate(el=>({mode:el.dataset.collectionMode,count:Number(el.dataset.collectionCount)}));
   assert.equal(profile.mode,'place-card-collections-v2');assert.equal(profile.count,1);
   const flip=page.locator('#pcFrontCardFlip');await flip.scrollIntoViewIfNeeded();await page.locator(".pc-photo-quiz-flip").click();assert.equal(await flip.evaluate(e=>e.classList.contains('is-flipped')),true);
   assert.match(await page.locator('#pcQuizCardContent').innerText(),/MIR/);
   await flip.click();assert.equal(await flip.evaluate(e=>e.classList.contains('is-flipped')),false);
   const icon=page.locator('#pcObjectsIcon');assert.equal(await icon.getAttribute('data-collection-id'),'objects');assert.equal(Number(await icon.getAttribute('data-collection-item-count')),2);
   // The current PlaceCard renders a visible editorial control; the
   // canonical source icon remains hidden and owns its collection data.
   const inline=page.locator('[data-pc-editorial-round="pcObjectsIcon"] button.pc-editorial-round-button');
   const gallery=page.locator('[data-pc-round-gallery-item="pcObjectsIcon"]');
   const control=inline.or(gallery).or(icon).filter({visible:true}).first();
   const collectionLabel=control.locator(":scope > span:last-child");
   await (await collectionLabel.isVisible()?collectionLabel:control).click({timeout:20000});
   const popup=page.locator('.hg-popup.placecard-round-popup.visible');await popup.waitFor({state:'visible',timeout:20000});
   const body=await popup.innerText();assert.match(body,/Nord Stage 3/);assert.match(body,/Technics/);assert.match(body,/Illustrasjon/);
   await page.waitForFunction(paths=>{const imgs=[...document.querySelectorAll('.hg-popup.placecard-round-popup.visible img')];return paths.every(p=>imgs.some(i=>(i.currentSrc||i.src).includes(p)&&i.complete&&i.naturalWidth>0));},place.objects.map(x=>x.image),{timeout:30000});
   await page.screenshot({path:`${output}/${label}-objects.png`,fullPage:true});await page.keyboard.press('Escape');await popup.waitFor({state:'hidden',timeout:10000});
   assert.deepEqual(await visitState(),before,'Opening/reading/flip must not create a physical visit');
   assert.deepEqual(errors,[],'Unexpected page errors');
   await page.screenshot({path:`${output}/${label}-front.png`,fullPage:true});fs.writeFileSync(`${output}/${label}-result.json`,JSON.stringify({place_id:id,profile,objects:2,portrait_loaded:true,quizcard_flip:'PASS',visit_state_unchanged:true,errors},null,2));
   console.log('PASS: MIR PlaceCard — '+label);
  }catch(error){fs.writeFileSync(`${output}/${label}-failure.json`,JSON.stringify({message:String(error),errors,url:page.url()},null,2));await page.screenshot({path:`${output}/${label}-failure.png`,fullPage:true}).catch(()=>{});throw error;}
  finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
