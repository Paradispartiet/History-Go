import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd();
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
const key='hg_appearance_v1';
const paper='rgb(248, 245, 237)',raised='rgb(255, 253, 247)';
test('History Go opt-in paper mode preserves default dark, map, responsive navigation and persistence',{timeout:240000},async t=>{
 const server=http.createServer((req,res)=>{
  let n;try{n=decodeURIComponent(new URL(req.url,'http://local').pathname);}catch{res.writeHead(400).end();return;}
  const f=path.resolve(root,'.'+(n==='/'?'/index.html':n));
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[path.extname(f).toLowerCase()]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/index.html?hgTest=1#/map';
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'],...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
  for(const [width,height] of [[320,700],[390,844],[1440,960]]) await t.test(`${width}px`,async()=>{
   const mobile=width<=520;
   const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'nb-NO'});
   try{
    await context.addInitScript(()=>{localStorage.setItem('hg_onboarding_shown_v1','1');localStorage.setItem('HG_TEST_MODE','1');localStorage.setItem('hg_lang','nb');localStorage.setItem('hg_map_marker_mode','dots');});
    const page=await context.newPage();
    const ready=()=>page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&window.HGMap?.getMap?.(),null,{timeout:60000});
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});await ready();
    const state=()=>page.evaluate(()=>{
     const h=document.querySelector('.site-header'),f=document.querySelector('.app-footer'),m=document.querySelector('#map'),menu=document.querySelector('#headerMenuButton'),c=document.getElementById('placeCard');
     const bounds=e=>{const x=e.getBoundingClientRect();return {x:x.x,y:x.y,w:x.width,h:x.height,right:x.right,bottom:x.bottom};};
     const color=e=>getComputedStyle(e).backgroundColor;
     const map=window.HGMap.getMap();
     return {appearance:document.documentElement.dataset.hgAppearance||'dark',header:color(h),footer:color(f),menu:bounds(menu),h:bounds(h),f:bounds(f),map:bounds(m),filter:getComputedStyle(m).filter,style:map.getStyle()?.layers?.map(l=>l.id),card:color(c),pageWidth:innerWidth};
    });
    const dark=await state();assert.equal(dark.appearance,'dark');assert.equal(dark.header,'rgb(0, 0, 0)');assert.equal(dark.footer,'rgb(0, 0, 0)');
    const openMenu=async()=>{if(!await page.locator('#headerMenuPanel').isVisible())await page.locator('#headerMenuButton').click();};
    if(mobile)await openMenu();
    const toggle=page.locator('[data-hg-appearance-toggle]:visible');assert.equal(await toggle.count(),1);
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');assert.ok((await toggle.boundingBox()).width>=44);
    if(mobile)await toggle.tap();else await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'paper');
    const light=await state();assert.equal(light.appearance,'paper');assert.equal(light.header,raised);assert.equal(light.footer,raised);
    assert.deepEqual(light.map,dark.map);assert.deepEqual(light.style,dark.style);assert.equal(light.filter,dark.filter);
    assert.equal(light.h.h,dark.h.h);assert.equal(light.f.h,dark.f.h);assert.ok(light.menu.right<=width+1&&light.menu.x>=0);
    assert.equal(await page.locator('.app-footer').evaluate(n=>{const probe=document.createElement('span');probe.style.color='var(--hg-toolbar-text)';n.append(probe);const color=getComputedStyle(probe).color;probe.remove();return color;}),'rgb(36, 31, 24)');
    const profileLines=await page.locator('#miniProfile').evaluate(n=>{
      const box=id=>{const e=n.querySelector(id);if(!e||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return {y:r.y,b:r.bottom,h:r.height};};
      return {name:box('#miniName'),stats:box('#miniStats'),cloud:box('#historygoCloudSaveStatus')};
    });
    if(profileLines.name&&profileLines.stats&&profileLines.cloud){
      assert.ok(profileLines.name.b<=profileLines.stats.y+2&&profileLines.stats.b<=profileLines.cloud.y+2,JSON.stringify(profileLines));
    }

    if(mobile){assert.equal(await page.locator('#headerMenuPanel').evaluate(n=>getComputedStyle(n).backgroundColor),raised);await page.locator('#headerMenuButton').click();}
    await page.evaluate(()=>window.HGAppRouter.toPlace('bjorvika',{replace:true}));
    await page.waitForFunction(()=>{const c=document.getElementById('placeCard');return c?.dataset.currentPlaceId==='bjorvika'&&c.getAttribute('aria-hidden')!=='true'&&getComputedStyle(c).transform==='none';},null,{timeout:30000});
    assert.equal(await page.locator('#placeCard .pc-body').evaluate(n=>getComputedStyle(n).backgroundColor),paper);
    const ink=await page.locator('#pcDesc').evaluate(n=>getComputedStyle(n).color);assert.equal(ink,'rgb(36, 31, 24)');
    assert.equal(await page.locator('#pcHeaderImage').evaluate(n=>getComputedStyle(n).filter),'none');
    // The card becomes visible before the asynchronous Fagverk/reading/source
    // owners hydrate and reveal their nav buttons. Keep the same five-button
    // requirement, but wait for the actual Bjørvika section navigation.
    await page.waitForFunction(()=>{
      const nav=document.querySelector('#placeCard > [data-hg-place-sheet-nav="1"]');
      return nav?.dataset.placeId==='bjorvika'&&nav.querySelectorAll('button:not([hidden])').length>=5;
    },null,{timeout:30000});
    assert.ok(await page.locator('#placeCard > [data-hg-place-sheet-nav="1"] button:not([hidden])').count()>=5);
    if(process.env.HG_APPEARANCE_SCREENSHOTS==='1')await page.screenshot({path:`historygo-paper-${width}.png`});
    await page.waitForFunction(()=>document.querySelector('#pcPeopleList [data-person="ellen_de_vibe"]')&&typeof window.showPlaceCardRoundPopup==='function',null,{timeout:30000});
    // The canonical editorial People preview is a readable image with context,
    // including in optional paper mode, and opens the same canonical directory.
    const peoplePreview=page.locator('[data-pc-editorial-round="pcPeopleIcon"] .pc-editorial-round-button');
    await peoplePreview.waitFor({state:'visible',timeout:30000});
    const peopleContext=peoplePreview.locator('.pc-editorial-person-context');
    await peopleContext.waitFor({state:'visible'});
    assert.ok((await peopleContext.textContent()).trim().length>0);
    assert.equal(await peopleContext.evaluate(n=>getComputedStyle(n).color),'rgb(36, 31, 24)');
    assert.equal(await peoplePreview.locator('.pc-editorial-people-title').evaluate(n=>getComputedStyle(n).color),'rgb(36, 31, 24)');
    if(mobile)await peoplePreview.tap();else await peoplePreview.click();
    const peopleModal=page.locator('.pc-round-popup-people');
    await peopleModal.waitFor({state:'visible',timeout:15000});
    await page.waitForTimeout(300);
    assert.equal(await peopleModal.locator('.pc-person-name').first().evaluate(n=>getComputedStyle(n).color),'rgb(36, 31, 24)');
    assert.equal(await page.locator('.hg-popup:has(.pc-round-popup-people) .hg-popup-inner').evaluate(n=>getComputedStyle(n).backgroundColor),raised);
    if(process.env.HG_APPEARANCE_SCREENSHOTS==='1')await page.screenshot({path:`historygo-paper-people-${width}.png`});
    await page.locator('.hg-popup:has(.pc-round-popup-people) [data-close-popup]').click();

    await page.reload({waitUntil:'domcontentloaded'});await ready();
    assert.equal((await state()).appearance,'paper');
    if(mobile)await openMenu();
    await page.locator('[data-hg-appearance-toggle]:visible').click();
    assert.equal((await state()).appearance,'dark');assert.equal((await state()).header,dark.header);assert.equal((await state()).footer,dark.footer);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'dark');
    console.log('HISTORYGO_APPEARANCE_PASS',width,dark.header,light.header,light.f.h,'map remaining unchanged');
   }finally{await context.close();}
  });
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
