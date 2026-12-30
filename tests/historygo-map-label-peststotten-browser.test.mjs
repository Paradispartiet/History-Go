import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

// Prospective activation QA; this test must run in the actual app against
// approved Peststøtten artwork, and prove the adjacent neighbor stays tappable.
const scope = new Map([['peststotten_krist_kirkegard','bilder/kart/steder/peststotten_krist_kirkegard-v1.webp']]);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
const root=process.cwd();
const rows=JSON.parse(fs.readFileSync(path.join(root,'data/places/places_index.json'),'utf8'));
const registry=JSON.parse(fs.readFileSync(path.join(root,'data/places/map-logos.json'),'utf8'));
for(const [id,src] of scope) {
  assert.equal(registry.approved.find(row=>row.placeId===id)?.src,src);
  assert.ok(fs.statSync(path.join(root,src)).size>1000);
}
test('Peststøtten and Gamle Deichman remain separately tappable in the real app map', {timeout:300000}, async (t)=>{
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
          for(const [id,art] of scope) for(const zoom of [16,18]) {
            const row=rows.find(r=>r.id===id);assert.ok(row);
            // Navigate through the actual map route, which hides and clears
            // the previous PlaceCard. No synthetic card or click handler.
            await page.evaluate(()=>window.HGAppRouter.toMap({replace:true}));
            await page.waitForFunction(()=>location.hash==='#/map'&&(document.getElementById('placeCard')?.getAttribute('aria-hidden')==='true'||!document.getElementById('placeCard')?.dataset.currentPlaceId),null,{timeout:20000});
            const nearby=rows.filter(r=>Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&Math.hypot((r.lat-row.lat)*111195,(r.lon-row.lon)*111195*Math.cos(row.lat*Math.PI/180))<700);
            await page.evaluate(({nearby,row,zoom})=>{
              const map=window.HGMap.getMap();
              window.HGMap.setMarkerMode('dots');
              const adjacent=nearby.find(r=>r.id==='gamle_deichman');map.jumpTo({center:[(row.lon+adjacent.lon)/2,(row.lat+adjacent.lat)/2],zoom});
              window.HGMap.setPlaces(nearby);
              window.HGMap.refreshMarkers();
            },{nearby,row,zoom});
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
            console.log('ACTUAL_GOLD_MAP_TAP_PASS',view.tag,id,art,nearby.length,zoom);
            // Return to the map, set the same viewport and center as the artwork test,
            // let real marker selection settle, then tap the true neighbor anchor.
            await page.evaluate(()=>window.HGAppRouter.toMap({replace:true}));
            await page.waitForFunction(()=>location.hash==='#/map'&&(document.getElementById('placeCard')?.getAttribute('aria-hidden')==='true'||!document.getElementById('placeCard')?.dataset.currentPlaceId),null,{timeout:20000});
            const street=nearby.find(r=>r.id==='gamle_deichman');assert.ok(street);
            await page.evaluate(({nearby,row,zoom})=>{
              const map=window.HGMap.getMap();
              window.HGMap.setMarkerMode('dots');const adjacent=nearby.find(r=>r.id==='gamle_deichman');map.jumpTo({center:[(row.lon+adjacent.lon)/2,(row.lat+adjacent.lat)/2],zoom});
              window.HGMap.setPlaces(nearby);window.HGMap.refreshMarkers();
            },{nearby,row,zoom});
            await page.waitForFunction(({id,art})=>{
              const marker=document.querySelector('.hg-place-detail-marker[data-place-id="'+id+'"]');
              const img=marker?.querySelector('img[data-place-map-logo="1"]');
              return marker?.classList.contains('has-place-illustration')&&img?.getAttribute('src')===art&&img.complete&&img.naturalWidth>0&&getComputedStyle(img).display!=='none'&&img.getBoundingClientRect().width>0;
            },{id,art},{timeout:30000});
            await page.waitForFunction(()=>!window.HGMap.getMap().isMoving(),null,{timeout:15000});
            await page.waitForTimeout(800);
            const probe=()=>page.evaluate(({street,id})=>{
              const map=window.HGMap.getMap(), c=map.getCanvas().getBoundingClientRect(),
                point=map.project([street.lon,street.lat]), x=c.left+point.x,y=c.top+point.y,
                art=document.querySelector('.hg-place-detail-marker[data-place-id="'+id+'"]'),
                a=art?.getBoundingClientRect(), el=document.elementFromPoint(x,y);
              const rect = node => { const r=node?.getBoundingClientRect();return r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom}:null; };
              const stack=document.elementsFromPoint(x,y).slice(0,6).map(n=>({tag:n.tagName,id:n.id,cls:String(n.getAttribute('class')||''),placeId:n.closest('[data-place-id]')?.dataset?.placeId||null}));
              return {x,y,pointHit:el?.closest?.('[data-place-id]')?.dataset?.placeId||null,
                styleControlHit:!!el?.closest?.('.hg-map-style-toggle'),
                zoom:map.getZoom(),
                stack, viewport:{width:innerWidth,height:innerHeight},canvas:rect(map.getCanvas()),footer:rect(document.querySelector('.app-footer')),header:rect(document.querySelector('.site-header')),
                insideArt:!!a&&x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom,
                outsideCanvas:x<c.left||x>c.right||y<c.top||y>c.bottom};
            },{street,id});
            let hit=await probe();
            // Prove the original, unchanged camera does not put the neighbor
            // in the illustration's hitbox, even if a fixed map control
            // happens to cover that geographic point on a short display.
            const assertSeparate = hit => {
              assert.equal(hit.insideArt,false,'Neighbor anchor intersects actual Peststøtten hitbox');
              assert.equal(hit.outsideCanvas,false,'Neighbor anchor outside real map viewport');
              assert.notEqual(hit.pointHit,id,'Neighbor anchor is covered by artwork hit target');
              assert.ok(Math.abs(hit.zoom-zoom)<0.001,'Camera zoom changed');
            };
            assertSeparate(hit);
            console.log('ACTUAL_ADJACENT_NEIGHBOR_HIT_PROBE',view.tag,zoom,JSON.stringify(hit));
            if (hit.styleControlHit) {
              // The fixed style toggle belongs to the real map UI and must
              // keep its pointer area. Pan only the viewport, not place
              // coordinates or marker layout, just as a user would.
              assert.equal(view.tag,'mobile','Unexpected fixed control overlap on desktop');
              await page.evaluate(()=>window.HGMap.getMap().panBy([0,80],{duration:0}));
              await page.waitForFunction(()=>!window.HGMap.getMap().isMoving(),null,{timeout:15000});
              await page.waitForTimeout(800);
              hit=await probe();
              assertSeparate(hit);
              assert.equal(hit.styleControlHit,false,'Neighbor is still covered by map style toggle');
              console.log('ACTUAL_ADJACENT_NEIGHBOR_AFTER_PAN',view.tag,zoom,JSON.stringify(hit));
            }
            assert.equal(hit.pointHit,'gamle_deichman','Projected point must hit the real neighboring marker');
            if(view.mobile)await page.touchscreen.tap(hit.x,hit.y);else await page.mouse.click(hit.x,hit.y);
            await page.waitForFunction(()=>{const card=document.getElementById('placeCard');return card?.dataset.currentPlaceId==='gamle_deichman'&&card.getAttribute('aria-hidden')!=='true';},null,{timeout:30000});
            console.log('ACTUAL_ADJACENT_NEIGHBOR_TAP_PASS',view.tag,zoom,hit);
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
