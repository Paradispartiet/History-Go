#!/usr/bin/env node
// Rockefeller v1: real native app, no mocked DataHub, PlaceCard, images, or Fagverk.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const id = 'rockefeller';
const data = JSON.parse(fs.readFileSync('data/runtime/place-open/rockefeller.json','utf8'));
const collection = JSON.parse(fs.readFileSync('data/quizcards/musikk/topp10_musikk_oslo_v1_batch01.json','utf8'));
const card = collection.cards.find(c => c.targetId === id);
assert.ok(card && card.questions.length === 10);
assert.deepEqual(data.people.map(person=>person.id).sort(),["joachim_nielsen", "mari_boine", "morten_harket", "sigrid"]);
assert.ok(data.people.find(person=>person.id==='sigrid').source_urls.includes('https://www.rockefeller.no/events/sigrid/1CTnLH2QHc'),'Fourth canonical profile retains actual source receipt');
assert.equal(data.place.fagverk?.status,'curated');
const out = 'artifacts/rockefeller-v1-app-qa';
fs.mkdirSync(out,{recursive:true});

const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2'};
const server = http.createServer((req,res) => {
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file = path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('Not found');return}
  res.writeHead(200,{'content-type':mime[path.extname(file).toLowerCase()]||'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const reports=[];
let browser;
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for (const width of [390,1440]) {
  const viewport={width,height:width===390?844:1000};
  const context=await browser.newContext({viewport,isMobile:width===390,hasTouch:width===390});
  await context.addInitScript(()=>{
   localStorage.setItem('hg_onboarding_shown_v1','1');
   localStorage.setItem('HG_TEST_MODE','1');
  });
  const page=await context.newPage();
  const pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  const entry={place_id:id,width,checks:[]};
  try {
   await page.goto(base+'/index.html?hgTest=1#/place/'+id,{waitUntil:'domcontentloaded',timeout:75000});
   await page.waitForFunction(id=>window.__HG_APP_READY__===true && window.__HG_ROUTER_STARTED__===true && document.getElementById('placeCard')?.dataset?.currentPlaceId===id,id,{timeout:75000});
   // Open again using the actual shipped PlaceCard API to ensure stable hydration.
   await page.evaluate(place=>window.openPlaceCard(place),data.place);
   await page.waitForFunction(()=>document.getElementById('pcFrontImage')?.complete && document.getElementById('pcFrontImage')?.naturalWidth>0,null,{timeout:25000});
   const photo=await page.locator('#pcFrontImage').evaluate(img=>({src:img.currentSrc||img.src,width:img.naturalWidth,height:img.naturalHeight}));
   assert.ok(photo.src.includes('rockefeller_portrait.webp'),'Wrong Rockefeller portrait');
   entry.checks.push('Portrait WebP decoded in real PlaceCard');

   await page.waitForFunction(title=>{const el=document.getElementById('pcQuizCardContent');return !el?.hidden && el?.querySelector('h3')?.textContent===title && el.querySelectorAll('.pc-rendered-quiz-list > li').length===10},card.title,{timeout:20000});
   const flip=page.locator('#pcFrontCardFlip');
   await page.evaluate(()=>document.querySelector('#hgOnboardingModal .hg-onb-close')?.click());
   // The photo opens full-size; the separate public QuizCard control flips the card.
   const publicFlip=page.locator('#placeCard .pc-photo-quiz-flip');
   await publicFlip.waitFor({state:'visible',timeout:20000});
   await publicFlip.click({timeout:20000});
   assert.equal(await flip.evaluate(el=>el.classList.contains('is-flipped')),true);
   await page.locator('#pcQuizExpandBtn').click({timeout:20000});
   const expanded=page.locator('#pcQuizExpanded');
   assert.equal(await expanded.evaluate(el=>el.hidden),false);
   const list=await page.locator('#pcQuizExpandedContent .pc-rendered-quiz-list > li').allTextContents();
   assert.equal(list.length,10);
   for(const [i,q] of card.questions.entries())assert.ok(list[i].includes(q.question),q.sourceQuestionId);
   const keys=await page.locator('#pcQuizExpandedContent .pc-rendered-quiz-answer-key').textContent();
   for(const q of card.questions)assert.ok(keys.includes(q.answer),q.sourceQuestionId+' answer');
   await expanded.screenshot({path:path.join(out,'rockefeller-quizcard-'+width+'.png')});
   entry.checks.push('Real card flip and ten QuizCard questions');

   await page.keyboard.press('Escape');
   assert.equal(await expanded.evaluate(el=>el.hidden),true);
   const peopleSource=page.locator('#pcPeopleIcon');
   // The public inline control mirrors its canonical backing preview. A
   // decoded portrait is required when one exists; the intentional emoji
   // fallback is valid only when no canonical portrait asset is available.
   const portraitCandidates=data.people.flatMap(p=>[p.cardImage,p.imageCard,p.image]).filter(Boolean);
   const availablePortraits=portraitCandidates.filter(src=>/^https?:\/\//i.test(src)||fs.existsSync(path.resolve(root,src.replace(/^\/+/,''))));
   // Compact preview has no adjacent attribution or full-image framing.
   const eligiblePreviewCandidates=data.people.filter(p=>p.imageMeta?.adjacentCredit!==true&&p.imageMeta?.preserveFullImage!==true).flatMap(p=>[p.cardImage,p.imageCard,p.image]).filter(Boolean);
   const availablePreviewPortraits=eligiblePreviewCandidates.filter(src=>availablePortraits.includes(src));
   await page.waitForFunction(({expected,hasPortrait})=>{
     const card=document.getElementById('placeCard');
     const source=document.getElementById('pcPeopleIcon');
     if(!source||source.hidden||source.getAttribute('aria-hidden')==='true'||source.dataset.collectionItemCount!==String(expected))return false;
     if(card?.classList.contains('is-place-sheet-direct')&&card.classList.contains('is-unified-place')){
       const inline=card.querySelector('[data-pc-editorial-round="pcPeopleIcon"] button.pc-editorial-round-button');
       const rect=inline?.getBoundingClientRect();
       if(!(inline instanceof HTMLButtonElement)||!(rect?.width>0&&rect?.height>0))return false;
       const heading=inline.querySelector('.pc-editorial-people-title');
       const description=inline.querySelector('.pc-editorial-person-context');
       if(!heading?.textContent?.endsWith(' · '+expected)||inline.getAttribute('aria-label')!=='Åpne '+heading.textContent||!description?.textContent?.trim()||inline.getAttribute('aria-describedby')!==description.id)return false;
       const original=source.querySelector(':scope > img');
       const photo=inline.querySelector(':scope > img');
       if(original)return original.complete&&original.naturalWidth>0&&photo instanceof HTMLImageElement&&photo.complete&&photo.naturalWidth>0&&photo.src===original.src;
       const symbol=source.querySelector('.pc-round-emoji')?.textContent;
       return !hasPortrait&&Boolean(symbol)&&!photo&&inline.querySelector(':scope > span[aria-hidden="true"]')?.textContent===symbol;
     }
     const rect=source.getBoundingClientRect();return rect.width>0&&rect.height>0;
   },{expected:data.people.length,hasPortrait:availablePreviewPortraits.length>0},{timeout:25000});
   const actualPreview=await peopleSource.evaluate(el=>el.querySelector(':scope > img')?'portrait':'symbol');
   if(actualPreview==='symbol')assert.equal(availablePreviewPortraits.length,0,'An available unprotected portrait must not silently become a fallback');
   entry.checks.push('Contextual People control: '+actualPreview+'; count '+data.people.length+'; missing canonical portrait paths '+portraitCandidates.filter(p=>!availablePortraits.includes(p)).join(', '));
   assert.equal(await peopleSource.getAttribute('aria-hidden'),'false');
   const editorial=await page.locator('#placeCard').evaluate(card=>card.classList.contains('is-place-sheet-direct')&&card.classList.contains('is-unified-place'));
   const people=editorial?page.locator('[data-pc-editorial-round="pcPeopleIcon"] button.pc-editorial-round-button'):peopleSource;
   await people.waitFor({state:'visible',timeout:15000});
   await people.click({timeout:15000});
   const popup=page.locator('.hg-popup.placecard-round-popup.visible');
   await popup.waitFor({state:'visible',timeout:15000});
   const pplText=await popup.textContent();
   for(const name of ['Mari Boine','Joachim Nielsen','Morten Harket','Sigrid'])assert.ok(pplText.includes(name),name+' not present in People popup');
   entry.checks.push('People preview opens four source-verified canonical person links');
   await page.screenshot({path:path.join(out,'rockefeller-placecard-'+width+'.png'),fullPage:true});
   await popup.locator('[data-close-popup]').click({timeout:10000});
   assert.equal(pageErrors.length,0,'JS errors on PlaceCard: '+pageErrors.join(' | '));

   const fag=await context.newPage();
   const fagErrors=[];
   fag.on('pageerror',e=>fagErrors.push(e.message));
   try {
    await fag.goto(base+'/fagverk-sted.html?place='+id,{waitUntil:'domcontentloaded',timeout:75000});
    await fag.waitForFunction(()=>document.getElementById('fagverkPlaceContent')?.hidden===false,null,{timeout:45000});
    assert.ok((await fag.locator('#fagverkPlaceTitle').innerText()).includes('Rockefeller'));
    assert.equal(await fag.locator('#fagverkPlaceArticle > *').count(),3);
    assert.ok((await fag.locator('#fagverkPlaceQuestions li').count())>=4);
    assert.ok((await fag.locator('#fagverkPlaceLenses a').count())>=3);
    assert.ok((await fag.locator('#fagverkPlaceChapters a').count())>=2);
    assert.ok(await fag.locator('#fagverkPlaceUnfinished').isHidden());
    assert.ok(await fag.locator('#fagverkPlaceError').isHidden());
    assert.equal(fagErrors.length,0,'Fagverk JavaScript errors: '+fagErrors.join(' | '));
    await fag.screenshot({path:path.join(out,'rockefeller-fagverk-'+width+'.png'),fullPage:true});
    entry.checks.push('Native Fagverk page, article, lenses and live chapters');
   } finally { await fag.close(); }
   entry.status='PASS';
   console.log('PASS Rockefeller '+width+'px: '+entry.checks.join(', '));
  } catch(err) {
   entry.status='FAIL';
   entry.error=String(err?.stack||err);
   await page.screenshot({path:path.join(out,'rockefeller-failed-'+width+'.png'),fullPage:true}).catch(()=>{});
   console.error('FAIL Rockefeller '+width+'px: '+entry.error);
  } finally {
   reports.push(entry);
   await context.close();
  }
 }
} finally {
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({scope:'Real app on 390 and 1440; no mocks; fullquiz separately',reports},null,2)+'\n');
}
assert.deepEqual(reports.map(r=>r.status),['PASS','PASS'],'Both viewports must pass Rockefeller PlaceCard/Fagverk QA');
