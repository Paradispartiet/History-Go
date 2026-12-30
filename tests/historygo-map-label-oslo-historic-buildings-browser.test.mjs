import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

// Prospective activation QA; this test must run in the actual app against
// approved Oslo historic building artwork and prove the nearby existing gold neighbor stays tappable.
const scope = new Map([['radmannsgarden_og_anatomibygget','bilder/kart/steder/radmannsgarden_og_anatomibygget-v1.webp'],['gronland_politistasjon','bilder/kart/steder/gronland_politistasjon-v1.webp']]);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
const root=process.cwd();
const rows=JSON.parse(fs.readFileSync(path.join(root,'data/places/places_index.json'),'utf8'));
const registry=JSON.parse(fs.readFileSync(path.join(root,'data/places/map-logos.json'),'utf8'));
for(const [id,src] of scope) {
  assert.equal(registry.approved.find(row=>row.placeId===id)?.src,src);
  assert.ok(fs.statSync(path.join(root,src)).size>1000);
}
test('Oslo historic building illustrations and the adjacent existing gold neighbor remain independently tappable', {timeout:300000}, async (t)=>{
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
          for(const [id,art] of scope) for(const zoom of [16,17]) {
            const neighborId=id==='gronland_politistasjon'?'gronland_basarene':'gamle_radhus';
            const row=rows.find(r=>r.id===id);assert.ok(row);
            // Navigate through the actual map route, which hides and clears
            // the previous PlaceCard. No synthetic card or click handler.
            await page.evaluate(()=>window.HGAppRouter.toMap({replace:true}));
            await page.waitForFunction(()=>location.hash==='#/map'&&(document.getElementById('placeCard')?.getAttribute('aria-hidden')==='true'||!document.getElementById('placeCard')?.dataset.currentPlaceId),null,{timeout:20000});
            const nearby=rows.filter(r=>Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&Math.hypot((r.lat-row.lat)*111195,(r.lon-row.lon)*111195*Math.cos(row.lat*Math.PI/180))<700);
            await page.evaluate(({nearby,row,zoom,neighborId})=>{
              const map=window.HGMap.getMap();
              window.HGMap.setMarkerMode('dots');
              const adjacent=nearby.find(r=>r.id===neighborId);map.jumpTo({center:adjacent?[(row.lon+adjacent.lon)/2,(row.lat+adjacent.lat)/2]:[row.lon,row.lat],zoom});
              window.HGMap.setPlaces(nearby);
              window.HGMap.refreshMarkers();
            },{nearby,row,zoom,neighborId});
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
            if (!neighborId) continue;
            // Return to the map, set the same viewport and center as the artwork test,
            // let real marker selection settle, then tap the true neighbor anchor.
            await page.evaluate(()=>window.HGAppRouter.toMap({replace:true}));
            await page.waitForFunction(()=>location.hash==='#/map'&&(document.getElementById('placeCard')?.getAttribute('aria-hidden')==='true'||!document.getElementById('placeCard')?.dataset.currentPlaceId),null,{timeout:20000});
            const street=nearby.find(r=>r.id===neighborId);assert.ok(street);
            await page.evaluate(({nearby,row,zoom,neighborId})=>{
              const map=window.HGMap.getMap();
              window.HGMap.setMarkerMode('dots');const adjacent=nearby.find(r=>r.id===neighborId);map.jumpTo({center:adjacent?[(row.lon+adjacent.lon)/2,(row.lat+adjacent.lat)/2]:[row.lon,row.lat],zoom});
              window.HGMap.setPlaces(nearby);window.HGMap.refreshMarkers();
            },{nearby,row,zoom,neighborId});
            await page.waitForFunction(({id,art})=>{
              const marker=document.querySelector('.hg-place-detail-marker[data-place-id="'+id+'"]');
              const img=marker?.querySelector('img[data-place-map-logo="1"]');
              return marker?.classList.contains('has-place-illustration')&&img?.getAttribute('src')===art&&img.complete&&img.naturalWidth>0&&getComputedStyle(img).display!=='none'&&img.getBoundingClientRect().width>0;
            },{id,art},{timeout:30000});
            await page.waitForFunction(()=>!window.HGMap.getMap().isMoving(),null,{timeout:15000});
            await page.waitForTimeout(800);
            const hit=await page.evaluate(({street,id})=>{
              const map=window.HGMap.getMap(), c=map.getCanvas().getBoundingClientRect(),
                point=map.project([street.lon,street.lat]), x=c.left+point.x,y=c.top+point.y,
                art=document.querySelector('.hg-place-detail-marker[data-place-id="'+id+'"]'),
                a=art?.getBoundingClientRect(), el=document.elementFromPoint(x,y);
              return {x,y,pointHit:el?.closest?.('[data-place-id]')?.dataset?.placeId||null,
                insideArt:!!a&&x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom,
                outsideCanvas:x<c.left||x>c.right||y<c.top||y>c.bottom};
            },{street,id});
            assert.equal(hit.insideArt,false,'Neighbor anchor intersects actual target illustration hitbox');
            assert.equal(hit.outsideCanvas,false,'Neighbor anchor outside real map viewport');
            assert.notEqual(hit.pointHit,id,'Neighbor anchor is covered by artwork hit target');
            if(view.mobile)await page.touchscreen.tap(hit.x,hit.y);else await page.mouse.click(hit.x,hit.y);
            await page.waitForFunction((neighborId)=>{const card=document.getElementById('placeCard');return card?.dataset.currentPlaceId===neighborId&&card.getAttribute('aria-hidden')!=='true';},neighborId,{timeout:30000});
            console.log('ACTUAL_ADJACENT_NEIGHBOR_TAP_PASS',view.tag,neighborId,zoom,hit);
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
