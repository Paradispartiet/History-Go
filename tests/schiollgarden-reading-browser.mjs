import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),id='schiollgarden_prinsens_gate_26';
const source=JSON.parse(fs.readFileSync('data/lesespor/schiollgarden/lesespor_schiollgarden_by.json'));
const news=JSON.parse(fs.readFileSync('data/leksikon/places/oslo/by/leksikon_schiollgarden_nyhet_byggeprosjekt_2019.json'))[0];
assert.equal(source.items.length,2);
assert.deepEqual(JSON.parse(fs.readFileSync(`data/runtime/place-open/${id}.json`)).leksikon,[news]);
assert.deepEqual(JSON.parse(fs.readFileSync(`data/runtime/place-open/${id}.json`)).lesespor,source.items.map(x=>x));
const output='artifacts/schiollgarden-reading-browser';fs.mkdirSync(output,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
// On desktop Chromium the locator action can stall after scrolling even when
// the native target is visible, stable and unobstructed. The reading jump is
// fixed to the Place Sheet bottom navigation. Verify the exact native hit on
// consecutive samples, then dispatch a real mouse click (never DOM click/force).
async function desktopReadingJump(page) {
 const selector='#placeCard [data-hg-place-sheet-jump="reading"]';
 const deadline=Date.now()+30000;
 let previous=null,stable=0,last=null;
 while(Date.now()<deadline){
  last=await page.evaluate(selector=>{
   const nodes=document.querySelectorAll(selector);
   if(nodes.length!==1)return {ok:false,count:nodes.length};
   const el=nodes[0],r=el.getBoundingClientRect(),style=getComputedStyle(el);
   const x=r.left+r.width/2,y=r.top+r.height/2;
   const hit=x>=0&&x<innerWidth&&y>=0&&y<innerHeight?document.elementFromPoint(x,y):null;
   const enabled=!el.disabled&&el.getAttribute('aria-disabled')!=='true';
   return {ok:enabled&&style.visibility==='visible'&&style.display!=='none'&&Number(style.opacity)>0&&r.width>0&&r.height>0&&!!hit&&(hit===el||el.contains(hit)),x,y,w:r.width,h:r.height};
  },selector);
  const same=last.ok&&previous?.ok&&['x','y','w','h'].every(k=>Math.abs(last[k]-previous[k])<0.5);
  stable=same?stable+1:0;
  if(stable>=1){await page.mouse.click(last.x,last.y);return;}
  previous=last;
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 throw new Error('Desktop Reading jump was not a stable, visible native hit: '+JSON.stringify(last));
}

await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;const results=[];
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,820,1440]){
  const context=await browser.newContext({viewport:{width,height:1000},isMobile:width===390,hasTouch:width<1440,locale:'nb-NO'});
  await context.addInitScript(()=>{localStorage.setItem('hg_onboarding_shown_v1','1');localStorage.setItem('HG_TEST_MODE','1');});
  // The app must boot with the real, pinned MapLibre build. In CI serve the
  // integrity-checked npm distribution of the exact CDN version to eliminate
  // CDN availability as an unrelated failure of this reading-navigation test.
  const maplibreCache=process.env.HG_MAPLIBRE_CACHE_DIR;
  if(maplibreCache){
   for(const [name,mime] of [['maplibre-gl.js','text/javascript'],['maplibre-gl.css','text/css']]){
    const file=path.join(maplibreCache,name);
    assert.ok(fs.statSync(file).isFile(),'Pinned MapLibre asset missing: '+name);
    await context.route('https://unpkg.com/maplibre-gl@3.6.2/dist/'+name,route=>route.fulfill({path:file,contentType:mime}));
   }
  }
  // Sources were read independently. Intercept only outbound article responses
  // so this app navigation test does not depend on external server uptime.
  for(const item of source.items)await context.route(item.url,route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>External navigation probe</title>'}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(`http://127.0.0.1:${server.address().port}/index.html?hgTest=1#/place/${id}`,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(id=>!!window.__HG_APP_LOAD_ERROR__||(window.__HG_APP_READY__===true&&document.querySelector('#placeCard')?.dataset.currentPlaceId===id&&window.HGPlaceUnifiedSurface?.directStandardPlaces===true&&document.querySelector('#placeCard [data-hg-place-sheet-shell="1"]')?.dataset.placeId===id),id,{timeout:90000,polling:100});
   assert.equal(await page.evaluate(()=>window.__HG_APP_LOAD_ERROR__?.message??null),null,'App startup must succeed');
   if(width===1440)await desktopReadingJump(page);
   else await page.locator('#placeCard [data-hg-place-sheet-jump="reading"]').click();
   const panel=page.locator('#placeCard [data-hg-place-sheet-owner="reading"]');await panel.waitFor({state:'visible'});
   assert.equal(await panel.locator('.hg-place-reading-card').count(),2);
   const text=await panel.innerText();
   for(const item of source.items){
    assert.ok(text.includes(item.title));assert.ok(text.includes(item.publication));assert.ok(text.includes(String(item.year)));assert.ok(text.includes(item.relevance));
    if(item.author)assert.ok(text.includes(item.author));
    const link=panel.locator(`a[href="${item.url}"]`);assert.equal(await link.getAttribute('target'),'_blank');
    assert.match(await link.getAttribute('rel'),/noopener/);assert.match(await link.getAttribute('rel'),/noreferrer/);
    const [tab]=await Promise.all([context.waitForEvent('page'),link.click()]);await tab.waitForURL(item.url,{waitUntil:'domcontentloaded',timeout:20000});assert.equal(tab.url(),item.url);await tab.close();
   }
   await panel.scrollIntoViewIfNeeded();await page.screenshot({path:`${output}/reading-${width}.png`,fullPage:true,animations:'disabled'});
   await page.locator('#placeCard [data-hg-place-sheet-jump="news"]').click();
   const newsPanel=page.locator('#placeCard [data-hg-place-sheet-owner="news"]');await newsPanel.waitFor({state:'visible'});
   assert.equal(await newsPanel.locator('.pc-sheet-news-card').count(),1);
   const newsText=await newsPanel.innerText();assert.ok(newsText.includes('Gamle nyheter'));assert.ok(newsText.includes(news.title));assert.ok(newsText.includes(news.date));assert.ok(newsText.includes(news.summary.one_liner));
   const geometry=await newsPanel.evaluate(panel=>{
    const card=panel.querySelector('.pc-sheet-news-card'),owner=document.querySelector('#placeCard');
    const bounds=card.getBoundingClientRect(),outer=owner.getBoundingClientRect();
    const overflowingText=[...card.children].flatMap(el=>{
     const range=document.createRange();range.selectNodeContents(el);
     return [...range.getClientRects()].filter(r=>r.left<bounds.left-1||r.right>bounds.right+1).map(r=>({left:r.left,right:r.right}));
    });
    return {scrollWidth:card.scrollWidth,clientWidth:card.clientWidth,left:bounds.left,right:bounds.right,outerLeft:outer.left,outerRight:outer.right,overflowingText};
   });
   assert.ok(geometry.scrollWidth<=geometry.clientWidth+1,'News card has horizontal text overflow: '+JSON.stringify(geometry));
   assert.ok(geometry.left>=geometry.outerLeft-1&&geometry.right<=geometry.outerRight+1,'News card leaves PlaceCard bounds');
   assert.deepEqual(geometry.overflowingText,[],'Every title, paragraph and source label must wrap inside the card');
   const sourceLink=newsPanel.locator(`a[href="${news.sources[0].url}"]`);await sourceLink.click({trial:true});
   await newsPanel.scrollIntoViewIfNeeded();await page.screenshot({path:`${output}/news-${width}.png`,fullPage:true,animations:'disabled'});
   assert.deepEqual(errors,[]);results.push({width,items:source.items.map(x=>x.id),visibleMetadata:true,historicalNews:news.id,externalDestinations:true,externalResponse:'deterministic navigation probe; availability is not certified by this test',errors});
   console.log('PASS Schiollgarden curated reading and exact external navigation '+width);
  }catch(e){await page.screenshot({path:`${output}/failure-${width}.png`,fullPage:true});throw e;}finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(output+'/summary.json',JSON.stringify(results,null,2)+'\n');
