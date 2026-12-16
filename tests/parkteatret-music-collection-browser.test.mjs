import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const payload = JSON.parse(fs.readFileSync('data/runtime/place-open/parkteatret.json','utf8'));
const source = JSON.parse(fs.readFileSync('data/places/musikk/oslo/places_musikk/parkteatret.json','utf8'));
const place = payload.place;
assert.deepEqual(place.music_profile,source.music_profile);
assert.deepEqual(place.place_card_profile,source.place_card_profile);
const rows=[...place.music_profile.tracks,...place.music_profile.releases];
assert.equal(rows.length,29);
assert.equal(rows.reduce((n,r)=>n+r.knowledge_unit_ids.length,0),59);
assert.equal(new Set(rows.flatMap(r=>r.knowledge_unit_ids)).size,32);
const browser=await chromium.launch({headless:true});
try {
 for(const width of [375,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('https://parkteatret.test/**',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="placeCard" data-current-place-id="parkteatret"><div class="pc-body"><div class="pc-title-row"><div id="pcBadgesIcon"></div></div><div class="pc-icons-quad"></div><div id="pcPeopleList"></div><div id="pcBrandsList"></div></div></div><button id="pcQuiz">Ta quiz</button><div id="capture"></div></body></html>'});
   const file=path.resolve('.'+url.pathname);
   if(file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({contentType:file.endsWith('.svg')?'image/svg+xml':'application/octet-stream',body:fs.readFileSync(file)});
   return route.fulfill({status:404,body:'missing'});
  });
  await page.goto('https://parkteatret.test/');
  await page.evaluate(p=>{window.PLACES=[p];window.openPlaceCard=()=>{};window.showPlaceCardRoundPopup=x=>{window.__popup=x.title;document.getElementById('capture').innerHTML=x.html}},place);
  await page.addScriptTag({path:'js/ui/place-rounds-visual-collections.js'});
  await page.evaluate(()=>window.HGPlaceCardCollections.apply(window.PLACES[0]));
  assert.equal(await page.evaluate(()=>window.HGPlaceCardCollections.getItems(window.PLACES[0],'productions').length),29);
  await page.locator('#pcCategoryCollectionIcon').click();
  const capture=page.locator('#capture');
  assert.equal(await capture.locator('[data-visual-round-item]').count(),29);
  assert.equal(await capture.locator('[data-image-kind="editorial_information_graphic"]').count(),29);
  assert.equal(await capture.getByText('Redaksjonelt informasjonskort – ikke originalomslag',{exact:true}).count(),29);
  assert.equal(await capture.getByRole('link',{name:'Kilde til musikkopplysninger'}).count(),29);
  await page.waitForFunction(()=>[...document.querySelectorAll('#capture img')].every(x=>x.complete&&x.naturalWidth>0));
  assert.equal(await capture.locator('img').count(),29);
  assert.deepEqual(await capture.locator('[data-visual-round-item]').evaluateAll(xs=>xs.map(x=>x.dataset.visualRoundItem).sort()),rows.map(x=>x.id).sort());
  assert.equal(await page.locator('#pcQuiz').isVisible(),true);
  assert.deepEqual(errors,[]);
  fs.mkdirSync('parkteatret-music-browser-review',{recursive:true});
  await page.screenshot({path:'parkteatret-music-browser-review/music-'+width+'.png',fullPage:true});
  await page.close();
  console.log('PR-runtime collection renderer review passed at '+width+'px: 29 images, IDs, disclosures and source links');
 }
}finally{await browser.close()}
