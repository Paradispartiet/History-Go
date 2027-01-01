import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

// Diagnostic only: extract the actual current preflight predicates and
// application popup/gallery code from this checkout. Never changes runtime.
const test = fs.readFileSync('scripts/verify-grini-collections-browser.mjs','utf8');
const raw = test.match(/\(\{ count, collections \}\) => \{[\s\S]+?\n\s*\},\n\s*\{ count: expectedUiCollections/);
assert.ok(raw,'actual collection-readiness predicate is present');
const collection = raw[0].slice(0,raw[0].lastIndexOf(',\n'));
const images = test.match(/\(\)=>\[\.\.\.document\.querySelectorAll\('\.hg-popup\.placecard-round-popup\.visible img'\)\]\.every\(img=>img\.complete&&img\.naturalWidth>0\)/);
assert.ok(images,'actual popup image-readiness predicate is present');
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
 },{make,images:images[0]});
 console.log('NATIVE_POPUP',JSON.stringify(pop));
 // Confirm that actual current test's old predicate accepts the empty set,
 // while the canonical supplement is already attached but not visible.
 assert.deepEqual(pop.before,{ready:true,visible:0,supplement:0});
 assert.deepEqual(pop.after,{ready:true,visible:1,supplement:1});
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
 assert.deepEqual(b.before,{ready:true,brandInEditorialAbout:false,brandSourceHidden:false});
 assert.deepEqual(b.transitioning,{ready:false,brandInEditorialAbout:false,brandSourceHidden:false});
 assert.deepEqual(b.after,{ready:true,brandInEditorialAbout:true,brandSourceHidden:true});
 console.log('CONFIRMED_TWO_PREMATURE_READINESS_MODES; diagnostic only, not a production fix');
}finally{await browser.close();}
