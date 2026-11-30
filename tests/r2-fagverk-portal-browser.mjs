import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const root=new URL("../",import.meta.url);
const read=p=>readFile(new URL(p,root));
const manifest=JSON.parse(await read("docs/R2_MEDIA_VERIFIED_PILOT.json"));
const badge=JSON.parse(await read("data/badges/musikk.json"));
const portal=JSON.parse(await read("data/fagverk/fagverk_portal.json"));
const contract=JSON.parse(await read("data/categories/category_contract.json"));
const image=await read(badge.image);
const remote=manifest.test_origin+"/"+manifest.images[badge.image].key;
const html='<!doctype html><div id="fagverkPortalLoading"></div><div id="fagverkPortalGrid" hidden></div><div id="fagverkPortalError" hidden></div><script src="js/fagverk-forside.js"></script>';
const browser=await chromium.launch({headless:true});
try{
  for(const scenario of [{host:"localhost",enabled:false},{host:"localhost",enabled:true},{host:"localhost",enabled:true,fail:true},{host:"published.example",enabled:true}]){
    const page=await browser.newPage();
    let remoteRequests=0,registerRequests=0;
    await page.route("**/*",async route=>{
      const u=new URL(route.request().url());
      if(u.href===remote){remoteRequests++;return scenario.fail?route.abort():route.fulfill({body:image,contentType:"image/webp"});}
      if(u.hostname!==scenario.host)return route.abort();
      const p=u.pathname.slice(1);
      if(!p)return route.fulfill({body:html,contentType:"text/html"});
      if(p===badge.image)return route.fulfill({body:image,contentType:"image/webp"});
      if(p==="data/fagverk/fagverk_portal.json")return route.fulfill({json:portal});
      if(p==="data/categories/category_contract.json")return route.fulfill({json:{...contract,fagSubjects:["musikk"]}});
      if(p==="data/badges/musikk.json")return route.fulfill({json:badge});
      if(p==="docs/R2_MEDIA_VERIFIED_PILOT.json"){registerRequests++;return route.fulfill({json:manifest});}
      if(["js/fagverk-forside.js","js/core/r2-media-pilot.mjs"].includes(p))return route.fulfill({body:await read(p),contentType:"text/javascript"});
      return route.abort();
    });
    await page.goto("http://"+scenario.host+"/"+(scenario.enabled?"?r2pilot=1":""));
    const enabled=scenario.host==="localhost"&&scenario.enabled;
    if(enabled){
      for(let i=0;i<100&&!remoteRequests;i++)await new Promise(r=>setTimeout(r,50));
      assert.ok(remoteRequests>0);
    }
    const expected=enabled&&!scenario.fail?remote:badge.image;
    await page.waitForFunction(expected=>{
      const img=document.querySelector("#fag-musikk img");
      return img?.getAttribute("src")===expected&&img.complete&&img.naturalWidth>0&&!img.hidden;
    },expected);
    assert.equal(registerRequests>0,enabled);
    assert.equal(remoteRequests>0,enabled);
    assert.equal(await page.locator("#fag-musikk h3").textContent(),badge.name);
    console.log("R2_FAGVERK_PORTAL_PASS",JSON.stringify(scenario));
    await page.close();
  }
}finally{await browser.close();}
