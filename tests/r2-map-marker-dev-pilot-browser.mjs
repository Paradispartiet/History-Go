// Actual map module; area variant is a test-only fixture, not canonical place data.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
const root = process.cwd();
const read = p => JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const music = read("data/badges/musikk.json");
const place = read("data/places/musikk/oslo/places_musikk/blaa.json");
const manifest = read("docs/R2_MEDIA_VERIFIED_PILOT.json");
assert.equal(place.category,"musikk");
const remote = manifest.test_origin + "/" + manifest.images[music.image].key;
const image = fs.readFileSync(path.join(root,music.image));
const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript',
  '.json':'application/json','.css':'text/css','.webp':'image/webp',
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml',
  '.woff2':'font/woff2'};
const server = http.createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end(); return; }
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404).end('Not found'); return;
  }
  response.writeHead(200, {'content-type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(response);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;

let browser;
try {
  browser = await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const scenario of [{enabled:false,fail:false},{enabled:true,fail:false},{enabled:true,fail:true}]) {
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"nb-NO",serviceWorkers:"block"});
    const page = await context.newPage();
    let requests = 0;
    await context.route(remote, route => {
      requests++;
      return scenario.fail ? route.abort() : route.fulfill({body:image,contentType:"image/webp"});
    });
    await context.addInitScript(()=>{
      localStorage.setItem("hg_onboarding_shown_v1","1");
      localStorage.setItem("HG_TEST_MODE","1");
      localStorage.setItem("hg_lang","nb");
      localStorage.setItem("hg_map_marker_mode","badges");
    });
    try {
      await page.goto(base+"/index.html?hgTest=1"+(scenario.enabled?"&r2pilot=1":""),{waitUntil:"domcontentloaded",timeout:90000});
      await page.waitForFunction(()=>window.__HG_APP_READY__===true && window.HGMap?.getMap?.() && window.BADGES?.some(b=>b.id==="musikk"),null,{timeout:90000});
      await page.evaluate(p=>{
        const map=window.HGMap.getMap();
        window.HGMap.setMarkerMode("badges");
        map.jumpTo({center:[p.lon,p.lat],zoom:16.5});
        window.HGMap.setPlaces([p,{...p,id:"r2-test-area",mapLod:"area"}]);
        window.HGMap.refreshMarkers();
      },place);
      const selectors=['.hg-place-detail-marker[data-place-id="blaa"] img.hg-place-detail-badge','.hg-place-area-marker[data-place-id="r2-test-area"] img.hg-place-area-badge'];
      if(scenario.enabled){
        for(let i=0;i<200&&!requests;i++)await new Promise(r=>setTimeout(r,50));
        assert.ok(requests>0,"Expected R2 request");
      }
      const expected=scenario.enabled&&!scenario.fail?remote:music.image;
      const check=()=>page.waitForFunction(({selectors,expected})=>selectors.every(s=>{
        const img=document.querySelector(s);
        return img?.getAttribute("src")===expected && img.complete && img.naturalWidth>0;
      }),{selectors,expected},{timeout:40000});
      await check();
      await page.evaluate(p=>{
        const map=window.HGMap.getMap();
        map.jumpTo({zoom:13});
        map.jumpTo({zoom:16.5});
        window.HGMap.refreshMarkers();
      },place);
      await check();
      await page.evaluate(p=>{
        window.HGMap.setPlaces([{...p,id:"r2-test-replacement"}]);
        window.HGMap.refreshMarkers();
      },place);
      await page.waitForFunction(selectors=>selectors.every(s=>!document.querySelector(s)),selectors,{timeout:40000});
      assert.equal(requests>0,scenario.enabled);
      console.log("R2_MAP_MARKER_PASS",JSON.stringify(scenario));
    } finally {await context.close();}
  }
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
