import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

// Exercise the existing real application locally, not a mock MapLibre map.
// These nine individually source-reviewed motifs are now approved artwork.
const scope = new Map([
  ['myntgatakvartalet','bilder/kart/steder/myntgatakvartalet-v3.webp'],
  ['klingenberg_kino','bilder/kart/steder/klingenberg_kino-v1.webp'],
  ['christiania_torv','bilder/kart/steder/christiania_torv-v1.webp'],
  ['vega_scene','bilder/kart/steder/vega_scene-v1.webp'],
  ['latter','bilder/kart/steder/latter-v1.webp'],
  ['chat_noir','bilder/kart/steder/chat_noir-v1.webp'],
  ['centralteatret','bilder/kart/steder/centralteatret-v1.webp'],
  ['nordic_black_theatre_cafeteatret','bilder/kart/steder/nordic_black_theatre_cafeteatret-v1.webp'],
  ['teater_manu','bilder/kart/steder/teater_manu-v1.webp'],
]);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
const root=process.cwd();
const rows=JSON.parse(fs.readFileSync(path.join(root,'data/places/places_index.json'),'utf8'));
const registry=JSON.parse(fs.readFileSync(path.join(root,'data/places/map-logos.json'),'utf8'));
for(const [id,src] of scope) {
  assert.equal(registry.approved.find(row=>row.placeId===id)?.src,src);
  assert.ok(fs.statSync(path.join(root,src)).size>1000);
}
test('reviewed gold artwork opens the exact PlaceCard from real app map on mobile and desktop', {timeout:300000}, async (t)=>{
  const server=http.createServer((request,response)=>{
    let name;
    try{name=decodeURIComponent(new URL(request.url,'http://local').pathname);}catch{response.writeHead(400).end();return;}
    const f=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){response.writeHead(404).end();return;}
    response.writeHead(200,{'content-type':types[path.extname(f).toLowerCase()]||'application/octet-stream'});
    fs.createReadStream(f).pipe(response);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
  try{
    for(const view of [{tag:'mobile',width:390,height:844,mobile:true},{tag:'desktop',width:1440,height:960,mobile:false}]){
      await t.test(view.tag,async()=>{
        const context=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.mobile,hasTouch:view.mobile,locale:'nb-NO'});
        const page=await context.newPage(),pageErrors=[];
        page.on('pageerror',e=>pageErrors.push(e.message));
        await context.addInitScript(()=>{localStorage.setItem('hg_onboarding_shown_v1','1');localStorage.setItem('HG_TEST_MODE','1');localStorage.setItem('hg_lang','nb');localStorage.setItem('hg_map_marker_mode','dots');});
        try{
          await page.goto(base+'/index.html?hgTest=1#/map',{waitUntil:'domcontentloaded',timeout:60000});
          await page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&window.HGMap?.getMap?.(),null,{timeout:60000});
          for(const [id,art] of scope) {
            const row=rows.find(r=>r.id===id);assert.ok(row);
            // Navigate through the actual map route, which hides and clears
            // the previous PlaceCard. No synthetic card or click handler.
            await page.evaluate(()=>window.HGAppRouter.toMap({replace:true}));
            await page.waitForFunction(()=>location.hash==='#/map'&&(document.getElementById('placeCard')?.getAttribute('aria-hidden')==='true'||!document.getElementById('placeCard')?.dataset.currentPlaceId),null,{timeout:20000});
            const nearby=rows.filter(r=>Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&Math.hypot((r.lat-row.lat)*111195,(r.lon-row.lon)*111195*Math.cos(row.lat*Math.PI/180))<700);
            await page.evaluate(({nearby,row})=>{
              const map=window.HGMap.getMap();
              window.HGMap.setMarkerMode('dots');
              map.jumpTo({center:[row.lon,row.lat],zoom:18});
              window.HGMap.setPlaces(nearby);
              window.HGMap.refreshMarkers();
            },{nearby,row});
            await page.waitForFunction(({id,art})=>{
              const marker=document.querySelector('.hg-place-detail-marker[data-place-id="'+id+'"]');
              const img=marker?.querySelector('img[data-place-map-logo="1"]');
              return marker?.classList.contains('has-place-illustration')&&img?.getAttribute('src')===art&&img.complete&&img.naturalWidth>0&&getComputedStyle(img).display!=='none'&&img.getBoundingClientRect().width>0;
            },{id,art},{timeout:30000});
            await page.waitForFunction(()=>!window.HGMap.getMap().isMoving(),null,{timeout:15000});
            // The real map suppresses accidental gesture clicks briefly after a zoom.
            await page.waitForTimeout(800);
            const marker=page.locator('.hg-place-detail-marker[data-place-id="'+id+'"]');
            if(view.mobile)await marker.tap({timeout:15000});else await marker.click({timeout:15000});
            await page.waitForFunction(({id,art})=>{
              const card=document.getElementById('placeCard'),img=card?.querySelector('.pc-map-logo');
              return card?.dataset.currentPlaceId===id&&card.getAttribute('aria-hidden')!=='true'&&img?.getAttribute('src')===art&&img.complete&&img.naturalWidth>0&&!img.hidden&&img.getBoundingClientRect().width>0;
            },{id,art},{timeout:30000});
            assert.equal(await page.locator('#placeCard .pc-map-logo').count(),1);
            assert.ok((await page.locator('#pcTitle').textContent()).trim().length);
            console.log('ACTUAL_GOLD_MAP_TAP_PASS',view.tag,id,art,nearby.length);
          }
        }catch(error){
          const diag=await page.evaluate(()=>({ready:window.__HG_APP_READY__,router:window.__HG_ROUTER_STARTED__,map:!!window.HGMap?.getMap?.(),placeId:document.getElementById('placeCard')?.dataset.currentPlaceId,markers:document.querySelectorAll('.hg-place-detail-marker').length,logos:document.querySelectorAll('.pc-map-logo').length,hash:location.hash,cardHidden:document.getElementById('placeCard')?.getAttribute('aria-hidden'),cardClass:document.getElementById('placeCard')?.className,mapZoom:window.HGMap?.getMap?.()?.getZoom?.(),activeArt:Array.from(document.querySelectorAll('.has-place-illustration')).map(e=>e.dataset.placeId)})).catch(()=>({}));
          console.error('ACTUAL_GOLD_MAP_TAP_FAILURE',view.tag,JSON.stringify(diag),pageErrors.slice(-5));
          throw error;
        }finally{await context.close();}
      });
    }
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
