import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";
const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root));
const manifest = JSON.parse(await read("docs/R2_MEDIA_VERIFIED_PILOT.json"));
const music = JSON.parse(await read("data/badges/musikk.json"));
const path = music.subBadgeImages.jazz;
assert.ok(path && manifest.images[path]);
const key = manifest.images[path].key;
const img = await read(path);
const html = '<!doctype html><div id="placeCard" data-current-place-id="test"><div id="pcBadgesIcon"></div><div id="pcBadgesList"></div></div><script>window.BADGES='+JSON.stringify([music])+';</script><script src="js/ui/badges.js"></script><script>applyPlaceCardBadgeRound({id:"test",category:"musikk",subcategory:"jazz"})</script>';
const isWebKit = process.argv.includes("--webkit");
const browser = await (isWebKit ? webkit : chromium).launch({headless:true});
try {
  for (const scenario of [
    {host:"localhost",query:"",remote:false},
    {host:"localhost",query:"?r2pilot=1",remote:true},
    {host:"localhost",query:"?r2pilot=1",remote:true,fail:true},
    {host:"published.example",query:"?r2pilot=1",remote:false}
  ]) {
    const page = await browser.newPage(isWebKit
      ? {viewport:{width:768,height:1024},isMobile:true,hasTouch:true,deviceScaleFactor:2}
      : {viewport:{width:390,height:844}});
    let pilotRequests=0, remoteRequests=0;
    await page.route("**/*", async route=>{
      const u = new URL(route.request().url());
      if(u.origin===manifest.test_origin){
        remoteRequests++;
        assert.equal(u.pathname,"/"+key);
        return scenario.fail?route.abort():route.fulfill({body:img,contentType:"image/webp"});
      }
      if(u.hostname!==scenario.host)return route.abort();
      if(u.pathname==="/")return route.fulfill({body:html,contentType:"text/html"});
      if(u.pathname==="/"+path)return route.fulfill({body:img,contentType:"image/webp"});
      if(u.pathname==="/js/ui/badges.js")return route.fulfill({body:await read("js/ui/badges.js"),contentType:"application/javascript"});
      if(u.pathname==="/js/core/r2-media-pilot.mjs"||u.pathname==="/docs/R2_MEDIA_VERIFIED_PILOT.json"){
        pilotRequests++;
        return route.fulfill({body:await read(u.pathname.slice(1)),contentType:u.pathname.endsWith(".mjs")?"application/javascript":"application/json"});
      }
      return route.abort();
    });
    await page.goto("http://"+scenario.host+"/"+scenario.query);
    const expected=scenario.remote&&!scenario.fail?manifest.test_origin+"/"+key:"http://"+scenario.host+"/"+path;
    if(scenario.remote){for(let i=0;i<100&&!remoteRequests;i++)await new Promise(r=>setTimeout(r,50));assert.ok(remoteRequests>0,"No R2 request");}
    await page.waitForFunction(expected=>[...document.querySelectorAll("#pcBadgesIcon img,#pcBadgesList img")].length===2&&[...document.querySelectorAll("#pcBadgesIcon img,#pcBadgesList img")].every(i=>i.src===expected&&i.complete&&i.naturalWidth>0),expected);
    assert.equal(pilotRequests>0,scenario.remote);
    assert.equal(remoteRequests>0,scenario.remote);
    console.log((isWebKit ? "WebKit" : "Chromium")+" PlaceCard pilot: "+JSON.stringify(scenario)+" passed");
    await page.close();
  }
} finally {await browser.close();}
