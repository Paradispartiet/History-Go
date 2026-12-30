import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
const root=process.cwd();
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
test('actual Bjørvika PlaceCard dock is a thin row of accessible icons including Kilder', {timeout:180000}, async t=>{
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
     const nav=page.locator('#placeCard > [data-hg-place-sheet-nav="1"]');
     assert.equal(await nav.count(),1);
     const geo=await nav.evaluate(n=>{
      const b=n.getBoundingClientRect(),c=n.parentElement.getBoundingClientRect(),body=n.parentElement.querySelector('.pc-body').getBoundingClientRect(),f=document.querySelector('.app-footer').getBoundingClientRect();
      const buttons=[...n.querySelectorAll('button:not([hidden])')].map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el),p=getComputedStyle(el,'::before');return {id:el.dataset.hgPlaceSheetJump,label:el.textContent.trim(),fontSize:s.fontSize,textDecoration:s.textDecorationLine,h:r.height,w:r.width,y:r.y,glyph:p.display,mask:p.maskImage||p.webkitMaskImage,glyphSize:p.height};});
      return {h:b.height,top:b.top,bottom:b.bottom,cardBottom:c.bottom,bodyBottom:body.bottom,appFooterTop:f.top,buttons,scroll:n.scrollWidth,client:n.clientWidth};
     });
     assert.ok(geo.h>=44&&geo.h<=50,'compact one-row dock '+JSON.stringify(geo));
     assert.ok(Math.abs(geo.bottom-geo.cardBottom)<2,'dock attached to card bottom');
     assert.ok(geo.bodyBottom<=geo.top+2&&geo.bottom<=geo.appFooterTop+1,'not overlapping reading or app footer');
     assert.ok(geo.buttons.length>=5,'Bjørvika retains actual sections');
     assert.ok(geo.buttons.every(b=>b.label&&b.fontSize==='0px'&&b.textDecoration==='none'&&b.h>=44&&b.w>=44&&b.glyph==='block'&&b.mask.includes('data:image/svg+xml')&&b.glyphSize==='22px'&&Math.abs(b.y-geo.buttons[0].y)<1),JSON.stringify(geo));
     assert.ok(geo.scroll>=geo.client,'horizontal overflow remains available');
     const sources=nav.getByRole('button',{name:'Kilder',exact:true});
     assert.equal(await sources.count(),1,'Kilder retains accessible name');
     if(view.mobile)await sources.tap();else await sources.click();
     const dialog=page.locator('#placeCard > dialog.pc-sheet-sources[open]');
     await dialog.waitFor({state:'visible',timeout:15000});
     await dialog.locator('[data-hg-place-sources-close]').click();
     await dialog.waitFor({state:'hidden',timeout:15000});
     const history=nav.getByRole('button',{name:'Historie',exact:true});
     assert.equal(await history.count(),1);
     if(view.mobile)await history.tap();else await history.click();
     await page.waitForFunction(()=>document.getElementById('placeCard')?.classList.contains('is-section-reading'),null,{timeout:15000});
     console.log('ACTUAL_BJORVIKA_COMPACT_DOCK_PASS',view.width,geo.h,geo.buttons.map(b=>b.id).join(','),'sources and History route OK');
    } finally {await context.close();}
   });
  }
 } finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
