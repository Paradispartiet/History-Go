import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
const root=process.cwd();
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
test('actual Bjørvika People directory keeps each person readable and opens their profile', {timeout:180000}, async t=>{
 const server=http.createServer((req,res)=>{
  let n;try{n=decodeURIComponent(new URL(req.url,'http://local').pathname);}catch{res.writeHead(400).end();return;}
  const f=path.resolve(root,'.'+(n==='/'?'/index.html':n));
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[path.extname(f).toLowerCase()]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
  for(const view of [{width:320,height:700,mobile:true},{width:390,height:844,mobile:true},{width:1440,height:960,mobile:false}]){
   await t.test(String(view.width),async()=>{
    const context=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.mobile,hasTouch:view.mobile,locale:'nb-NO'});
    await context.addInitScript(()=>{localStorage.setItem('hg_onboarding_shown_v1','1');localStorage.setItem('HG_TEST_MODE','1');localStorage.setItem('hg_lang','nb');localStorage.setItem('hg_map_marker_mode','dots');});
    const page=await context.newPage();
    try {
     await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?hgTest=1#/map',{waitUntil:'domcontentloaded',timeout:60000});
     await page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&window.HGMap?.getMap?.(),null,{timeout:60000});
     await page.evaluate(()=>window.HGAppRouter.toPlace('bjorvika',{replace:true}));
     await page.waitForFunction(()=>{
      const c=document.getElementById('placeCard'),n=c?.querySelector(':scope > [data-hg-place-sheet-nav="1"]');
      return c?.dataset.currentPlaceId==='bjorvika'&&c.getAttribute('aria-hidden')!=='true'&&getComputedStyle(c).transform==='none'&&n?.querySelector('[data-hg-place-sheet-jump="sources"]:not([hidden])')&&n?.querySelector('[data-hg-place-sheet-jump="history"]:not([hidden])');
     },null,{timeout:30000});
     await page.waitForFunction(()=>document.querySelector('#pcPeopleList [data-person="ellen_de_vibe"]')&&typeof window.showPlaceCardRoundPopup==='function',null,{timeout:30000});
     const ids=await page.locator('#pcPeopleList .pc-person[data-person]').evaluateAll(rows=>rows.map(r=>r.dataset.person));
     const icon=page.locator('#pcPeopleIcon');
     // The canonical round owner may be hidden by its editorial gallery. Invoke
     // its actual handler for that case, then use an unforced person tap.
     if(await icon.isVisible()) {if(view.mobile)await icon.tap();else await icon.click();}
     else await icon.evaluate(el=>el.click());
     const modal=page.locator('.pc-round-popup-people');
     await modal.waitFor({state:'visible',timeout:15000});
     await page.waitForTimeout(300);
     const seen=await modal.locator('.pc-person[data-person]').evaluateAll(rows=>rows.map(r=>r.dataset.person));
     assert.deepEqual(seen,ids,'the popup preserves the complete canonical person list');
     const geo=await modal.evaluate(el=>{
       const rect=n=>n.getBoundingClientRect();
       const person=el.querySelector('[data-person="ellen_de_vibe"]');
       const meta=person.querySelector('.pc-person-meta');
       return {row:rect(person).width,meta:rect(meta).width,hasImage:!!person.querySelector('.pc-person-img'),height:rect(person).height,overflow:el.querySelector('.pc-round-popup-body').scrollWidth-el.querySelector('.pc-round-popup-body').clientWidth};
     });
     assert.ok(geo.meta>=geo.row-(geo.hasImage?94:8)&&geo.overflow<=1,JSON.stringify(geo));
     if(view.mobile) assert.ok(geo.height<240,JSON.stringify(geo));
     const broken=await modal.locator('.pc-person-img').evaluateAll(imgs=>imgs.filter(img=>img.complete&&img.naturalWidth===0).every(img=>img.closest('.pc-person').classList.contains('is-portrait-unavailable')));
     assert.ok(broken,'failed portraits are hidden and full-width text remains');
     await page.screenshot({path:'people-directory-actual-'+view.width+'.png'});
     const target=modal.locator('[data-person="ellen_de_vibe"]');
     if(view.mobile)await target.tap();else await target.click();
     await page.waitForFunction(()=>!document.querySelector('.pc-round-popup-people')&&/Ellen de Vibe/i.test(document.body.innerText),null,{timeout:15000});
     console.log('ACTUAL_PEOPLE_DIRECTORY_PASS',view.width,seen.length,geo);
    } finally {await context.close();}
   });
  }
 } finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
