import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import http from 'node:http';
import {collectionPreviewEvidence} from '../scripts/lib/grini-collection-preview.mjs';

const svgBody='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="purple"/></svg>';
const args={iconId:'pcPeopleIcon',selector:'#placeCard [data-pc-editorial-round="pcPeopleIcon"] button.pc-editorial-round-button',editorial:true};

test('a decoded visible editorial portrait is the preview; hidden lazy canonical source is identity only', async () => {
 const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'image/svg+xml','cache-control':'no-store','access-control-allow-origin':'*'});setTimeout(()=>res.end(svgBody),100)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const SVG='http://127.0.0.1:'+server.address().port+'/portrait.svg';
 let browser;
 try {
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.setContent(`<div id="placeCard"><div class="pc-sheet-canonical-about"><span data-pc-editorial-round="pcPeopleIcon"><button class="pc-editorial-round-button"><img width="32" height="32" src="${SVG}"></button></span></div></div>`);
  await page.locator('button img').evaluate(img=>img.decode());
  // Recreate the observed timing boundary: the visible source-matched image is decoded,
  // while the canonical round remains display:none and begins lazy loading.
  const observed=await page.evaluate(src=>{
   const div=document.createElement('div');div.id='pcPeopleIcon';div.style.display='none';
   const img=document.createElement('img');img.className='pc-person-img';img.loading='lazy';img.crossOrigin='anonymous';img.src=src;div.append(img);document.querySelector('#placeCard').append(div);
   return {canonicalReady:img.complete&&img.naturalWidth>0,visibleReady:document.querySelector('button img').complete&&document.querySelector('button img').naturalWidth>0};
  },SVG);
  assert.equal(observed.visibleReady,true);
  assert.equal(observed.canonicalReady,false,'fixture must reproduce the pending hidden source');
  const evidence=await page.evaluate(collectionPreviewEvidence,args);
  assert.equal(evidence?.loaded,true,'decoded visible image must pass independently of hidden source readiness');
  assert.equal(evidence?.naturalWidth,32);
  assert.equal(evidence?.src,SVG);
  await page.locator('#pcPeopleIcon img').evaluate(img=>{img.src='data:image/svg+xml,wrong'});
  assert.equal(await page.evaluate(collectionPreviewEvidence,args),null,'mismatched source must fail');
  await page.locator('#pcPeopleIcon img').evaluate((img,src)=>{img.src=src},SVG);
  await page.locator('button').evaluate(btn=>{btn.style.display='none'});
  assert.equal(await page.evaluate(collectionPreviewEvidence,args),null,'hidden action must fail');
  await page.locator('button').evaluate(btn=>{btn.style.display='block'});
  await page.locator('button img').evaluate(img=>{img.style.visibility='hidden'});
  assert.equal(await page.evaluate(collectionPreviewEvidence,args),null,'hidden portrait must fail even if button is visible');
  await page.locator('button img').evaluate(img=>{img.style.visibility='visible'});
  await page.locator('button img').evaluate(img=>{img.src='data:image/png;base64,broken'});
  await page.locator('#pcPeopleIcon img').evaluate(img=>{img.src='data:image/png;base64,broken'});
  await page.waitForFunction(()=>document.querySelector('button img').complete);
  assert.equal(await page.evaluate(collectionPreviewEvidence,args),null,'broken visible image must fail');
  await page.locator('#pcPeopleIcon').evaluate((e,src)=>{e.style.display='block';e.querySelector('img').loading='eager';e.querySelector('img').src=src;},SVG);
  await page.locator('#pcPeopleIcon img').evaluate(img=>img.decode());
  assert.equal((await page.evaluate(collectionPreviewEvidence,{iconId:'pcPeopleIcon',selector:'#pcPeopleIcon',editorial:false}))?.loaded,true,'visible canonical round still passes');
 } finally {await browser?.close(); await new Promise(resolve=>server.close(resolve))}
});
