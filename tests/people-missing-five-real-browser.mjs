#!/usr/bin/env node
// Exact owner-approved repair: actual application, actual runtime and actual
// original bytes at three viewport widths on a loopback browser only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const root=process.cwd();
const manifest=JSON.parse(fs.readFileSync('data/people/missing_portraits_20270102.json','utf8'));
const out=process.env.PORTRAIT_BROWSER_REPORT_DIR || 'artifacts/people-missing-five-real-browser';
fs.mkdirSync(out,{recursive:true});
const places=Object.fromEntries(['blaa','rockefeller'].map(id=>[id,JSON.parse(fs.readFileSync('data/runtime/place-open/'+id+'.json','utf8'))]));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('Not found');return;}
 res.writeHead(200,{'content-type':mime[path.extname(file).toLowerCase()]||'application/octet-stream'});
 fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
let browser;const results=[];
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,768,1440]) {
  const context=await browser.newContext({viewport:{width,height:width===390?844:1000},isMobile:width===390,hasTouch:width!==1440});
  await context.addInitScript(()=>{localStorage.setItem('hg_onboarding_shown_v1','1');localStorage.setItem('HG_TEST_MODE','1');});
  try {
   for(const [placeId,data] of Object.entries(places)) {
    const cases=manifest.repairs.filter(r=>data.people.some(p=>p.id===r.personId));
    for(const r of cases) {
     const page=await context.newPage();const errors=[];
     page.on('pageerror',e=>errors.push(e.message));
     try {
      await page.goto(base+'/index.html?hgTest=1#/place/'+placeId,{waitUntil:'domcontentloaded',timeout:75000});
      await page.waitForFunction(id=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&document.getElementById('placeCard')?.dataset?.currentPlaceId===id,placeId,{timeout:75000});
      await page.evaluate(place=>window.openPlaceCard(place),data.place);
      await page.evaluate(()=>document.querySelector('#hgOnboardingModal .hg-onb-close')?.click());
      const source=page.locator('#pcPeopleIcon');
      await page.waitForFunction(expected=>{const node=document.getElementById('pcPeopleIcon');return node&&!node.hidden&&node.getAttribute('aria-hidden')!=='true'&&node.dataset.collectionItemCount===String(expected)},data.people.length,{timeout:25000});
      const smallImage=await source.evaluate(el=>el.querySelector(':scope > img')?.getAttribute('src')||'');
      for(const restricted of manifest.repairs.filter(x=>x.adjacentCredit||x.preserveFullImage))assert.ok(!smallImage.endsWith(restricted.imagePath)&&!smallImage.endsWith(restricted.cardImagePath),'captionless corner used a protected portrait');
      const editorial=await page.locator('#placeCard').evaluate(c=>c.classList.contains('is-place-sheet-direct')&&c.classList.contains('is-unified-place'));
      const open=editorial?page.locator('[data-pc-editorial-round="pcPeopleIcon"] button.pc-editorial-round-button'):source;
      await open.waitFor({state:'visible',timeout:25000});await open.click({timeout:15000});
      const popup=page.locator('.hg-popup.placecard-round-popup.visible');await popup.waitFor({state:'visible',timeout:15000});
      const row=popup.locator('button[data-person="'+r.personId+'"]');
      await row.waitFor({state:'visible',timeout:15000});
      const photo=row.locator('img.pc-person-img');
      await photo.scrollIntoViewIfNeeded();await photo.evaluate(img=>img.decode());
      const actualCard=await photo.evaluate(img=>({path:new URL(img.currentSrc||img.src).pathname,width:img.naturalWidth,height:img.naturalHeight}));
      assert.ok(actualCard.path.endsWith('/'+r.cardImagePath),r.personId+' card path');
      assert.deepEqual([actualCard.width,actualCard.height],r.paddedCard?[780,780]:[r.width,r.height]);
      if(r.adjacentCredit) assert.ok((await row.locator('.pc-person-photo-credit').innerText()).includes(r.credit),'adjacent card credit missing');
      await row.click({timeout:15000});
      const person=page.locator('.hg-person-popup-v2').filter({has:page.getByRole('heading',{name:r.personName,exact:true})});
      await person.waitFor({state:'visible',timeout:15000});
      const portrait=person.locator('[data-person-hero-image]');
      await portrait.evaluate(img=>img.decode());
      assert.deepEqual(await portrait.evaluate(i=>[i.naturalWidth,i.naturalHeight]),[r.width,r.height]);
      assert.ok((await portrait.evaluate(i=>new URL(i.currentSrc||i.src).pathname)).endsWith('/'+r.imagePath),'profile must show actual original');
      // Ordinary portraits keep source/license in the existing profile source
      // section; flagged portraits additionally require visible adjacent credit.
      assert.ok(await person.locator('a[href="'+r.commonsPage+'"]').count()>0,'profile source link missing');
      assert.ok(await person.locator('a[href="'+r.licenseUrl+'"]').count()>0,'profile license link missing');
      assert.ok((await person.textContent()).includes(r.credit),'profile credit missing');
      if(r.adjacentCredit){
        const fig=person.locator('.hg-person-credited-portrait');
        assert.ok((await fig.locator('figcaption').innerText()).includes(r.credit));
        if(r.preserveFullImage)assert.equal(await portrait.evaluate(i=>getComputedStyle(i).objectFit),'contain');
        const zoom=fig.locator('.pc-photo-expand');await zoom.waitFor({state:'visible',timeout:10000});
        if(width!==1440)await zoom.tap();else await zoom.click();
        const viewer=page.locator('#pcImageViewer');await viewer.waitFor({state:'visible',timeout:10000});
        const full=viewer.locator('img');await full.evaluate(i=>i.decode());
        assert.deepEqual(await full.evaluate(i=>[i.naturalWidth,i.naturalHeight]),[r.width,r.height]);
        assert.ok((await full.evaluate(i=>new URL(i.currentSrc||i.src).pathname)).endsWith('/'+r.imagePath),'viewer source not exact original');
        assert.ok((await viewer.locator('p').innerText()).includes(r.credit),'viewer credit missing');
        await viewer.screenshot({path:path.join(out,r.personId+'-viewer-'+width+'.png')});
      } else await person.screenshot({path:path.join(out,r.personId+'-profile-'+width+'.png')});
      assert.deepEqual(errors,[],r.personId+' browser errors');
      results.push({personId:r.personId,placeId,width,original:r.imagePath,card:r.cardImagePath,adjacentCredit:r.adjacentCredit,preserveFullImage:r.preserveFullImage,status:'pass'});
     } catch(error) {
      results.push({personId:r.personId,placeId,width,status:'fail',error:String(error),errors});
      await page.screenshot({path:path.join(out,r.personId+'-failure-'+width+'.png'),fullPage:true}).catch(()=>{});
      throw error;
     } finally {await page.close();}
    }
   }
  } finally {await context.close();}
 }
 assert.equal(results.length,15);
 console.log('Exact five original portraits, rights and full-image viewer: 15/15 real browser cases');
} finally {
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(results,null,2)+'\n');
 if(browser)await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
