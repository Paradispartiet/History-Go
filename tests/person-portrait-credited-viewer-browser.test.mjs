import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
// The real person popup and image viewer, with a deterministic synthetic
// geometric test asset. No live account, network request or portrait data.
test('credited portrait shows whole source and direct image tap preserves credit in viewer', {timeout:90000}, async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{for(const width of [390,768,1440])await t.test(String(width),async()=>{
  const page=await browser.newPage({viewport:{width,height:980},hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.setContent('<!doctype html><html lang="nb"><body class="hg-app"><div id="placeCard" class="is-unified-place is-place-sheet-direct" data-current-place-id="credit-place" aria-hidden="false"><div class="pc-sheet-shell"></div></div></body></html>');
   for(const name of ['theme','base','layout','popups','person-popup-v2','place-card-magazine'])await page.addStyleTag({path:'css/'+name+'.css'});
   await page.evaluate(()=>{window.showPersonPopup=()=>{};window.makePopup=(html,cls)=>{const p=document.createElement('div');p.className='hg-popup '+cls;p.innerHTML='<div class="hg-popup-inner">'+html+'</div>';document.body.append(p);};});
   await page.addScriptTag({path:'js/ui/person-popup-v2.js'});await page.addScriptTag({path:'js/ui/place-card-image-viewer.js'});
   await page.evaluate(()=>window.showPersonPopup({id:'test',name:'Testperson',image:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="425" height="624"><rect width="425" height="624" fill="#a68c72"/><rect x="360" y="590" width="55" height="28" fill="#222"/></svg>'),imageMeta:{adjacentCredit:true,preserveFullImage:true,credit:'Photo: Test / Wikimedia',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',sourcePage:'https://commons.wikimedia.org/wiki/File:Test.jpg',caption:'Testbilde, ikke fra stedet'}}));
   const figure=page.locator('.hg-person-credited-portrait');const image=figure.locator('img');await image.evaluate(i=>i.decode());
   assert.equal(await image.evaluate(i=>getComputedStyle(i).objectFit),'contain');
   assert.match(await figure.locator('figcaption').innerText(),/Photo: Test \/ Wikimedia/);
   const zoom=figure.locator('.pc-photo-expand');await zoom.waitFor({state:'visible',timeout:3000});
   assert.equal(await zoom.evaluate(b=>b.children.length),0);
   await zoom.tap();const viewer=page.locator('#pcImageViewer');await viewer.waitFor({state:'visible',timeout:3000});
   const full=viewer.locator('img');await full.evaluate(i=>i.decode());assert.deepEqual(await full.evaluate(i=>[i.naturalWidth,i.naturalHeight]),[425,624]);
   const cap=viewer.locator('p');assert.match(await cap.innerText(),/Photo: Test \/ Wikimedia/);assert.match(await cap.innerText(),/CC BY-SA 4\.0/);
   assert.equal(await cap.locator('a').first().getAttribute('href'),'https://commons.wikimedia.org/wiki/File:Test.jpg');
   assert.equal(await cap.locator('a').last().getAttribute('href'),'https://creativecommons.org/licenses/by-sa/4.0/');
   await viewer.getByText('Lukk').tap();await viewer.waitFor({state:'hidden'});assert.deepEqual(errors,[]);
  }finally{await page.close();}
 });}finally{await browser.close();}
});
