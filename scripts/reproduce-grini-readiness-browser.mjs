import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

// Diagnostic only: extract the actual current preflight predicates and
// application popup/gallery code from this checkout. Never changes runtime.
const test = fs.readFileSync('scripts/verify-grini-collections-browser.mjs','utf8');
const raw = test.match(/\(\{ count, collections \}\) => \{[\s\S]+?\n\s*\},\n\s*\{ count: expectedUiCollections/);
assert.ok(raw,'actual collection-readiness predicate is present');
const collection = raw[0].slice(0,raw[0].lastIndexOf(',\n'));
const popupRootSource = test.indexOf("const popupRoot = page.locator('.hg-popup.placecard-round-popup.visible');");
const imageStart = test.indexOf('await page.waitForFunction(', popupRootSource) + 'await page.waitForFunction('.length;
const imageEnd = test.indexOf(',null,{timeout:30000});', imageStart);
assert.ok(popupRootSource >= 0 && imageEnd > imageStart, 'actual popup image readiness predicate is present');
const images = test.slice(imageStart, imageEnd);
const supplementSource = test.match(/const supplement=popupRoot\.locator\('\[data-collection-supplement="people-relations"\]'\);\s*assert\.equal\(await supplement\.count\(\),1,'Canonical relation supplement must remain'\);/);
assert.ok(supplementSource, 'original canonical relation assertion has not been removed');
const checkSupplement = new Function('assert','popupRoot', 'return (async () => {'+supplementSource[0]+'})()');
const popup = fs.readFileSync('js/ui/popup-utils.js','utf8');
const start=popup.indexOf('function makePopup(html,'), end=popup.indexOf('// 2b. HJELPERE FOR QUIZ',start);
assert.ok(start>=0&&end>start,'native generator is present');
const make=popup.slice(start,end);
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const page=await browser.newPage();
 await page.setContent('<!doctype html><body></body>');
 const pop = await page.evaluate(({make,images})=>{
   let pending=[];
   window.requestAnimationFrame=f=>{pending.push(f);return pending.length;};
   window.tUI=(_,fallback)=>fallback;window.currentPopup=null;
   window.closePopup=()=>document.querySelectorAll('.hg-popup').forEach(n=>n.remove());
   (0,eval)(make);
   window.makePopup('<section data-collection-supplement="people-relations"><a class="hg-rel-source-link">1</a><a class="hg-rel-source-link">2</a></section>','placecard-round-popup');
   const evaluate=()=>({ready:eval(images)(),visible:document.querySelectorAll('.hg-popup.placecard-round-popup.visible').length,supplement:document.querySelectorAll('.hg-popup.placecard-round-popup.visible [data-collection-supplement="people-relations"]').length});
   const before=evaluate(); for(const cb of pending.splice(0))cb(performance.now()); const after=evaluate();
   return {before,after};
 },{make,images});
 console.log('NATIVE_POPUP',JSON.stringify(pop));
 // The real supplement assertion must reject absent or duplicate data even
 // once a popup is visible; a readiness wait must not mask either regression.
 const popupRoot=page.locator('.hg-popup.placecard-round-popup.visible');
 await checkSupplement(assert,popupRoot);
 await page.evaluate(()=>document.querySelector('.hg-popup.visible [data-collection-supplement]').remove());
 await assert.rejects(()=>checkSupplement(assert,popupRoot),{code:'ERR_ASSERTION'});
 await page.evaluate(()=>{for(let i=0;i<2;i++){const el=document.createElement('section');el.dataset.collectionSupplement='people-relations';document.querySelector('.hg-popup.visible').append(el);}});
 await assert.rejects(()=>checkSupplement(assert,popupRoot),{code:'ERR_ASSERTION'});
 console.log('MISSING_AND_DUPLICATE_SUPPLEMENT_REJECTED');
 const brand=await browser.newPage();
 await brand.setContent('<!doctype html><style>.pc-round{width:80px;height:80px;display:block}#placeCard[data-pc-editorial-rounds="1"] [data-pc-editorial-source="1"]{display:none}</style><div id="placeCard" data-current-place-id="grini_fangeleir" data-collection-mode="place-card-collections-v2" data-collection-count="1"><div class="pc-icons-quad"><button class="pc-round" id="pcBrandsIcon" data-collection-id="brands" data-collection-item-count="1"><img src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'1\' height=\'1\'/%3E"></button></div><div data-hg-place-sheet-shell="1" data-place-id="grini_fangeleir"><div class="pc-sheet-canonical-about"><div class="hg-place-longread"><p>Historie om Baker Hansen.</p></div></div></div></div>');
 const b=await brand.evaluate(collection=>{
  const input={count:1,collections:[{id:'brands',iconId:'pcBrandsIcon'}]};
  const predicate=eval(collection),card=document.querySelector('#placeCard'),icon=document.querySelector('#pcBrandsIcon');
  const measure=()=>({ready:predicate(input),brandInEditorialAbout:!!document.querySelector('#placeCard .pc-sheet-canonical-about [data-pc-editorial-round="pcBrandsIcon"] button.pc-editorial-round-button')?.getBoundingClientRect().width,brandSourceHidden:getComputedStyle(icon).display==='none'});
  const before=measure();
  // Reproduce canonical transition separately from the old non-editorial
  // readiness predicate; this fixture does not claim a production UI bug.
  card.classList.add('is-unified-place','is-place-sheet-direct');
  const transitioning=measure();
  const slot=document.createElement('div');slot.dataset.pcEditorialRound='pcBrandsIcon';const action=document.createElement('button');action.className='pc-editorial-round-button';action.append(icon.querySelector('img').cloneNode());slot.append(action);card.querySelector('.pc-sheet-canonical-about').append(slot);
  icon.dataset.pcEditorialSource='1';card.dataset.pcEditorialRounds='1';const after=measure();
  return {before,transitioning,after};
 },collection);
 console.log('NATIVE_COLLECTION_PREDICATE',JSON.stringify(b));
 assert.deepEqual({popup:pop,brand:b},{
  popup:{before:{ready:false,visible:0,supplement:0},after:{ready:true,visible:1,supplement:1}},
  brand:{before:{ready:false,brandInEditorialAbout:false,brandSourceHidden:false},transitioning:{ready:false,brandInEditorialAbout:false,brandSourceHidden:false},after:{ready:true,brandInEditorialAbout:true,brandSourceHidden:true}}
 },'Grini readiness must reject both premature states and accept the completed native UI');
 console.log('READINESS_AND_NEGATIVE_SUPPLEMENT_REGRESSIONS_PASS');
}finally{await browser.close();}
